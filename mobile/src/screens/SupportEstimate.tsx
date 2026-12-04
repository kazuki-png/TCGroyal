import {ConsentLinks} from './ConsentLinks';
import {LENDING_GRADE_ONLY,LENDING_RETURN_NOTICE} from '../../../lib/lending/grade-policy';
import { useRef, useState } from 'react';
import { randomUUID } from 'expo-crypto';
import type { SupportCase } from '../../../lib/lending/support-case-types';
import { lendingApi } from '../api';
import { Linking, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { buildSupportEstimateMessage, SUPPORT_LINE_URL, type SupportEstimateDraft } from '../support-estimate';
import {RoyalSwitch as Switch, Button, Field, ui } from '../ui';

export function SupportEstimate({connected=false,onRegistered,onLogin,initialDraft,items,onBusyChange}:{connected?:boolean;onRegistered?:(item:SupportCase)=>Promise<void>;onLogin?:()=>void;initialDraft?:SupportEstimateDraft;items?:import('../../../lib/lending/collateral-types').CollateralItem[];onBusyChange?:(busy:boolean)=>void}) {
  const [draft, setDraft] = useState<SupportEstimateDraft>(()=>initialDraft??{ reason: 'other', cardName: '', cardNumber: '', condition: '', requestedAmount: '', notes: '' });
  const [consent, setConsent] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('');
  const [registered,setRegistered]=useState<SupportCase|null>(null);
  const retry=useRef<{signature:string;key:string}|null>(null);
  async function register(){
    if(busy||!consent||registered)return;
    setBusy(true);setError('');setNotice('');
    try{
      const submitted=items?{...draft,items}:draft;
      buildSupportEstimateMessage(submitted);
      const signature=JSON.stringify(submitted);if(retry.current?.signature!==signature)retry.current={signature,key:randomUUID()};
      onBusyChange?.(true);
      const data=await lendingApi<{case:SupportCase}>('/support-cases',{body:{action:'create',draft:submitted,consent:true,psa10Confirmed:true,key:retry.current.key}});
      setRegistered(data.case);setNotice('査定依頼を受け付けました。取引状況で進捗を確認できます。必要に応じてLINEでご相談ください。');
      await onRegistered?.(data.case).catch(()=>setNotice('案件は登録済みです。取引状況を更新して確認してください。'));
    }catch(cause){setError(cause instanceof Error?cause.message:'相談を登録できません。');}finally{setBusy(false);onBusyChange?.(false);}
  }
  function change<K extends keyof SupportEstimateDraft>(key: K, value: SupportEstimateDraft[K]) {
    setDraft(current => ({ ...current, [key]: value })); setConsent(false); setNotice(''); setError('');
  }
  async function contact() {
    if (busy || !registered) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const message = buildSupportEstimateMessage(items?{...draft,items}:draft,registered.reference);
      await Clipboard.setStringAsync(message);
      setNotice('相談内容をコピーしました。公式LINEのトークに貼り付け、カードの表裏の写真を添付して送信してください。');
      try { await Linking.openURL(SUPPORT_LINE_URL); }
      catch { setError('LINEを開けませんでした。コピーした内容をTCG ROYAL公式LINEへ送ってください。'); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : '相談内容を準備できませんでした。'); }
    finally { setBusy(false); }
  }
  if(!connected)return <View style={ui.card}><Text style={ui.title}>個別見積もりを相談</Text><Text style={ui.body}>相談案件を会員アカウントに登録すると、LINEでのご相談後も「取引状況」から進捗を確認できます。</Text><Button title="ログインして相談を登録" onPress={()=>onLogin?.()}/></View>;
  return <View style={ui.card}>
    <Text accessibilityRole="header" style={ui.title}>{items?'カードをまとめて査定依頼':'サポートへ個別見積もりを相談'}</Text>
    <Text style={ui.body}>{LENDING_GRADE_ONLY}{LENDING_RETURN_NOTICE}</Text>
    <Text style={ui.muted}>査定依頼を登録すると、取引状況で見積もりを確認できます。追加の写真やご質問は公式LINEからご相談ください。</Text>
    {error ? <Text accessibilityRole="alert" style={ui.error}>{error}</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={ui.success}>{notice}</Text> : null}
    {registered?<><Text selectable style={ui.amount}>{registered.reference}</Text><Text style={ui.body}>査定依頼を受付済み</Text><Button title="受付番号付きの相談文をコピーしてLINEを開く" disabled={busy} onPress={()=>void contact()}/><Text style={ui.muted}>取引状況からいつでも進捗を確認できます。LINEを開いただけでは送信済みにはなりません。</Text></>:<>
    {!items&&<Field label="カード名（必須）" value={draft.cardName} onChangeText={value => change('cardName', value)} maxLength={100} editable={!busy}/>}
    {!items&&<Field label="収録セット・カード番号（任意）" value={draft.cardNumber} onChangeText={value => change('cardNumber', value)} maxLength={100} editable={!busy}/>}
    {!items&&<Field label="カードの状態・鑑定情報（任意）" value={draft.condition} onChangeText={value => change('condition', value)} placeholder="傷・白欠けの有無など" multiline maxLength={300} editable={!busy}/>}
    <Field label={items?'借入希望額・全カード合計・円（任意）':'借入希望額・円（任意）'} value={draft.requestedAmount} onChangeText={value => change('requestedAmount', value)} keyboardType="number-pad" maxLength={8} editable={!busy}/>
    <Field label="相談内容（任意）" value={draft.notes} onChangeText={value => change('notes', value)} multiline maxLength={1000} editable={!busy}/>
    <Text style={ui.muted}>LINEではカードの表面・裏面、傷がわかる写真を添付してください。本人確認書類やパスワードは送らないでください。</Text>
    <ConsentLinks/><View style={ui.row}><Switch accessibilityLabel="すべてPSA10であることを確認し、相談内容の保存と共有に同意する" value={consent} onValueChange={setConsent} disabled={busy}/><Text style={[ui.body, { flex: 1 }]}>すべてPSA10であることを確認し、相談内容の保存と共有に同意します</Text></View>
    <Button title={busy ? '登録中…' : '査定依頼を送信'} disabled={busy || !consent || !draft.cardName.trim()} onPress={() => void register()}/>
    </>}
    <Text style={ui.muted}>案件の登録では融資申込・契約は成立しません。サポートからの見積もり提示後、アプリで内容を確認してお申し込みください。</Text>
  </View>;
}
