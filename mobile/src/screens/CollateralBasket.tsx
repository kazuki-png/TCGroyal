import {LENDING_GRADE,LENDING_GRADE_ONLY,LENDING_RETURN_NOTICE} from '../../../lib/lending/grade-policy';
import {ConsentLinks} from './ConsentLinks';
import {useReferenceEstimate} from '../use-reference-estimate';
import {requestedAmountError} from '../../../lib/lending/requested-amount';
import {useRef,useState} from 'react';
import {Text,View} from 'react-native';
import {randomUUID} from 'expo-crypto';
import type {CollateralItem} from '../../../lib/lending/collateral-types';
import {collateralTitle} from '../../../lib/lending/collateral-types';
import type {SupportCase} from '../../../lib/lending/support-case-types';
import type {ApplicationForm} from '../application-draft';
import {buildSupportEstimateMessage} from '../support-estimate';
import {lendingApi} from '../api';
import {Button,Field,RoyalSwitch,ui} from '../ui';
import {useAppBack} from '../use-app-back';
import {ApplicationSummary} from './ApplicationSummary';

export function CollateralBasket({items,onChange,onApplied,onBack,onReset,onSubmitted,active=true,form,onFormChange,notice='',error:draftError='',onBusyChange}:{items:CollateralItem[];onChange:(items:CollateralItem[])=>void;onApplied:()=>Promise<void>;onBack:()=>void;onReset:()=>void;onSubmitted?:()=>void;active?:boolean;form?:ApplicationForm;onFormChange?:(patch:Partial<ApplicationForm>)=>void;notice?:string;error?:string;onBusyChange?:(busy:boolean)=>void}){
 const [localForm,setLocalForm]=useState<ApplicationForm>({requestedAmount:'',notes:''}),[receipt,setReceipt]=useState<SupportCase|null>(null);
 const [busy,setBusy]=useState(false),[consentSignature,setConsentSignature]=useState<string|null>(null),[notesOpen,setNotesOpen]=useState(()=>!!form?.notes),[error,setError]=useState('');
 const lock=useRef(false),retry=useRef<{signature:string;key:string}|null>(null),value=form??localForm;
 const draft={reason:'other' as const,cardName:collateralTitle(items),cardNumber:'',condition:'カード別の状態は明細を参照',requestedAmount:value.requestedAmount,notes:value.notes,items};
 const ineligible=items.some(item=>item.grade!==LENDING_GRADE);
 const reference=useReferenceEstimate(items,active&&!ineligible);
 const signature=JSON.stringify(draft);
 const consentKey=JSON.stringify([signature,reference.estimate?.valuationJpy,reference.estimate?.amountJpy,reference.estimate?.lines.map(line=>[line.amountJpy,line.valuationJpy])]);
 let validation='';try{buildSupportEstimateMessage(draft)}catch(cause){validation=cause instanceof Error?cause.message:'入力内容を確認してください。'}
 validation=validation||(ineligible?'PSA10以外のカードを申込リストから削除してください。':'')||requestedAmountError(value.requestedAmount,reference.estimate);
 const agreed=consentSignature===consentKey;
 useAppBack(active&&busy,60,()=>true);
 function change(patch:Partial<ApplicationForm>){if(busy)return;if(onFormChange)onFormChange(patch);else setLocalForm(current=>({...current,...patch}));setConsentSignature(null);setError('')}
 async function submit(){
  if(lock.current||!agreed||validation||receipt)return;
  lock.current=true;setBusy(true);onBusyChange?.(true);setError('');
  if(retry.current?.signature!==signature)retry.current={signature,key:randomUUID()};
  try{
   const data=await lendingApi<{case:SupportCase}>('/support-cases',{body:{action:'create',draft,estimateTicket:reference.estimate?.ticket,consent:true,psa10Confirmed:true,key:retry.current.key}});
   setReceipt(data.case);onChange([]);onSubmitted?.();
   try{await onApplied()}catch{setError('申請は受付済みです。取引状況を更新して確認してください。')}
  }catch(cause){setError(cause instanceof Error?cause.message:'申請できませんでした。もう一度お試しください。')}
  finally{lock.current=false;setBusy(false);onBusyChange?.(false)}
 }
 if(receipt)return <View style={{flex:1,padding:16,gap:12}}><Text style={ui.title}>査定依頼を受け付けました</Text><Text selectable style={ui.amount}>{receipt.reference}</Text><Text style={ui.muted}>取引状況で進捗を確認できます。</Text>{!!error&&<Text accessibilityRole="alert" style={ui.error}>{error}</Text>}<Button title="続けて登録" secondary disabled={busy} onPress={onReset}/></View>;
 return <ApplicationSummary reference={reference} items={items} active={active} busy={busy} notice={notice} error={error||draftError} onRemove={id=>{onChange(items.filter(item=>item.id!==id));setConsentSignature(null)}} onUpdate={(id,patch)=>{onChange(items.map(item=>item.id===id?{...item,...patch}:item));setConsentSignature(null)}} onContinue={onBack} onProceed={()=>void submit()} proceedLabel={busy?'申請中…':'申請する'} canProceed={!validation&&agreed} form={<View style={{gap:10,marginTop:6}}>
  {reference.estimate?.amountJpy!=null&&reference.estimate.amountJpy<100000&&<Text style={ui.muted}>融資は10万円からです。カードを追加して再計算できます。</Text>}
  <Field label="融資希望額（円・任意）" placeholder="金額を入力" value={value.requestedAmount} onChangeText={requestedAmount=>change({requestedAmount})} keyboardType="number-pad" maxLength={16} editable={!busy&&items.length>0}/>
  {(ineligible||!!value.requestedAmount)&&!!validation&&<Text accessibilityRole="alert" style={ui.error}>{validation}</Text>}
  <Button title={notesOpen?'相談内容を閉じる':value.notes?'相談内容を編集（任意）':'相談内容を追加（任意）'} secondary disabled={busy} onPress={()=>setNotesOpen(!notesOpen)}/>
  {notesOpen&&<Field label="相談内容（任意）" value={value.notes} onChangeText={notes=>change({notes})} multiline maxLength={1000} editable={!busy}/>}
  <Text style={ui.muted}>{LENDING_GRADE_ONLY}{LENDING_RETURN_NOTICE}</Text>
  <ConsentLinks/>
  <View style={ui.row}><RoyalSwitch accessibilityLabel="すべてPSA10であることを確認し、査定依頼の登録に同意する" value={agreed} disabled={busy||!items.length||ineligible||reference.loading||!reference.estimate} onValueChange={checked=>setConsentSignature(checked?consentKey:null)}/><Text style={[ui.body,{flex:1}]}>すべてPSA10であることを確認し、査定依頼の登録に同意します</Text></View>
  <Text style={ui.muted}>正式な融資条件は現物確認後に確定します。</Text>
 </View>}/>;
}
