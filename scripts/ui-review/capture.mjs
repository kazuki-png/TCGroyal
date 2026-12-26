import {chromium} from 'playwright-core'
import {existsSync, mkdirSync, writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {resolve,sep} from 'node:path'
import sharp from 'sharp'
import {origin, scenario, now, caseNames, loanNames, session} from './fixtures.mjs'
import {journeys} from './journeys.mjs'

const output = 'output/ui-review'
process.env.VERCEL_ENV='preview'
delete process.env.LENDING_TEST_APK_DOWNLOAD_JSON
const documents=new Map()
for(const slug of ['test','about','privacy','terms']){
  const route=await import('../../app/lending/'+slug+'/route.ts')
  documents.set('/lending/'+slug,await route.GET().text())
}
mkdirSync(output,{recursive:true})
const viewport = {width:390,height:844}
const browser = await chromium.launch({
  channel:process.env.REVIEW_BROWSER||'chrome',headless:true,
  args:['--use-fake-device-for-media-stream']
})
const results = []
const filter = process.argv.slice(2)
async function walk(key, run) {
  const context = await browser.newContext({viewport,deviceScaleFactor:1.5,locale:'ja-JP',timezoneId:'Asia/Tokyo',isMobile:true,hasTouch:true,serviceWorkers:'block'})
  const fixture = scenario(key==='empty')
  await context.grantPermissions(key==='denied'?[]:['camera'],{origin})
  if(key==='apply')await context.addInitScript(()=>{
    // Use a fixed local sample instead of a live camera or Chrome's moving test pattern.
    navigator.mediaDevices.getUserMedia=async()=>{
      const sample=new Image()
      sample.src='/samples/2.png'
      await sample.decode()
      const canvas=document.createElement('canvas')
      canvas.width=640
      canvas.height=960
      const ctx=canvas.getContext('2d')
      const draw=()=>{
        ctx.fillStyle='#45494f'
        ctx.fillRect(0,0,640,960)
        ctx.drawImage(sample,135,180,370,518)
      }
      draw()
      setInterval(draw,150)
      return canvas.captureStream(5)
    }
  })
  // No request (including confirmations and test applications) may reach the network.
  await context.route('**/*',async route=>{
    const request=route.request(), url=new URL(request.url())
    const headers={'access-control-allow-origin':origin,'access-control-allow-credentials':'true','access-control-allow-headers':request.headers()['access-control-request-headers']||'*','access-control-allow-methods':'GET, POST, PUT, DELETE, OPTIONS'}
    if(request.method()==='OPTIONS')return route.fulfill({status:204,headers})
    if(url.origin===origin&&documents.has(url.pathname))return route.fulfill({contentType:'text/html;charset=utf-8',body:documents.get(url.pathname)})
    if(url.origin===origin && url.pathname.startsWith('/lending-web/')){
      const path=resolve('public'+url.pathname)
      if(path.startsWith(resolve('public/lending-web')+sep)&&existsSync(path))return route.fulfill({path})
      return route.abort()
    }
    if(url.origin===origin && /^\/samples\/[123]\.png$/.test(url.pathname))
      return route.fulfill({path:'public/lp/images/banner_card0'+url.pathname.at(-5)+'.png'})
    const body=request.headers()['content-type']?.includes('json')?request.postDataJSON():null
    return route.fulfill({headers,json:fixture.respond(url,body)})
  })
  const page = await context.newPage()
  const errors=[]
  page.on('pageerror',error=>errors.push(error.message))
  page.setDefaultTimeout(4200)
  await page.clock.setFixedTime(now)
  const button=name=>page.getByRole('button',{name,exact:typeof name==='string'}).first()
  const tap=name=>button(name).click()
  const tab=name=>page.getByRole('tab',{name}).click()
  const wait=name=>page.getByText(name,{exact:typeof name==='string'}).first().waitFor()
  const field=(name,value)=>page.getByLabel(name,{exact:true}).first().fill(value)
  const pause=(ms=200)=>page.waitForTimeout(ms)
  const go=async(suffix='')=>{
    if(page.url()!=='about:blank')await page.goto('about:blank')
    await page.goto(origin+'/lending-web/index.html'+suffix)
    await wait('TCG ROYAL')
    await pause()
  }
  const login=async()=>{
    await tab('マイページ')
    await field('メールアドレス','demo@example.invalid')
    await field('パスワード','review-only')
    await tap('ログイン')
    await button('プロフィール・登録情報').waitFor()
    await tab('ホーム')
  }
  const screens=[]
  const appPage=page
  async function shot(id,title,group,page=appPage) {
    await pause(360)
    if(errors.length)throw Error(errors.join(', '))
    await page.evaluate(()=>document.fonts.ready)
    // React Native Web uses an inner ScrollView, not the document scroller.
    const scroll = await page.evaluateHandle(()=>{
      const root=document.querySelector('[aria-modal=true]')||document
      const candidates=[...root.querySelectorAll('div')].filter(e=>{
        const r=e.getBoundingClientRect()
        return /auto|scroll/.test(getComputedStyle(e).overflowY)&&r.width>290&&r.height>170&&r.y>=-1&&r.y<innerHeight
      })
      return candidates.at(-1)||document.scrollingElement
    })
    const frames=[]
    const height=await scroll.evaluate(e=>e.scrollHeight-e.clientHeight)
    const step=await scroll.evaluate(e=>Math.max(160,e.clientHeight-56))
    const count=1+Math.ceil(Math.max(0,height)/step)
    if(count>20)throw Error('Unexpected scroll length '+id)
    for(let i=0;i<count;i++) {
      await scroll.evaluate((e,y)=>{e.scrollTop=y},i*step)
      await pause(90)
      const img=await sharp(await page.screenshot({animations:'disabled',caret:'hide'})).webp({quality:86}).toBuffer()
      const hash=createHash('sha256').update(img).digest('hex')
      writeFileSync(output+'/'+hash+'.webp',img)
      frames.push(hash)
    }
    await scroll.evaluate(e=>{e.scrollTop=0})
    await scroll.dispose()
    screens.push({id,title,group,frames})
    console.log(key,id,frames.length)
    writeFileSync(output+'/'+key+'.json',JSON.stringify(screens))
  }
  try{
    await go()
    if(!['guest','auth','web'].includes(key))await login()
    await run({page,fixture,shot,wait,button,tap,tab,field,pause,go,loanNames,caseNames,session})
    return screens
  }catch(error){
    console.error(key,errors, (await page.locator('body').innerText()).slice(0,510),error.message.slice(0,250))
    throw error
  }finally{await context.close()}
}
try{
  const jobs = Object.entries(journeys).filter(([key])=>!filter.length||filter.includes(key))
  const failures=[]
  for(let i=0;i<jobs.length;i+=3){
    const batch=await Promise.allSettled(jobs.slice(i,i+3).map(([key,run])=>walk(key,run)))
    for(const job of batch)if(job.status==='fulfilled')results.push(...job.value);else failures.push(job.reason)
  }
  if(failures.length)throw failures[0]
  if(!filter.length){
    if(new Set(results.map(s=>s.id)).size!==results.length)throw Error('Duplicate screen id')
    const manifest={viewport,capturedAt:new Date().toISOString(),revision:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),screens:results}
    writeFileSync(output+'/manifest.json',JSON.stringify(manifest,null,2))
    console.log(results.length,'screens',results.flatMap(s=>s.frames).length,'frames')
  }
}finally{await browser.close()}
