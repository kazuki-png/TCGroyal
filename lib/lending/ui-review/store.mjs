import {createClient} from '@supabase/supabase-js'

const bucket = 'lending-ui-review-private'
const ref = 'mkmkkkdserlcaycknuxp'
export const reviewHost = 'tcg-royal-git-develop-collectorsrepublic.vercel.app'
export const hashFormat = /^[0-9a-f]{64}$/
const requestName = /^[0-9a-f-]{36}\.json$/

export function allowed(request, env) {
  return env.VERCEL_ENV==='preview' && env.VERCEL_GIT_COMMIT_REF==='develop'
    && request.headers.get('host')===reviewHost && env.LENDING_PREVIEW_DB_REF===ref
    && (request.method==='GET'||(request.method==='POST'
      && request.headers.get('origin')==='https://'+reviewHost
      && request.headers.get('content-type')==='application/json'))
}

export function feedback(body,manifest) {
  const screen=manifest.screens.find(row=>row.id===body?.screen)
  const message=typeof body?.message==='string'?body.message.trim():''
  if (!screen||!message||message.length>800||!screen.frames.includes(body?.frame))return null
  return {id:crypto.randomUUID(),screen:screen.id,frame:body.frame,title:screen.title,
    message,createdAt:new Date().toISOString(),state:'pending'}
}

function unwrap({data,error}) {
  if(error)throw new Error('UI review storage: '+error.message)
  return data
}

export function reviewStore(env) {
  if(env.LENDING_PREVIEW_DB_REF!==ref||env.LENDING_PREVIEW_SUPABASE_URL!=='https://'+ref+'.supabase.co')
    throw new Error('Expected the lending Preview project')
  const storage = createClient(env.LENDING_PREVIEW_SUPABASE_URL,env.LENDING_PREVIEW_SUPABASE_SERVICE_ROLE_KEY,
    {auth:{persistSession:false,autoRefreshToken:false},global:{fetch:(url,init)=>fetch(url,{...init,cache:'no-store'})}}).storage
  const files=storage.from(bucket)
  async function prepare(){
    const target=unwrap(await storage.listBuckets()).find(row=>row.name===bucket)
    if(target?.public)throw Error('Refusing public storage')
    if(!target)unwrap(await storage.createBucket(bucket,{public:false,fileSizeLimit:1048576,allowedMimeTypes:['application/json','image/webp']}))
  }
  async function list(folder){
    const names=[]
    for(;;){
      const batch=unwrap(await files.list(folder,{limit:100,offset:names.length,sortBy:{column:'name',order:'asc'}}))
      names.push(...batch.map(row=>row.name))
      if(batch.length<100)return names
    }
  }
  async function read(path){
    const file=unwrap(await files.download(path))
    return JSON.parse(await file.text())
  }
  async function write(path,data,upsert=false){
    unwrap(await files.upload(path,Buffer.from(JSON.stringify(data)),{contentType:'application/json',upsert,cacheControl:'0'}))
  }
  async function requests(){
    const names=(await list('feedback')).filter(name=>requestName.test(name))
    const results=[]
    for(let i=0;i<names.length;i+=8)
      results.push(...await Promise.all(names.slice(i,i+8).map(name=>read('feedback/'+name))))
    return results.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
  }
  return {prepare,list,read,write,requests,
    async image(hash){
      if(!hashFormat.test(hash))throw Error('Invalid image')
      return unwrap(await files.download('images/'+hash+'.webp'))
    },
    async publishImage(hash,buffer){
      if(!hashFormat.test(hash))throw Error('Invalid image')
      unwrap(await files.upload('images/'+hash+'.webp',buffer,{contentType:'image/webp',cacheControl:'31536000'}))
    }
  }
}
