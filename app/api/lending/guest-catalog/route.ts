import {boundedBody,lendingJson} from '@/lib/lending/api-guard'
import {isLendingEnabled,isSameOriginRequest} from '@/lib/lending/local-config'
import {checkWorkflowRateLimit} from '@/lib/lending/workflow-client'
import {getClientIpFromHeaders} from '@/lib/security/rateLimit'
import {catalogInput} from '@/lib/lending/catalog'
import {discoverCards} from '@/lib/lending/discovery'
import {LENDING_GRADE,LENDING_GRADE_ONLY} from '@/lib/lending/grade-policy'
import {estimateBundle} from '@/lib/lending/bundle-estimate'
export const runtime='nodejs'
export const maxDuration=60
// A separate read-only guest surface: no user records, applications or image uploads.
export async function POST(request:Request){
 if(!isLendingEnabled())return lendingJson({error:'現在ご利用いただけません。'},503)
 if(!isSameOriginRequest(request))return lendingJson({error:'不正な送信元です。'},403)
 try{
  const input=catalogInput.parse(JSON.parse((await boundedBody(request,8192)).toString('utf8')))
  if(input.action!=='discover'&&input.action!=='quote_bundle')return lendingJson({error:'ログインしてお申し込みください。'},401)
  if(input.action==='discover'&&(!input.query||input.page>5)||input.action==='quote_bundle'&&(input.items.length!==1||input.items[0].quantity!==1))return lendingJson({error:'カードを1枚選んでお試しください。'},400)
  if(input.action==='quote_bundle'&&input.items.some(item=>item.grade!==LENDING_GRADE))return lendingJson({error:LENDING_GRADE_ONLY},422)
  const limits=await Promise.all([
   checkWorkflowRateLimit('lending:guest:'+input.action,getClientIpFromHeaders(request.headers),{limit:6,windowMs:60000}),
   checkWorkflowRateLimit('lending:guest-global','all',{limit:30,windowMs:60000}),
  ])
  if(limits.some(rate=>!rate.allowed))return lendingJson({error:'利用が集中しています。1分ほど待ってからお試しください。'},429)
  if(input.action==='discover')return lendingJson(await discoverCards(input.query,input.category,input.page,true))
  const shared=await checkWorkflowRateLimit('lending:bundle-estimate-global','snkrdunk',{limit:60,windowMs:60000})
  if(!shared.allowed)return lendingJson({error:'参考額の計算が混み合っています。時間をおいてお試しください。'},429)
  const estimate=await estimateBundle(input.items)
  return estimate.temporarilyUnavailable?lendingJson({error:'相場を取得できませんでした。少し待って再計算してください。'},503):lendingJson({estimate})
 }catch{return lendingJson({error:'検索・参考額の取得ができませんでした。入力を確認して、時間をおいてお試しください。'},400)}
}
