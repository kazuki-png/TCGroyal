import type {DiscoveryCard} from '../lib/lending/discovery-types';
import {GuestAssessment} from './src/screens/GuestAssessment';
import {LENDING_RETURN_NOTICE} from '../lib/lending/grade-policy';
import {ConsentLinks} from './src/screens/ConsentLinks';
import {Alert} from './src/alert';
import {colors} from './src/theme';
import {RoyalIcon} from './src/RoyalIcon';
import {LendingWordmark} from './src/LendingWordmark';
import {RoyalSwitch as Switch,Button} from './src/ui';
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, BackHandler, Linking, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { LOAN_STATUS_LABELS, type LoanCommand, type WorkflowLoan, type WorkflowState } from '../lib/lending/workflow-types';
import { connectPreview, disconnectPreview, loadWorkflow, workflowRequest, lendingApi, getInboxStorageKey, restorePreview, getRememberedPreviewUrl, clearRuntimeSession, switchedSupabaseUser, isSupabasePreviewConnected } from './src/api';
import {ApplicationCartButton} from './src/screens/ApplicationCartButton';
import {ApplicationScreen as AssessmentScreen} from './src/screens/ApplicationScreen';
import {HomeBanners} from './src/screens/HomeBanners';
import {HomeScreen} from './src/screens/HomeScreen';
import {TransactionList} from './src/screens/TransactionList';
import {buildTransactions} from '../lib/lending/transactions';
import {useApplicationDraft,clearApplicationDraft} from './src/use-application-draft';
import {collateralQuantity} from '../lib/lending/collateral-types';
import {ActiveBalance,ContractTerms,ForfeitedBalance,LoanOption} from './src/screens/LoanOverview';
import {BankPayment} from './src/screens/BankPayment';
import { AccountScreen } from './src/screens/AccountScreen';
import { NotificationsScreen } from './src/screens/NotificationsScreen';
import {ConnectionDiagnostics} from './src/screens/ConnectionDiagnostics';
import { SupportCasesScreen } from './src/screens/SupportCasesScreen';
import { SupportEstimate } from './src/screens/SupportEstimate';
import { SupabaseLogin } from './src/screens/SupabaseLogin';
import { supabaseAuth, handleSupabaseAuthLink, supabaseAuthError, type AuthLinkResult } from './src/supabase-auth';
import { DEFAULT_PREVIEW_URL } from './src/remembered-access';
import { InboxScreen } from './src/screens/InboxScreen';
import { buildInbox, type InboxItem } from './src/inbox';
import { useInboxReceipts } from './src/useInboxReceipts';
import type { AccountState } from '../lib/lending/mobile-types';
import type {SupportCase,SupportCaseList} from '../lib/lending/support-case-types';
import {registerStatusPush,watchStatusPushToken,unregisterStatusPush,reportStatusPush} from './src/status-push';
import {CollateralLines} from './src/screens/CollateralLines';
import {appBackActions} from './src/back-actions';
import {useAppBack} from './src/use-app-back';

