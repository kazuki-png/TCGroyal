import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {reviewStore} from '../../lib/lending/ui-review/store.mjs'
import {journeys} from './journeys.mjs'

const config=JSON.parse(readFileSync('.env.lending-preview-runtime.local','utf8'))
const store=reviewStore(config)
const [action,id,comment]=process.argv.slice(2)
const folder='output/ui-review/'
const json=name=>JSON.parse(readFileSync(folder+name+'.json','utf8'))
async function publish(){
  const current=json('manifest')
  const expected=Object.keys(journeys).flatMap(key=>json(key))
  if(!current.screens.length||JSON.stringify(current.screens)!==JSON.stringify(expected))
    throw Error('Run a complete capture first')
  const existing=new Set(await store.list('images'))
  const old=(await store.list('')).includes('manifest.json')?await store.read('manifest.json'):null
  if(old&&old.capturedAt>=current.capturedAt)throw Error('Already published or outdated')
  for(const row of current.screens){
    const previous=old?.screens.find(item=>item.id===row.id)
    if(previous)row.previous=JSON.stringify(previous.frames)===JSON.stringify(row.frames)?previous.previous:previous.frames
  }
  const images=[...new Set(expected.flatMap(row=>row.frames))]
  const upload=async hash=>{
    const file=hash+'.webp'
    if(existing.has(file))return
    const buffer=readFileSync(folder+file)
    if(createHash('sha256').update(buffer).digest('hex')!==hash)throw Error('Invalid file hash')
    await store.publishImage(hash,buffer)
  }
  for(let i=0;i<images.length;i+=5)await Promise.all(images.slice(i,i+5).map(upload))
  await store.write('manifest.json',current,true)
  const check=await store.read('manifest.json')
  if(check.capturedAt!==current.capturedAt)throw Error('Publication could not be verified')
  console.log('Published',check.screens.length,'screens,',images.length,'unique images',check.capturedAt)
}

switch(action){
  case 'prepare':
    await store.prepare()
    console.log('Private review bucket ready')
    break
  case 'publish':await publish();break
  case 'pending':
    console.log(JSON.stringify((await store.requests()).filter(row=>row.state==='pending')))
    break
  case 'verify':{
    const data=await store.read('manifest.json')
    const sample=await store.image(data.screens[0].frames[0])
    console.log({screens:data.screens.length,capturedAt:data.capturedAt,firstImage:sample.size,requests:(await store.requests()).length})
    break
  }
  case 'done':case 'clarify':{
    if(!/^[0-9a-f-]{36}$/.test(id)||!comment?.trim()||comment.length>600)throw Error('Expected request ID and short note')
    const path='feedback/'+id+'.json'
    const request=await store.read(path)
    if(request.state!=='pending'||request.id!==id)throw Error('Not pending')
    const manifest=await store.read('manifest.json')
    const screen=manifest.screens.find(row=>row.id===request.screen)
    if(action==='done'&&(!screen||!screen.previous||manifest.capturedAt<=request.createdAt))
      throw Error('Publish and check the updated screenshot before closing')
    await store.write(path,{...request,state:action,comment,updatedAt:new Date().toISOString()},true)
    if((await store.read(path)).state!==action)throw Error('Could not verify update')
    console.log(id,action)
    break
  }
  default:throw Error('Use prepare, publish, verify, pending, done <id> <note> or clarify <id> <note>')
}
