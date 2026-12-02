import {useEffect,useState} from 'react';
import {ActivityIndicator,Image,Pressable,Text,View} from 'react-native';
import type {DiscoveryCard,DiscoverySearch} from '../../../lib/lending/discovery-types';
import type {BundleEstimate} from '../../../lib/lending/bundle-estimate-types';
import {guestCatalog} from '../guest-catalog';
import {Button,Field,ui} from '../ui';
import {CardGradeSelect} from './CardGradeSelect';
import {ReferenceEstimate} from './ReferenceEstimate';
import {useAppBack} from '../use-app-back';
export function GuestAssessment({onLogin}:{onLogin:()=>void}){
 const [query,setQuery]=useState(''),[submitted,setSubmitted]=useState(''),[cards,setCards]=useState<DiscoveryCard[]>([]),[selected,setSelected]=useState<DiscoveryCard|null>(null),[grade,setGrade]=useState('PSA10');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[estimate,setEstimate]=useState<BundleEstimate|null>(null),[retry,setRetry]=useState(0),[searched,setSearched]=useState(false);
 const prepare=()=>{setBusy(true);setError('');setEstimate(null)};
 useAppBack(!!selected,20,()=>{prepare();setSelected(null);return true});
 useEffect(()=>{
  if(!submitted&&!selected)return;
  const controller=new AbortController();let live=true;
  const timer=setTimeout(()=>controller.abort(),45000);
  const work=selected?guestCatalog<{estimate:BundleEstimate}>({action:'quote_bundle',items:[{id:'00000000-0000-4000-8000-000000000001',name:selected.name.slice(0,100),cardNumber:selected.cardNumber,grade,quantity:1,condition:'',source:selected.kind==='external'?'snkrdunk':'catalog',productId:selected.productId,cardUid:selected.cardUid}]},controller.signal):guestCatalog<DiscoverySearch>({action:'discover',query:submitted,category:'all',page:1},controller.signal);
  void work.then(data=>{if(!live)return;if('estimate' in data)setEstimate(data.estimate);else{setCards(data.cards);setSearched(true);if(data.partial)setError(data.message??'一部の候補を取得できませんでした。')}}).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'検索できませんでした。')}).finally(()=>{clearTimeout(timer);if(live)setBusy(false)});
  return()=>{live=false;clearTimeout(timer);controller.abort()};
 },[submitted,selected,grade,retry]);
 return <View style={{gap:12}}>
  <Text style={ui.title}>カードの参考額を調べる</Text><Text style={ui.muted}>ログインせずに検索・参考額を確認できます。</Text>
  {selected?<><Button title="検索結果に戻る" secondary onPress={()=>{prepare();setSelected(null)}}/><View style={ui.card}>{selected.imageUrl&&<Image source={{uri:selected.imageUrl}} alt={selected.name} resizeMode="contain" style={{height:220,width:'100%'}}/>}<Text style={ui.title}>{selected.name}</Text><Text style={ui.muted}>{selected.cardNumber}</Text><CardGradeSelect value={grade} onChange={value=>{prepare();setGrade(value);setRetry(n=>n+1)}} active/></View><ReferenceEstimate estimate={estimate} loading={busy} error={error} onRefresh={()=>{prepare();setRetry(value=>value+1)}}/><Button title="ログイン・会員登録して申し込む" onPress={onLogin}/></>:<>
   <Field label="カード名・型番" placeholder="ピカチュウ、150/XY-P など" value={query} onChangeText={setQuery} maxLength={100} returnKeyType="search" onSubmitEditing={()=>{if(query.trim()){prepare();setSubmitted(query.trim());setRetry(value=>value+1)}}}/>
   <Button title="検索する" disabled={busy||!query.trim()} onPress={()=>{prepare();setSubmitted(query.trim());setRetry(value=>value+1)}}/>
   {busy&&<ActivityIndicator/>}{!!error&&<Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
   {cards.map(card=><Pressable key={card.id} accessibilityRole="button" accessibilityLabel={`${card.name}の参考額を見る`} onPress={()=>{prepare();setGrade('PSA10');setSelected(card)}} style={[ui.card,{flexDirection:'row',alignItems:'center',gap:12}]}>{card.imageUrl&&<Image source={{uri:card.imageUrl}} alt={card.name} resizeMode="contain" style={{width:48,height:68}}/>}<View style={{flex:1}}><Text style={ui.body} numberOfLines={2}>{card.name}</Text><Text style={ui.muted}>{card.cardNumber}</Text></View></Pressable>)}
   {searched&&!busy&&!cards.length&&!error&&<Text style={ui.muted}>該当するカードがありません。</Text>}
   <Button title="ログイン・会員登録" secondary onPress={onLogin}/>
  </>}
 </View>;
}