const yen = (n: number) => `¥${n.toLocaleString('ja-JP')}`;
const date = (value: string | null) => value ? new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }) : '—';
function Action({ label, onPress, disabled = false }: { label: string; onPress: () => void; disabled?: boolean }) {
  return <Button title={label} disabled={disabled} onPress={onPress}/>;
}
function DetailBack({label,disabled,onBack}:{label:string;disabled:boolean;onBack:()=>void}){
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onBack}
    style={{width:44,height:44,marginVertical:-8,marginLeft:-10,alignItems:'center',justifyContent:'center'}}>
    <RoyalIcon name="back"/>
  </Pressable>;
}
type Send = (body: Record<string, unknown>) => Promise<void>;
function LoanTile({ loan, reference, send, busy,onNavigate,children,initialPanel='summary' }: { children?:React.ReactNode;onNavigate:()=>void;loan: WorkflowLoan;reference:string; send: Send; busy: boolean;initialPanel?:'summary'|'repayment'|'extension' }) {
  const [cancelReason, setCancelReason] = useState('');
  const [consent, setConsent] = useState(false);
  const [additionalConsent, setAdditionalConsent] = useState(false);
  const [additional, setAdditional] = useState('10000');
  const command = (action: LoanCommand, payload: Record<string, unknown> = {}) => void send({ type: 'command', loanId: loan.id, version: loan.version, action, payload });
  const pending = loan.requests.find(r => r.status === 'pending');
  const terms = loan.terms;
  const [requestedPanel,changePanel]=useState<'summary'|'terms'|'repayment'|'extension'|'additional'|'history'|'cancel'>(initialPanel);
  const active=['active','repayment_pending'].includes(loan.status);
  const forfeited=loan.status==='forfeited';
  const canExtend=loan.status==='active'&&!pending&&!!loan.due_at&&Date.parse(loan.evaluated_at)<Date.parse(loan.due_at);
  const panel=(requestedPanel==='extension'||requestedPanel==='additional')&&!canExtend||requestedPanel==='repayment'&&!active?'summary':requestedPanel;
  function setPanel(next:typeof requestedPanel){changePanel(next);onNavigate()}
  useAppBack(panel!=='summary',20,()=>{if(!busy)setPanel('summary');return true});
  return <><View style={[styles.card,{padding:14,gap:12,borderRadius:14}]}>
    <View style={[styles.row,{gap:4}]}>
      <DetailBack label={panel==='summary'?'前の画面に戻る':'取引詳細に戻る'} disabled={busy}
        onBack={()=>panel==='summary'?appBackActions.dispatch():setPanel('summary')}/>
      <Text selectable style={[styles.badge,{flex:1}]}>{LOAN_STATUS_LABELS[loan.status]} · {reference}</Text>
    </View>
    {panel==='summary'&&<>
    {active&&<ActiveBalance loan={loan} waiting={!!pending||loan.status==='repayment_pending'} onRepay={()=>setPanel('repayment')}/>}
    {forfeited&&<ForfeitedBalance loan={loan}/>}
    {!loan.collateral_items?.length&&<Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">{loan.card_name}</Text>}
    {loan.exception_return&&<View style={{gap:6}}>
      <Text style={styles.badge}>{loan.exception_return.returnedAt?'対象外カードを着払いで返送しました':'対象外カードを着払いで返送します'}</Text>
      {loan.exception_return.excluded.map((item,index)=><Text key={index} style={styles.body}>{item.name} × {item.quantity}枚 {item.certificationNumbers.filter(Boolean).join('、')}</Text>)}
      {loan.exception_return.reference&&<Text selectable style={styles.body}>追跡番号 {loan.exception_return.reference}</Text>}
      {!!loan.exception_return.retained.length&&<Text style={styles.muted}>再査定の対象カード</Text>}
    </View>}
    {(!loan.exception_return||loan.exception_return.retained.length>0)&&<CollateralLines items={loan.collateral_items}/>}
    {!!loan.cert_number&&<Text style={styles.muted}>PSA / 鑑定番号 {loan.cert_number}</Text>}
    {!active&&!forfeited&&<>
     <Text style={styles.muted}>申込希望額</Text>
     <Text style={styles.amount}>{yen(loan.requested_jpy)}</Text>
    </>}
    {terms&&loan.status==='offered'&&<Action label="融資条件を確認する" onPress={()=>setPanel('terms')}/>}
    <View>
     {canExtend&&<LoanOption title="期限の延長を確認" onPress={()=>setPanel('extension')}/>}
     {terms&&loan.status!=='offered'&&<LoanOption title="契約条件を見る" onPress={()=>setPanel('terms')}/>}
     <LoanOption title="手続き履歴を見る" onPress={()=>setPanel('history')}/>
     {canExtend&&<LoanOption title="追加借入を相談" onPress={()=>setPanel('additional')}/>}
    </View>
    </>}
    {panel==='terms'&&<ContractTerms loan={loan}/>}
    {terms && loan.status === 'offered' && panel==='terms'&& <>
      <ConsentLinks/><View style={styles.row}><Switch accessibilityLabel="契約条件への同意" value={consent} onValueChange={setConsent} disabled={busy} /><Text style={[styles.body,{flex:1}]}>条件を確認し、同意します</Text></View>
      <Action label="この条件に同意する" disabled={busy || !consent} onPress={() => command('accept', { termsAccepted: true })} />
    </>}
    {panel==='summary'&&loan.status==='submitted'&&<Text style={styles.muted}>PSA10のカードのみお送りください。{LENDING_RETURN_NOTICE}</Text>}
    {panel==='summary'&&['submitted','received','offered','accepted'].includes(loan.status) && <Action label="申込をキャンセル・返却を依頼" disabled={busy} onPress={()=>setPanel('cancel')}/>}
    {panel==='cancel'&&['submitted','received','offered','accepted'].includes(loan.status)&&<>
      <Text style={styles.body}>受領済みのカードは返却待ちになります。キャンセル後は融資を実行しません。</Text>
      <TextInput accessibilityLabel="キャンセル理由（任意）" placeholder="キャンセル理由（任意）" value={cancelReason} onChangeText={setCancelReason} maxLength={500} multiline style={styles.input} editable={!busy}/>
      <Action label="キャンセルして返却を依頼" disabled={busy} onPress={()=>Alert.alert('申込をキャンセルしますか？','預けたカードは返却手続きを行います。',[{text:'戻る',style:'cancel'},{text:'キャンセルする',style:'destructive',onPress:()=>command('cancel',{reason:cancelReason.trim()||'利用者による申込キャンセル'})}])}/>
    </>}
    {['active','repayment_pending'].includes(loan.status)&&panel==='repayment'&&<BankPayment loan={loan} kind="repayment" busy={busy} onReport={command}/>}
    {canExtend&&<>
        {panel==='extension'&&<BankPayment loan={loan} kind="extension" busy={busy} onReport={command}/>}
        {panel==='additional'&&<><TextInput accessibilityLabel="追加借入の相談額" value={additional} onChangeText={setAdditional} keyboardType="number-pad" style={styles.input} editable={!busy} />
        <Text style={styles.muted}>追加借入は再査定・変更契約が必要です。ここでは相談のみ受け付けます。</Text>
        <View style={styles.row}><Switch accessibilityLabel="追加借入の相談申請への同意" value={additionalConsent} onValueChange={setAdditionalConsent} disabled={busy} /><Text style={styles.body}>相談申請の内容を確認しました</Text></View>
        <Action label="追加借入を相談" disabled={busy || !additionalConsent || !/^\d+$/.test(additional) || Number(additional) < 10000 || Number(additional) % 10000 !== 0 || Number(additional) > 10000000 - loan.principal_jpy} onPress={() => command('request_additional', { amountJpy: Number(additional), termsAccepted: true })} /></>}
    </>}
    {pending && <Text style={styles.badge}>{pending.kind === 'extension' ? '延長申請' : '追加借入相談'}を確認中</Text>}
    {loan.status === 'repayment_pending' && <Text style={styles.muted}>運営が入金を照合しています。確認後にカードを返却します。</Text>}
    {panel==='history'&&<><Text style={styles.label}>手続き履歴</Text>
    {loan.events.map(event => <Text key={event.version} style={styles.muted}>{date(event.created_at)} / {LOAN_STATUS_LABELS[event.to_status]}{event.reason ? ` / ${event.reason}` : ''}</Text>)}</>}
  </View>{panel==='summary'&&children}</>;
}

export default function App() {
  return <SafeAreaProvider><LendingApp /></SafeAreaProvider>;
}
function LendingApp() {
  const insets = useSafeAreaInsets();
  const compactHeader = useWindowDimensions().width < 360;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollPositions=useRef<Record<string,number>>({});
  const [toolsOpen, setToolsOpen] = useState(false);
  const [basketRequest,setBasketRequest]=useState(0);
  const [restoring, setRestoring] = useState(true);
  const [supportOpen, setSupportOpen] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const authLinkSequence = useRef(0);
  const [authLanding, setAuthLanding] = useState<{id: number; result: AuthLinkResult} | null>(null);
  const [expiredLink, setExpiredLink] = useState(false);

  const [tab, setTab] = useState<'home'|'assessment'|'loans'|'inbox'|'account'>('home');
  const [state, setState] = useState<WorkflowState | null>(null);
  const [inboxAccount, setInboxAccount] = useState<AccountState | null>(null);
  const [inboxCases,setInboxCases]=useState<SupportCase[]>([]);
  const [focusedLoan, setFocusedLoan] = useState<string | null>(null);
  const [loanEntry,setLoanEntry]=useState<{id:string;panel:'repayment'|'extension'}|null>(null);
  const [accountPage,setAccountPage]=useState<'identity'|undefined>();
  const [applyRequest,setApplyRequest]=useState(0);
  const [returnToInbox,setReturnToInbox]=useState(false);
  const [now, setNow] = useState(Date.now);
  const [guestCard,setGuestCard]=useState<DiscoveryCard|null>(null);
  const draft=useApplicationDraft(state?getInboxStorageKey():null);
  const transactions=useMemo(()=>buildTransactions(state?.loans??[],inboxCases,now),[state,inboxCases,now]);
  const images=useMemo(()=>{
    const map=new Map<string,string>();
    for(const record of [...(state?.loans??[]),...inboxCases]){
      const image=record.collateral_items?.find(row=>row.imageUrl)?.imageUrl;
      if(image)map.set(record.id,image);
    }
    return map;
  },[state,inboxCases]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [accessUrl, setAccessUrl] = useState(process.env.EXPO_PUBLIC_LENDING_API_URL ?? DEFAULT_PREVIEW_URL);
  const [accessCode, setAccessCode] = useState('');
  useEffect(()=>{const subscription=BackHandler.addEventListener('hardwareBackPress',()=>appBackActions.dispatch());return()=>subscription.remove()},[]);
  useAppBack(busy,90,()=>true);
  useAppBack(toolsOpen,100,()=>{if(!busy)setToolsOpen(false);return true});
  useAppBack(!!state&&(returnToInbox||tab==='loans'&&!!focusedLoan)||!state&&supportOpen,10,()=>{
   if(state&&returnToInbox){setReturnToInbox(false);setTab('inbox');setFocusedLoan(null)}
   else if(state&&focusedLoan)setFocusedLoan(null);
   else setSupportOpen(false);
   scroll.current?.scrollTo({y:0,animated:false});return true;
  });
  const reload = useCallback(async () => { const key=getInboxStorageKey();const [data,account]=await Promise.all([loadWorkflow(),lendingApi<AccountState>('/account')]);const cases=data.supportCases??(await lendingApi<SupportCaseList>('/support-cases')).cases;if(key!==getInboxStorageKey())return;setState(data);setInboxAccount(account);setInboxCases(cases);setNow(Date.now()); },[]);
  const inbox = useMemo(() => buildInbox(state, inboxAccount, now,inboxCases), [state, inboxAccount, now,inboxCases]);
  const statusPushKey=state?getInboxStorageKey():null;
  useEffect(()=>{
   if(!statusPushKey||Platform.OS==='web')return;
   void registerStatusPush().catch(()=>{});
   const changed=watchStatusPushToken();
   void Notifications.getLastNotificationResponseAsync().then(last=>{if(last?.notification.request.content.data?.screen==='loans'){setTab('loans');setFocusedLoan(null);setReturnToInbox(false);void reload().catch(()=>{})}}).catch(()=>{});
   return()=>changed.remove();
  },[statusPushKey,reload]);
  const receipts = useInboxReceipts(state ? getInboxStorageKey() : null);
  const readIds = new Set(receipts.readIds);
  const unreadCount = receipts.ready ? inbox.filter(item => !readIds.has(item.id)).length : 0;
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 60000); return () => clearInterval(timer); }, []);
  useEffect(() => {
    let live = true;
    void (async () => {
      try { const url = await restorePreview(); if (!live) return; if (url) setAccessUrl(url); if (url || __DEV__) await reload(); }
      catch { if (live && !authLinkSequence.current) { setAccessUrl(getRememberedPreviewUrl() ?? DEFAULT_PREVIEW_URL); setNotice('接続を復元できませんでした。通信状態や共有URLを確認し、再度ログインしてください。'); } }
      finally { if (live) setRestoring(false); }
    })();
    return () => { live = false; };
  }, [reload]);
  useEffect(() => {
    let live = true;
    const subscription = supabaseAuth.auth.onAuthStateChange((event, session) => {
      if (session && switchedSupabaseUser(session.user.id)) {
        clearRuntimeSession(); setState(null); setInboxAccount(null); setInboxCases([]); setReturnToInbox(false); setFocusedLoan(null);
        setNotice('別のタブで会員が切り替わりました。ログインし直してください。');
      }
      if (event === 'PASSWORD_RECOVERY') { clearRuntimeSession(); setState(null); setInboxAccount(null);setInboxCases([]);setReturnToInbox(false);setFocusedLoan(null); setRecovering(true); }
      if (event === 'SIGNED_OUT' && isSupabasePreviewConnected()) {void unregisterStatusPush(false).catch(()=>{}); clearRuntimeSession(); setState(null); setInboxAccount(null);setInboxCases([]);setReturnToInbox(false);setFocusedLoan(null); }
    }).data.subscription;
    async function open(url: string) {
      try {
        const result = await handleSupabaseAuthLink(url);
        if (!live || !result) return;
        // A deep link can arrive while the signup form is still mounted.
        // Start a fresh login/recovery screen, including on the same tab.
        authLinkSequence.current++;
        clearRuntimeSession();
        setState(null); setInboxAccount(null); setInboxCases([]);
        setReturnToInbox(false); setFocusedLoan(null); setAccountPage(undefined);
        setToolsOpen(false); setSupportOpen(false);
        setNotice(''); setError('');
        setRecovering(result.kind === 'recovery');
        setExpiredLink(false);
        setAuthLanding({ id: authLinkSequence.current, result });
        setTab('account');
        scrollPositions.current.account = 0;
        requestAnimationFrame(() => scroll.current?.scrollTo({y:0,animated:false}));
      }
      catch (cause) {
        if (!live) return;
        const message = supabaseAuthError(cause);
        const code = (cause as {code?: string})?.code;
        setExpiredLink(code === 'otp_expired' || code === 'flow_state_not_found' || message.startsWith('確認リンクが無効'));
        setError(message);
      }
    }
    const links = Linking.addEventListener('url', event => { void open(event.url); });
    void Linking.getInitialURL().then(url => { if (url && live) void open(url); });
    return () => { live = false; links.remove(); subscription.unsubscribe(); };
  }, []);
  useEffect(() => {
    if(Platform.OS==='web')return;
    const report = (data: Record<string, unknown> | undefined) => {
      if (typeof data?.testId === 'string') void lendingApi('/notifications', { body: { action: 'received', testId: data.testId } }).catch(() => {});
      if(typeof data?.notificationId==='string')void reportStatusPush(data.notificationId).catch(()=>{});
    };
    const received = Notifications.addNotificationReceivedListener(n => { setNotice('通知を受信しました。'); report(n.request.content.data);if(n.request.content.data?.screen==='loans')void reload().catch(()=>{}); });
    const tapped = Notifications.addNotificationResponseReceivedListener(n => { const data = n.notification.request.content.data; if (data?.testId || data?.screen === 'notifications') setToolsOpen(true); else { setTab(data?.screen==='loans'?'loans':'inbox');setFocusedLoan(null);setReturnToInbox(false); void reload().catch(() => {}); } report(data); });
    return () => { received.remove(); tapped.remove(); };
  }, [reload]);
  const send: Send = async body => {
    if (busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await workflowRequest(body);
      setNotice('手続きを記録しました。');
      await reload();
    } catch (cause) { setError(cause instanceof Error ? cause.message : '通信に失敗しました。'); }
    finally { setBusy(false); }
  };
  async function connect() {
    setBusy(true); setError('');
    try { await connectPreview(accessUrl, accessCode); await reload(); setAccessCode('');
      const last = Platform.OS==='web'?null:await Notifications.getLastNotificationResponseAsync();
      if (last?.notification.request.content.data?.screen === 'notifications') { setToolsOpen(true); const testId = last.notification.request.content.data.testId; if (typeof testId === 'string') await lendingApi('/notifications', { body: { action: 'received', testId } }); }
    }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Previewに接続できません。'); }
    finally { setBusy(false); }
  }
  async function refresh() {
    if (busy) return; setBusy(true);setError('');
    try { await reload(); } catch (cause) { setError(cause instanceof Error ? cause.message : '情報を更新できません。'); } finally { setBusy(false); }
  }
  // React Native Web's RefreshControl doesn't implement the native pull gesture.
  const pullStart=useRef<{x:number;y:number}|null>(null);
  const [releaseToRefresh,setReleaseToRefresh]=useState(false);
  const webPull=Platform.OS==='web'&&state&&tab==='loans';
  function switchTab(next: typeof tab) {
    pullStart.current=null;setReleaseToRefresh(false);
    setExpiredLink(false); setSupportOpen(false);
    if (next !== 'account') setAuthLanding(null);
    if(!state&&next!=='account')setGuestCard(null);
    if(next==='assessment'){setApplyRequest(value=>value+1);scrollPositions.current.assessment=0;}
    setTab(next);setAccountPage(undefined);setReturnToInbox(false); setError(''); setNotice(''); if (next === 'inbox' && state) void refresh(); requestAnimationFrame(()=>scroll.current?.scrollTo({y:scrollPositions.current[next]??0,animated:false}));
  }
  async function signOut() {
    if (busy || restoring) return; setBusy(true);
    setGuestCard(null);
    await unregisterStatusPush(false).catch(()=>{});
    try { const key=getInboxStorageKey();if(key)await clearApplicationDraft(key);await disconnectPreview(); } catch { setError('ログイン情報を削除できません。もう一度お試しください。'); setBusy(false); return; } setState(null); setInboxAccount(null);setInboxCases([]); setFocusedLoan(null);
    setNotice(''); setError('');
    setTab('home');setApplyRequest(0);setReturnToInbox(false); setBusy(false);
  }
  function openInboxItem(item: InboxItem) { switchTab(item.target);setReturnToInbox(true); setFocusedLoan(item.loanId?`loan:${item.loanId}`:item.caseId?`case:${item.caseId}`:null); }
  const showLinkHelp = !state && !recovering && expiredLink && !!error;
  const showGuestSupport = !recovering && !authLanding && !showLinkHelp && (tab === 'loans' || tab === 'inbox');
  return <KeyboardAvoidingView style={[styles.screen, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <StatusBar style="dark" />
    <View style={[styles.header,compactHeader&&{paddingHorizontal:12,gap:6}]}>
      <LendingWordmark compact={compactHeader}/>
      <View style={{flexDirection:'row',alignItems:'center',gap:8}}>
      {process.env.EXPO_PUBLIC_LENDING_CHANNEL!=='production'&&<Pressable accessibilityRole="button" accessibilityLabel="テスト環境の設定と機能を開く" disabled={busy} onPress={() => setToolsOpen(true)} style={styles.environment}>
        <View style={styles.environmentDot}/><Text maxFontSizeMultiplier={1.3} style={styles.badge}>テスト環境</Text>
      </Pressable>}
      <ApplicationCartButton disabled={busy} count={collateralQuantity(draft.items)} onPress={()=>{setTab('assessment');setBasketRequest(value=>value+1);setError('');setNotice('')}}/>
      </View>
    </View>
    {!(state&&(tab==='assessment'||tab==='inbox'))&&<ScrollView ref={scroll}
      onScroll={event=>{scrollPositions.current[tab]=event.nativeEvent.contentOffset.y}}
      scrollEventThrottle={webPull?16:100}
      onTouchStart={webPull?({nativeEvent:e})=>{
        pullStart.current=!busy&&e.touches.length===1&&(scrollPositions.current.loans??0)<=0?{x:e.touches[0].pageX,y:e.touches[0].pageY}:null;
      }:undefined}
      onTouchMove={webPull?({nativeEvent:e})=>{
        const start=pullStart.current;
        if(!start||!e.touches.length)return;
        const touch=e.touches[0];
        const dy=touch.pageY-start.y;
        if(e.touches.length!==1||dy< -6||Math.abs(touch.pageX-start.x)>45||(scrollPositions.current.loans??0)>0)pullStart.current=null;
        setReleaseToRefresh(!!pullStart.current&&dy>=64);
      }:undefined}
      onTouchEnd={webPull?({nativeEvent:e})=>{
        const start=pullStart.current;
        pullStart.current=null;setReleaseToRefresh(false);
        const touch=e.changedTouches[0];
        if(start&&touch&&touch.pageY-start.y>=64&&Math.abs(touch.pageX-start.x)<=45)void refresh();
      }:undefined}
      onTouchCancel={webPull?()=>{pullStart.current=null;setReleaseToRefresh(false)}:undefined} contentContainerStyle={[styles.content,tab==='home'&&styles.homeContent]} keyboardShouldPersistTaps="handled" refreshControl={state?<RefreshControl refreshing={busy} onRefresh={() => void refresh()} tintColor={colors.gold} />:undefined}>
      {tab==='home'&&!state&&!showLinkHelp&&<HomeBanners active={!toolsOpen}/>}
      {error && !showLinkHelp ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={styles.success}>{notice}</Text> : null}
      {!state && (busy || restoring) && <ActivityIndicator accessibilityLabel="接続を確認中" color={colors.gold} />}
      {!state && tab==='home'&&!recovering&&!showLinkHelp?<View style={styles.card}><Text style={styles.title}>カードを選んで申し込む</Text><Text style={styles.body}>名前・型番・写真からカードを探し、複数枚まとめて査定を依頼できます。</Text><Action label="申し込みを始める" onPress={()=>switchTab('assessment')}/><Text style={styles.muted}>査定依頼 → カードの現物確認 → 正式な条件の確認。契約にはログインと本人確認が必要です。</Text></View>:!state&&tab==='assessment'&&!recovering&&!showLinkHelp?<GuestAssessment onLogin={card=>{setGuestCard(card??null);switchTab('account')}}/>:!state && <>
        {showGuestSupport && <Text style={styles.muted}>{supportOpen ? '登録カードが見つからない場合も、PSA10のカードはサポートへ相談できます。' : tab === 'loans' ? '申込状況・返済額・返済期限を確認できます。ログインしてください。' : '申込や本人確認に関するお知らせを確認できます。ログインしてください。'}</Text>}
        {supportOpen && showGuestSupport ? <><SupportEstimate onLogin={()=>setSupportOpen(false)}/><Action label="ログインへ戻る" onPress={() => setSupportOpen(false)}/></> : <>
        {showGuestSupport && <Action label="個別見積もりを相談" onPress={() => setSupportOpen(true)}/>}
        <SupabaseLogin key={showLinkHelp ? 'expired' : authLanding?.id} expiredLink={showLinkHelp} confirmation={authLanding?.result.kind === 'confirmed' ? authLanding.result : undefined}
          accessUrl={accessUrl} onConnected={async()=>{await reload();if(guestCard)setTab('assessment')}} disabled={busy || restoring} onBusyChange={setBusy} recovering={recovering} onRecovered={() => {setRecovering(false);setAuthLanding(null)}}/>
        </>}
      </>}
      {state&&tab==='home'&&<HomeScreen onPageChange={()=>scroll.current?.scrollTo({y:0,animated:false})} state={state} items={transactions} now={now} banner={<HomeBanners active={!toolsOpen}/>} draftCount={collateralQuantity(draft.items)} onApply={()=>switchTab('assessment')} onTransactions={()=>{switchTab('loans');setFocusedLoan(null)}} onOpen={(id,panel)=>{setLoanEntry(panel?{id,panel}:null);switchTab('loans');setFocusedLoan(id);requestAnimationFrame(()=>scroll.current?.scrollTo({y:0,animated:false}))}} onIdentity={()=>{switchTab('account');setAccountPage('identity')}} onInbox={()=>switchTab('inbox')} notices={inbox}/>}
      {webPull&&(releaseToRefresh||busy)&&<Text style={styles.badge}>{busy?'更新中…':'離して更新'}</Text>}
      {state?.transactionsUnavailable&&<Text style={styles.error}>査定依頼の一部を取得できません。一覧を更新してください。</Text>}
      {state && tab==='loans'&&<TransactionList items={transactions} imageFor={item=>images.get(item.loanId??'')??images.get(item.caseId??'')} selectedId={focusedLoan} onSelect={id=>{setLoanEntry(null);setFocusedLoan(id);scroll.current?.scrollTo({y:0,animated:false})}} onApply={()=>switchTab('assessment')} renderDetail={item=>{
       const loan=state.loans.find(loan=>loan.id===item.loanId);
       const support=inboxCases.find(row=>row.id===item.caseId);
       const details=support?<SupportCasesScreen key={support.id} item={support} showCards={!loan} onChanged={reload}
        back={!loan&&<DetailBack label="前の画面に戻る" disabled={busy} onBack={()=>appBackActions.dispatch()}/>}/>:null;
       if(!loan)return details??<Text style={styles.muted}>一覧を更新してください。</Text>;
       const entry=loanEntry?.id===item.id?loanEntry.panel:'summary';
       return <LoanTile key={`${loan.id}-${loan.version}-${entry}`} initialPanel={entry}
        onNavigate={()=>scroll.current?.scrollTo({y:0,animated:false})}
        loan={loan} reference={item.reference} send={send} busy={busy}>{details}</LoanTile>;
      }}/>}

      {state && tab === 'account' && <AccountScreen initialPage={accountPage} onTransactions={()=>{switchTab('loans');setFocusedLoan(null)}} onUpdated={reload} onSignOut={()=>void signOut()} signingOut={busy}/>}
    </ScrollView>}
    {state && tab === 'inbox' && <InboxScreen items={inbox} readIds={receipts.readIds} ready={receipts.ready} saving={receipts.saving} error={[error,receipts.error].filter(Boolean).join('\n')} onRead={receipts.markRead} onOpen={openInboxItem} onRefresh={() => { if(receipts.error)receipts.retry();void refresh(); }} refreshing={busy} now={now}/>}

      {state && <View key={getInboxStorageKey()+':'+applyRequest} style={tab==='assessment'?{flex:1}:{display:'none'}} accessibilityElementsHidden={tab!=='assessment'} importantForAccessibility={tab==='assessment'?'auto':'no-hide-descendants'}><AssessmentScreen guestCard={guestCard} consumeGuestCard={()=>setGuestCard(null)} onBusyChange={setBusy} onApplied={reload} active={tab==='assessment'&&!toolsOpen} items={draft.items} onChange={draft.change} form={draft.form} onFormChange={draft.changeForm} ready={draft.ready} error={draft.error} basketRequest={basketRequest} onCloseCamera={()=>switchTab('home')}/></View>}
    <View accessibilityRole="tablist" style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
      {([['home','ホーム','home'],['loans','取引状況','transactions'],['assessment','申し込み','plus'],['inbox','お知らせ','mail'],['account','マイページ','person']] as const).map(([key,label,icon]) => <Pressable key={key} accessibilityRole="tab" disabled={busy} accessibilityLabel={key==='assessment'?`申し込み、申込リスト${collateralQuantity(draft.items)}枚`:key === 'inbox' && unreadCount ? `お知らせ、未読${unreadCount}件` : label} accessibilityState={{selected: tab === key}} onPress={() => switchTab(key)} style={[styles.tab, tab === key && key!=='assessment'&&styles.activeTab]}>
        {key==='assessment'?<View style={[styles.applyCircle,tab===key&&styles.applySelected]}><RoyalIcon name="plus" size={22} color={colors.gold}/></View>:<RoyalIcon name={icon} size={20} color={tab===key?colors.gold:colors.muted}/>}
        <Text style={[styles.tabText, tab === key && styles.activeText]}>{label}</Text>
        {key==='assessment'&&draft.items.length>0&&<View style={styles.unreadBadge}><Text style={styles.unreadText}>{collateralQuantity(draft.items)}</Text></View>}
        {key === 'inbox' && unreadCount > 0 && <View style={styles.unreadBadge}><Text style={styles.unreadText}>{unreadCount > 99 ? '99+' : unreadCount}</Text></View>}
      </Pressable>)}
    </View>
    <Modal visible={toolsOpen} animationType="slide" onRequestClose={()=>{appBackActions.dispatch()}}>
      <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <View style={styles.toolsHeader}><Text accessibilityRole="header" style={styles.title}>テスト環境</Text><Pressable accessibilityRole="button" accessibilityLabel="テスト環境を閉じる" disabled={busy} onPress={() => { setToolsOpen(false); }} style={styles.close}><Text style={styles.body}>閉じる</Text></Pressable></View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.muted}>Preview専用です。実際の送金・正式な契約締結は行いません。本人確認にはテスト画像を使用してください。通常ログインはSupabase Authのメール・パスワード認証です。接続コードは動作確認用です。</Text>
          {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
          {notice ? <Text accessibilityLiveRegion="polite" style={styles.success}>{notice}</Text> : null}
          <View style={styles.card}>
            <Text style={styles.title}>接続設定</Text>
            <TextInput accessibilityLabel="接続先URL" style={styles.input} value={accessUrl} onChangeText={setAccessUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="Preview共有URL" placeholderTextColor={colors.muted} editable={!busy&&!restoring&&!state} />
            {!state ? <><Text style={styles.muted}>URLを入力すると、通常画面から会員アカウントでログインできます。接続コードを使う場合はここでログインしてください。</Text>
              <TextInput accessibilityLabel="テスト接続コード" style={styles.input} value={accessCode} onChangeText={setAccessCode} autoCapitalize="none" autoCorrect={false} secureTextEntry placeholder="テスト接続コード" placeholderTextColor={colors.muted} editable={!busy}/>
              <Action label="接続コードでログイン" disabled={busy || restoring || !accessUrl || accessCode.length < 16} onPress={() => void connect()}/>
            </> : <><Text style={styles.success}>接続済み</Text><Action label="接続先を切り替える" disabled={busy} onPress={() => void signOut()}/></>}
          </View>
          <ConnectionDiagnostics connected={!!state}/>
          {state && <NotificationsScreen/>}
        </ScrollView>
      </View>
    </Modal>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingVertical: 12, gap:12,flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderColor: colors.border },
  environment: { minHeight: 40, paddingHorizontal: 10, flexDirection: 'row', gap: 6, alignItems: 'center', borderWidth: 1, borderColor: colors.goldMuted, borderRadius: 8, backgroundColor: colors.active },
  environmentDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.gold },
  footer: { flexDirection: 'row', paddingTop: 6, paddingHorizontal: 10, backgroundColor: colors.background, borderTopWidth: 1, borderColor: colors.border },
  tab: { flex: 1, minHeight: 52, paddingVertical: 4, alignItems: 'center', justifyContent: 'center', borderRadius: 8, gap: 3 },
  unreadBadge: { position: 'absolute', top: 2, right: 10, borderRadius: 10, backgroundColor: colors.gold, paddingHorizontal: 5, minWidth: 19, alignItems: 'center' }, unreadText: { color: colors.background, fontSize: 11, fontWeight: '800' },
  applyCircle:{width:44,height:44,borderRadius:22,backgroundColor:colors.background,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:colors.goldMuted},applySelected:{borderColor:colors.gold},applyIcon:{fontSize:34,color:colors.background,fontWeight:'600'},
  activeTab: { backgroundColor: colors.active }, tabIcon: { fontSize: 24, color: colors.muted, fontWeight: '600' }, tabText: { fontSize: 10, fontWeight: '700', color: colors.muted }, activeText: { color: colors.gold },
  toolsHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, borderBottomWidth: 1, borderColor: colors.border },
  close: { minHeight: 52, minWidth: 64, justifyContent: 'center', alignItems: 'center' },
  screen: { flex: 1, backgroundColor: colors.background }, content: { paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32, gap: 20 },
  homeContent:{paddingHorizontal:16,paddingTop:12,paddingBottom:20,gap:10},
  title: { color: colors.text, fontSize: 19, fontWeight: '700' }, badge: { color: colors.gold, fontSize: 12, fontWeight: '700' },
  card: { backgroundColor: colors.surface, borderRadius: 20, borderColor: colors.border, borderWidth: 1, padding: 20, gap: 14 },
  body: { color: colors.text, fontSize: 14, lineHeight: 23 }, muted: { color: colors.muted, fontSize: 12, lineHeight: 21 },
  label: { color: colors.text, fontSize: 13, fontWeight: '700' }, amount: { color: colors.text, fontSize: 34, fontWeight: '800' },
  button: { backgroundColor: colors.gold, borderRadius: 12, padding: 15, alignItems: 'center', minHeight: 48 }, buttonText: { color: colors.background, fontWeight: '800', fontSize: 14 }, disabled: { opacity: 0.4 },
  input: { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 12, padding: 14, color: colors.text, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 }, flex: { flex: 1 },
  choice: { borderWidth: 1, borderColor: colors.inputBorder, borderRadius: 12, padding: 14 }, chosen: { borderColor: colors.gold, backgroundColor: colors.active },
  inset: { padding: 14, borderRadius: 12, backgroundColor: colors.background, gap: 8 }, camera: { height: 260, borderRadius: 12 },
  error: { color: '#9b2436', backgroundColor: '#fff0f2', padding: 14, borderRadius: 12 }, success: { color: '#146449', backgroundColor: '#e9f7ef', padding: 14, borderRadius: 12 },
});
