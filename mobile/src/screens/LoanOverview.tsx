import {Pressable,Text,View} from 'react-native';
import type {WorkflowLoan} from '../../../lib/lending/workflow-types';
import {RoyalIcon} from '../RoyalIcon';
import {colors} from '../theme';
import {date,ui,yen} from '../ui';

function ValueRow({label,value}:{label:string;value:string}){
 return <View style={[ui.row,{justifyContent:'space-between',flexWrap:'wrap',gap:4}]}>
  <Text style={ui.muted}>{label}</Text>
  <Text style={[ui.body,{fontWeight:'600',fontVariant:['tabular-nums']}]}>{value}</Text>
 </View>;
}

export function LoanOption({title,onPress}:{title:string;onPress:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityLabel={title} onPress={onPress}
  style={({pressed})=>[ui.row,{minHeight:46,borderTopWidth:1,borderColor:colors.border,opacity:pressed?.6:1}]}>
  <Text style={[ui.body,{flex:1,color:colors.gold,fontWeight:'600'}]}>{title}</Text>
  <RoyalIcon name="right"/>
 </Pressable>;
}

export function ActiveBalance({loan,onRepay,waiting}:{loan:WorkflowLoan;onRepay:()=>void;waiting:boolean}){
 return <View style={{gap:6}}>
  <Text style={ui.label}>返済必要額</Text>
  <Text style={ui.amount}>{yen(loan.payoff_jpy)}</Text>
  <ValueRow label="返済期限" value={date(loan.due_at)}/>
  <ValueRow label="借入元本" value={yen(loan.principal_jpy)}/>
  <Pressable accessibilityRole="button" onPress={onRepay} style={({pressed})=>[ui.button,{marginTop:6,backgroundColor:waiting?colors.active:colors.gold,opacity:pressed?.75:1}]}>
   <Text style={[ui.buttonText,{color:waiting?colors.gold:colors.surface}]}>{waiting?'返済手続きを確認':'返済する'}</Text>
  </Pressable>
 </View>;
}

export function ForfeitedBalance({loan}:{loan:WorkflowLoan}){
 // A forfeiture clears the outstanding balance. Use the recorded disbursement, never the requested amount.
 const entry=loan.ledger.find(row=>row.kind==='forfeiture');
 const closedAt=entry?.created_at??loan.events.find(event=>event.to_status==='forfeited')?.created_at;
 const borrowed=loan.ledger.find(row=>row.kind==='disbursement')?.amount_jpy??loan.terms?.principalJpy??entry?.amount_jpy;
 return <View style={{gap:6}}>
  <Text style={ui.title}>契約終了</Text>
  {closedAt&&<ValueRow label="質流れ日" value={date(closedAt)}/>}
  {borrowed!=null&&<ValueRow label="借入額" value={yen(borrowed)}/>}
 </View>;
}

export function ContractTerms({loan}:{loan:WorkflowLoan}){
 const terms=loan.terms;
 if(!terms)return null;
 const {principalJpy,monthlyRateBps,termMonths,feesJpy}=terms;
 const total=principalJpy+Math.ceil(principalJpy*monthlyRateBps*termMonths/10000);
 return <View style={{gap:8}}>
  <Text style={ui.title}>融資条件</Text>
  <ValueRow label="借入額" value={yen(principalJpy)}/>
  <ValueRow label="月利" value={monthlyRateBps/100+'%'}/>
  <ValueRow label="手数料" value={yen(feesJpy)}/>
  <View style={{gap:5,backgroundColor:colors.active,padding:12,borderRadius:10}}>
   <Text style={ui.label}>{loan.funded_at?'契約時の満期返済額':'満期返済予定額'}</Text>
   <Text style={[ui.amount,{fontSize:26}]}>{yen(total)}</Text>
   <ValueRow label={loan.funded_at?'当初の返済期限':'返済期限'} value={'融資実行日から'+termMonths+'か月'}/>
  </View>
  <Text style={ui.muted}>期限前返済手数料は月単位で切り上げ、最低1か月分です。期限経過後は質流れの確認対象になります。</Text>
  {loan.requests.filter(r=>r.kind==='extension'&&r.status==='completed').map(r=><Text key={r.id} style={ui.muted}>延長記録　質料 {yen(r.amount_jpy)} / 期限 {date(r.consent_terms.newDueAt??null)}</Text>)}
 </View>;
}
