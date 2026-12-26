// Browser-test data only. The capture runner intercepts every HTTP request.
export const origin = 'https://tcg-royal-mobile-preview-collectorsrepublic.vercel.app'
export const now = Date.parse('2026-12-22T01:00:00Z')
const day = offset => new Date(now + offset * 86400000).toISOString()
const user = { id:'00000000-0000-4000-8000-000000000001', email:'demo@example.invalid',
  email_confirmed_at:day(-90), role:'authenticated', factors:[], app_metadata:{provider:'email'}, user_metadata:{} }
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
const access = [encode({typ:'JWT',alg:'HS256'}),encode({sub:user.id,aal:'aal1',exp:now/1000+3600,role:user.role}),encode('test-only')].join('.')
export const session = {access_token:access,refresh_token:'fixture',expires_in:3600,token_type:'bearer',user}
const cards = [['マリオピカチュウ PROMO [XY-P 294/XY-P]','294/XY-P',2],['リーリエ SR [SM4+ 119/114]','119/114',1],['メガリザードンXex MUR [M2 116/080]','116/080',3]].map(([name,cardNumber,n])=>({
  id:'card-'+n, name,cardNumber,category:'pokemon',imageUrl:origin+'/samples/'+n+'.png',kind:'external',cardUid:null,productId:String(10000+n)
}))
const items = cards.slice(0,2).map((c,i)=>({...c,source:'snkrdunk',quantity:1,grade:'PSA10',condition:'',certificationNumbers:['0000000'+(i+1)]}))
export const loanNames = {active:'契約中',offered:'条件の確認待ち',received:'受領・検品完了',submitted:'到着待ち',accepted:'出金待ち',repayment_pending:'入金確認待ち',return_pending:'返却待ち',returned:'返却済み',forfeited:'質流れ',rejected:'見送り',cancelled:'キャンセル'}
export const caseNames = {registered:'相談登録',reviewing:'査定中',information_required:'追加情報待ち',offered:'見積もり提示',applied:'申込済み',declined:'見送り',cancelled:'キャンセル'}
function loan(status,i){
  const funded=['active','repayment_pending','return_pending','returned','forfeited'].includes(status)
  const amount = status==='repayment_pending'?40000:100000
  const rows = i%2?[items[1]]:items
  return {id:'a'+String(i).padStart(7,'0')+'-0000-4000-8000-000000000001', version:1, status, cert_number:null,card_name:rows[0].name,card_number:rows[0].cardNumber,
    requested_jpy:status==='forfeited'?130000:amount,offered_jpy:amount,principal_jpy:status==='forfeited'?0:funded?amount:0,monthly_rate_bps:200,due_at:funded?day(status==='active'?5:status==='forfeited'?-6:14):null,
    funded_at:funded?day(status==='forfeited'?-97:-86):null,created_at:day(status==='forfeited'?-100:-90),evaluated_at:day(0),payoff_jpy:['active','repayment_pending'].includes(status)?amount*1.06:0,
    terms:funded||['offered','accepted'].includes(status)?{version:1,principalJpy:amount,monthlyRateBps:200,termMonths:3,feesJpy:0,documentVersion:'demo'}:null,
    collateral_items:rows,terms_accepted_at:funded?day(status==='forfeited'?-98:-87):null,events:[{action:'apply',to_status:'submitted',version:0,created_at:day(status==='forfeited'?-100:-90)},
      {action:status,to_status:status,version:1,created_at:day(-i/2-0.01)}],ledger:status==='forfeited'?[{id:'demo-fund',kind:'disbursement',amount_jpy:amount,created_at:day(-97)},{id:'demo-close',kind:'forfeiture',amount_jpy:amount,created_at:day(-4.01)}]:[],requests:[]}
}
function support(status,i){
  return {id:'case-'+i,reference:'TR-DEMO0000000'+i,user_id:user.id,source:'app',reason:'other',card_name:cards[0].name,
    card_number:cards[0].cardNumber,condition:'',notes:'',status,collateral_items:items,requested_jpy:100000,
    valuation_jpy:status==='offered'?250000:null,offer_jpy:status==='offered'?100000:null,
    offer_note:status==='information_required'?'ケース裏面の写真をお送りください。':null,offer_expires_at:day(1),
    loan_id:null,version:1,created_at:day(-4),updated_at:day(-i-0.05),events:[{id:'event',to_status:status,created_at:day(-i-0.05),message:status==='information_required'?'ケース裏面の写真をお送りください。':''}]}
}
function estimate(rows){
  const lines=rows.map(item=>({id:item.id,name:item.name,quantity:item.quantity,amountJpy:item.source==='manual'?null:100000*item.quantity,
    valuationJpy:item.source==='manual'?null:250000*item.quantity,score:2,ltvPercent:40,reason:'同じ鑑定状態の直近3か月の平均取引価格から算出しました。'}))
  const manual=lines.some(line=>line.amountJpy===null)
  return {estimate:{ruleVersion:'three-month-average-preview-v3',calculatedAt:day(0),expiresAt:day(0.01),status:manual?'manual':'reference',
    amountJpy:manual?null:lines.reduce((sum,l)=>sum+l.amountJpy,0),valuationJpy:manual?null:lines.reduce((sum,l)=>sum+l.valuationJpy,0),lines,reason:manual?'個別査定が必要です。':lines[0].reason,ticket:'sample'}}
}
export function scenario(empty=false){
  const loans=empty?[]:Object.keys(loanNames).map(loan)
  const cases=empty?[]:Object.keys(caseNames).map(support)
  const workflow={loans,supportCases:cases,outstandingJpy:empty?0:140000,loanCount:loans.length,role:'customer',demo:true,marketFixture:true,identityVerified:!empty,cards:[]}
  const account={authentication:{provider:'supabase',email:user.email,emailVerified:true},profile:{last_name:'見本',first_name:'太郎',last_name_kana:'ミホン',first_name_kana:'タロウ',birthday:'1990-01-01',postal_code:'',address:'',phone:'',updated_at:day(-1)},
    summary:{outstandingJpy:workflow.outstandingJpy,payoffJpy:empty?0:148400,nextDueAt:empty?null:day(5),activeCount:empty?0:2},
    documents:[],assessments:empty?[]:[{id:'demo',product:cards[0],estimate_jpy:100000,status:'submitted',created_at:day(-2),expires_at:day(1),submitted_at:day(-2)}],notifications:[],
    identity:{method:empty?null:'test_fixture',expiresAt:empty?null:day(120),status:empty?'unverified':'test_verified'},phone:{status:'unverified',verifiedAt:null},
    capabilities:{psaConfigured:true,remotePushConfigured:false,phoneConfigured:false,preview:true,documentUploadEnabled:true,jpkiConfigured:false}}
  return {workflow,account,mfa:false,respond(url,body){
    const identity = this.mfa?{...user,factors:[{id:'sample',factor_type:'totp',status:'verified'}]}:user
    switch(url.pathname.split('/').pop()){
      case 'settings':return {mailer_autoconfirm:false}
      case 'user':return identity
      case 'token':case 'verify':return {...session,user:identity}
      case 'recover':case 'logout':return {}
      case 'signup':return {...user,email_confirmed_at:null}
      case 'session':return {token:'demo',expiresIn:3600}
      case 'workflow':return url.searchParams.get('view')==='payment'?{preview:{principalJpy:100000,interestJpy:6000,totalJpy:106000,chargeLabel:'期限前返済手数料',basisAt:day(0),calculatedAt:day(0),version:1,extensionAmountJpy:6000,extensionMonths:1,unpaidMonths:3,dueAt:day(5),newDueAt:day(36),extensionAvailable:true}}:workflow
      case 'account':return account
      case 'support-cases':return {cases,total:cases.length,case:support('registered',0),reference:'TR-DEMO00000000'}
      case 'card-image':case 'catalog':case 'guest-catalog':
        if(body?.items)return estimate(body.items)
        return {cards:body?.query==='該当なし'?[]:cards,page:1,hasMore:false,partial:false,hints:{name:cards[0].name,cardNumber:cards[0].cardNumber,category:'pokemon'},searchQuery:cards[0].name}
      default:return []
    }
  }}
}
