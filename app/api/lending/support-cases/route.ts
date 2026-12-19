import {LENDING_GRADE,LENDING_GRADE_ONLY} from '@/lib/lending/grade-policy'
import {readEstimateTicket} from '@/lib/lending/estimate-ticket'
import {estimateBundle} from '@/lib/lending/bundle-estimate'
import {requestedAmountError} from '@/lib/lending/requested-amount'
import {withCollateralImages} from '@/lib/lending/collateral-images'
import type {SupportCaseList} from '@/lib/lending/support-case-types'
import {lendingAccess,lendingJson,boundedBody} from '@/lib/lending/api-guard'
import {createWorkflowClient} from '@/lib/lending/workflow-client'
import {supportCaseRequest,supportCaseError} from '@/lib/lending/support-cases'
import {scheduleStatusNotifications} from '@/lib/lending/status-notifications'
export const runtime='nodejs'
export const maxDuration=60
export async function GET(request:Request){
 const actor=await lendingAccess(request,'lending:support-read',30);if(actor instanceof Response)return actor
 const search=new URL(request.url).searchParams.get('search')??''
 if(search.length>100)return lendingJson({error:'検索は100文字以内で指定してください。'},400)
 const staff=actor.demo&&actor.role==='admin'&&request.headers.get('x-lending-demo-role')==='admin'
 const {data,error}=await createWorkflowClient().rpc(staff?'lending_support_list':'lending_customer_cases',{p_actor:actor.id,p_search:search})
 return error?lendingJson({error:'相談案件を取得できません。'},503):lendingJson({...data,cases:await withCollateralImages((data as SupportCaseList).cases??[])})
}
export async function POST(request:Request){
 const actor=await lendingAccess(request,'lending:support-write',15);if(actor instanceof Response)return actor
 let input
 try{input=supportCaseRequest.parse(JSON.parse((await boundedBody(request,131072)).toString('utf8')))}catch{return lendingJson({error:'カード明細・入力内容と同意を確認してください。'},400)}
 if(actor.role!=='admin'&&(input.action==='create'?(input.userId!==undefined||input.contactLabel!==undefined):!['accept','cancel'].includes(input.action)))return lendingJson({error:'管理者権限が必要です。'},403)
 const staffIntake=input.action==='create'&&actor.role==='admin'&&(input.userId!==undefined||input.contactLabel!==undefined)
 if(input.action==='create'&&!staffIntake&&!input.psa10Confirmed)return lendingJson({error:'PSA10の確認が必要です。アプリを最新版に更新し、申込画面でご確認ください。'},422)
 if(input.action==='create'&&(input.draft.reason==='ungraded'||input.draft.items?.some(item=>item.grade!==LENDING_GRADE)))return lendingJson({error:LENDING_GRADE_ONLY},422)
 let applicationEstimate
 if(input.action==='create'&&input.draft.items?.length){
  const estimate=input.estimateTicket?readEstimateTicket(actor.id,input.draft.items,input.estimateTicket):await estimateBundle(input.draft.items)
  if(!estimate)return lendingJson({error:'査定の期限が切れたか明細が変更されました。再計算してからお申し込みください。'},409)
  if(estimate.temporarilyUnavailable)return lendingJson({error:'相場を取得できませんでした。少し待ってから再度お申し込みください。'},503)
  applicationEstimate=estimate;
  const error=requestedAmountError(input.draft.requestedAmount,estimate);
  if(error)return lendingJson({error},422);
 }
 const db=createWorkflowClient()
 // An app submission has no staff-only fields. Admin accounts using the app
 // must still own their submission; the dedicated admin route keeps manual intake.
 const appOwner=input.action==='create'&&actor.role==='admin'&&input.userId===undefined&&input.contactLabel===undefined?{userId:actor.id}:{}
 const result=input.action==='create'?await db.rpc('lending_support_create',{p_actor:actor.id,p_input:{...input.draft,applicationEstimate,consent:input.consent,...(input.psa10Confirmed?{psa10Confirmed:true}:{}),...appOwner,...(input.userId?{userId:input.userId}:{}),...(input.contactLabel!==undefined?{contactLabel:input.contactLabel}:{})},p_key:input.key}):await db.rpc('lending_support_command',{p_actor:actor.id,p_case:input.caseId,p_action:input.action,p_payload:input.payload,p_key:input.key,p_version:input.version})
 if(result.error)return lendingJson({error:supportCaseError(result.error.message)},409)
 scheduleStatusNotifications()
 return lendingJson({case:result.data})
}
