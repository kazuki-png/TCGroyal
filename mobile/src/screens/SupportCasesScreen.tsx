import {LENDING_RETURN_NOTICE} from '../../../lib/lending/grade-policy';
import {ConsentLinks} from './ConsentLinks';
import {colors} from '../theme';
import {Alert} from '../alert';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Linking,Text,View} from 'react-native';
import {randomUUID} from 'expo-crypto';
import * as Clipboard from 'expo-clipboard';
import {SUPPORT_CASE_STATUS,type SupportCase} from '../../../lib/lending/support-case-types';
import {LOAN_STATUS_LABELS} from '../../../lib/lending/workflow-types';
import {lendingApi} from '../api';
import {buildSupportEstimateMessage,SUPPORT_LINE_URL} from '../support-estimate';
import {RoyalSwitch as Switch,Button,Field,ui,yen,date} from '../ui';
import {CollateralLines} from './CollateralLines';
import {useAppBack} from '../use-app-back';

function CaseCard({item,busy,command,now,showCards,back}:{back?:ReactNode;item:SupportCase;showCards:boolean;busy:boolean;now:number;command:(item:SupportCase,action:string,payload:Record<string,unknown>)=>Promise<void>}){
 const ceiling=Math.floor((item.offer_jpy??0)/10000)*10000;
 const requested=item.requested_jpy;
 const initial=requested!=null&&requested>=100000&&requested<=ceiling&&requested%10000===0?requested:ceiling;
 const [consent,setConsent]=useState(false),[amount,setAmount]=useState(String(initial)),[deposit,setDeposit]=useState<'mail'|'store'>('mail');
 const [contactError,setContactError]=useState('');
 const expired=!item.offer_expires_at||Date.parse(item.offer_expires_at)<=now;
 async function contact(){setContactError('');try{await Clipboard.setStringAsync(buildSupportEstimateMessage({reason:item.reason,cardName:item.card_name,cardNumber:item.card_number,condition:item.condition,notes:item.notes,requestedAmount:String(item.requested_jpy??''),...(item.collateral_items?.length?{items:item.collateral_items}:{})},item.reference));await Linking.openURL(SUPPORT_LINE_URL);}catch{setContactError('受付番号を公式LINEへ送ってお問い合わせください。');}}
 const needsInfo=item.status==='information_required';
 const latest=item.events?.at(-1);
 const request=needsInfo&&latest?.to_status==='information_required'?latest.message?.trim():'';
 const lineContact=<>
  <Button title="受付番号を付けてLINEで連絡" secondary disabled={busy} onPress={()=>void contact()}/>
  {contactError?<Text accessibilityRole="alert" style={ui.error}>{contactError}</Text>:null}
 </>;
 return <View style={[ui.card,{padding:14,gap:12,borderRadius:14}]}>
  <View style={[ui.row,{gap:4}]}>
   {back}
   <Text selectable style={[ui.label,{color:colors.gold,flex:1}]}>{item.loan_status?LOAN_STATUS_LABELS[item.loan_status]:SUPPORT_CASE_STATUS[item.status]} · {item.reference}</Text>
  </View>
  {needsInfo&&<View style={{gap:8}}>
   <Text style={ui.title}>追加で必要な情報</Text>
   <Text style={ui.body}>{request||item.offer_note?.trim()||'必要な情報を公式LINEでお問い合わせください。'}</Text>
   <Text style={ui.muted}>提出先　TCG ROYAL 公式LINE</Text>
   {lineContact}
  </View>}
  {item.offer_jpy!=null&&<View style={{gap:5}}>
   <Text style={ui.label}>事前見積もり額</Text>
   <Text style={ui.amount}>{yen(item.offer_jpy)}</Text>
   {!!item.offer_expires_at&&<Text style={ui.body}>有効期限　{date(item.offer_expires_at)}</Text>}
   {!needsInfo&&!!item.offer_note&&<Text style={ui.body}>{item.offer_note}</Text>}
  </View>}
  {item.status==='offered'&&!item.loan_id&&<>
   {expired?<Text style={ui.error}>見積もりの期限が切れています。サポートへ再見積もりを依頼してください。</Text>:<>
    <Text style={ui.muted}>申込可能な上限 {yen(ceiling)}</Text>
    <Field label="借入希望額（1万円単位・10万円以上）" value={amount} onChangeText={setAmount} keyboardType="number-pad" editable={!busy}/>
    {(!/^\d+$/.test(amount)||Number(amount)<100000||Number(amount)>ceiling||Number(amount)%10000!==0)&&<Text accessibilityRole="alert" style={ui.error}>10万円から上限まで、1万円単位で入力してください。</Text>}
    <View style={ui.row}>{(['mail','store'] as const).map(value=><Button key={value} selected={deposit===value} title={`${value==='mail'?'郵送':'店頭'}`} secondary disabled={busy} onPress={()=>setDeposit(value)}/>)}</View>
    {deposit==='mail'&&<Text style={ui.muted}>PSA10のカードのみお送りください。{LENDING_RETURN_NOTICE}</Text>}
    <ConsentLinks/><View style={ui.row}><Switch accessibilityLabel="個別見積もりと現物検品への同意" value={consent} onValueChange={setConsent} disabled={busy}/><Text style={[ui.body,{flex:1}]}>見積もりを確認し、現物検品後の最終条件に改めて同意することを確認しました</Text></View>
    <Button title="この見積もりで申し込む" disabled={busy||!consent||!/^\d+$/.test(amount)||Number(amount)<100000||Number(amount)%10000!==0||Number(amount)>(item.offer_jpy??0)} onPress={()=>void command(item,'accept',{amountJpy:Number(amount),deposit,termsAccepted:true})}/>
   </>}
  </>}

  {!item.collateral_items?.length&&<Text style={ui.title}>{item.card_name}</Text>}
  {showCards&&<CollateralLines items={item.collateral_items}/>}
  <Text style={ui.muted}>{!item.collateral_items?.length?(item.card_number||'カード番号未登録')+' / ':''}相談登録 {date(item.created_at)}</Text>
  {item.card_uid&&<><Text style={ui.muted}>{item.search_method==='image'?'画像から候補検索':'カード一覧から選択'} / 申告 {item.declared_grade} / 鑑定・現物確認待ち</Text><Text style={ui.body}>{item.condition}</Text>{item.indicative_jpy!=null&&<Text style={ui.muted}>受付時の参考額 {yen(item.indicative_jpy)}（運営の見積もりとは別です）</Text>}</>}
  {!needsInfo&&lineContact}
  {item.loan_id?<Text style={ui.muted}>契約へ引き継ぎ済みです。取引一覧から契約内容を確認してください。</Text>:!['cancelled','declined'].includes(item.status)&&<Button title="相談をキャンセル" secondary disabled={busy} onPress={()=>Alert.alert('相談をキャンセル','この見積もり相談をキャンセルします。',[{text:'戻る',style:'cancel'},{text:'キャンセルする',style:'destructive',onPress:()=>void command(item,'cancel',{})}])}/>}
  {item.events?.filter(event=>!needsInfo||event!==latest||!request).map(event=><Text key={event.id} style={ui.muted}>{date(event.created_at)} / {SUPPORT_CASE_STATUS[event.to_status]}{event.message?` / ${event.message}`:''}</Text>)}
 </View>;
}

export function SupportCasesScreen({onChanged,item,showCards=true,back}:{back?:ReactNode;onChanged:()=>Promise<void>;item:SupportCase;showCards?:boolean}){
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(timer);},[]);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 useAppBack(busy,90,()=>true);
 const retries=useRef(new Map<string,string>());
 async function command(item:SupportCase,action:string,payload:Record<string,unknown>){
  if(busy)return;setBusy(true);setError('');const body={action,caseId:item.id,version:item.version,payload};const signature=JSON.stringify(body);const key=retries.current.get(signature)??randomUUID();retries.current.set(signature,key);
  try{await lendingApi('/support-cases',{body:{...body,key}});retries.current.delete(signature);await onChanged();}catch(cause){setError(cause instanceof Error?cause.message:'更新できません。');}finally{setBusy(false);}
 }
 return <View style={{gap:12}}>
  {!!error&&<Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
  <CaseCard key={`${item.id}-${item.version}`} item={item} back={back} showCards={showCards} now={now} busy={busy} command={command}/>
 </View>;
}
