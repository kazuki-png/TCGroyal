// Offline browser test of the real review handlers, including POST and a new page load.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {chromium} from 'playwright-core'
import {GET,POST} from '../../app/lending/ui-review/route.ts'
import {reviewHost,feedback} from '../../lib/lending/ui-review/store.mjs'

const dir='output/ui-review/'
const manifest=JSON.parse(readFileSync(dir+'manifest.json','utf8'))
const root='https://'+reviewHost+'/lending/ui-review'
const headers={host:reviewHost,origin:'https://'+reviewHost,'content-type':'application/json'}
const preview={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'develop',LENDING_PREVIEW_DB_REF:'mkmkkkdserlcaycknuxp'}
// Compact screens such as signup no longer need a second capture.
const sample=manifest.screens.find((row,index)=>index>0&&row.frames.length>1)
assert(sample,'A multi-frame screen is required to test scrolling')
sample.previous=manifest.screens[0].frames
const item={screen:sample.id,message:'  ',frame:sample.frames[0]}
assert.equal(feedback(item,manifest),null)
assert.equal(feedback({...item,frame:'../../',message:'x'},manifest),null)
assert.equal(feedback({...item,message:'x'.repeat(801)},manifest),null)
assert.equal(feedback({...item,screen:'unknown',message:'x'},manifest),null)
Object.assign(process.env,preview,{VERCEL_ENV:'production'})
assert.equal((await GET(new Request(root,{headers}))).status,404)
Object.assign(process.env,preview)
assert.equal((await GET(new Request(root,{headers:{host:'tcg-royal-mobile-preview-collectorsrepublic.vercel.app'}}))).status,404)
assert.equal((await POST(new Request(root,{method:'POST',headers:{...headers,origin:'https://other.invalid'}}))).status,404)
const memory=[]
process.env.LENDING_PREVIEW_SUPABASE_URL='https://mkmkkkdserlcaycknuxp.supabase.co'
process.env.LENDING_PREVIEW_SUPABASE_SERVICE_ROLE_KEY='local-only'
globalThis.fetch=async(url,opts)=>{
  const path=new URL(url).pathname
  if(path.endsWith('manifest.json'))return Response.json(manifest)
  if(path.includes('/object/list/'))return Response.json(memory.map(m=>({name:m.id+'.json'})))
  if(path.includes('/feedback/')){
    if(opts.method==='POST'){
      memory.push(JSON.parse(opts.body.toString()))
      return Response.json({Key:path})
    }
    return Response.json(memory.find(m=>path.endsWith(m.id+'.json')))
  }
  const name=path.split('/').pop()
  assert.match(name,/^[a-f0-9]{64}\.webp$/)
  return new Response(readFileSync(dir+name),{headers:{'Content-Type':'image/webp'}})
}
const browser=await chromium.launch({channel:process.env.REVIEW_BROWSER||'chrome'})
try{
  for(const size of [{width:390,height:844},{width:1440,height:960}]){
    const page=await browser.newPage({viewport:size})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5000)
    await page.route('**/*',async route=>{
      const r=route.request()
      if(!r.url().startsWith(root))return route.abort()
      const isPost=r.method()==='POST'
      const response=await (isPost?POST:GET)(new Request(r.url(),{method:r.method(),headers,body:isPost?r.postData():undefined}))
      if(!response.ok)errors.push('HTTP '+response.status)
      await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())})
    })
    await page.goto(root)
    await page.locator('.card').first().waitFor()
    assert.equal(await page.locator('.card').count(),manifest.screens.length)
    await page.waitForFunction(()=>document.querySelector('.capture img').naturalWidth>0)
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await page.waitForTimeout(420)
    await page.screenshot({path:dir+'gallery-'+size.width+'.png'})
    await page.locator('#query').fill(sample.title)
    await page.getByText(sample.title,{exact:true}).first().click()
    await page.locator('#down').click()
    await page.locator('#compare').click()
    assert(await page.locator('#send').isDisabled())
    await page.locator('#compare').click()
    await page.waitForFunction(()=>document.querySelector('#preview').naturalWidth>0)
    await page.screenshot({path:dir+'detail-'+size.width+'.png'})
    const message='テスト '+size.width+' <b>修正</b>'
    await page.locator('#note').fill(message)
    await page.locator('#send').click()
    await page.getByText('修正依頼を受け付けました。').waitFor()
    await page.reload()
    await page.getByText(message,{exact:true}).waitFor()
    assert.equal(await page.locator('article b').count(),0)
    await page.locator('#close').click()
    await page.locator('#filters').getByText(/未対応/).click()
    assert.equal(await page.locator('.card').count(),1)
    assert.deepEqual(errors,[])
    await page.close()
    console.log('OK',size.width,manifest.screens.length,'screens, compare, save, reload, filter')
  }
}finally{await browser.close()}
