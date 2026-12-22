import {useEffect,useState} from 'react';
import {ActivityIndicator,Image,Pressable,Text,View} from 'react-native';
import type {DiscoveryCard,DiscoverySearch} from '../../../lib/lending/discovery-types';
import type {BundleEstimate} from '../../../lib/lending/bundle-estimate-types';
import {guestCatalog} from '../guest-catalog';
import {Button,Field,ui} from '../ui';
import {RoyalIcon} from '../RoyalIcon';
import {LENDING_GRADE,LENDING_GRADE_ONLY} from '../../../lib/lending/grade-policy';
import {ReferenceEstimate} from './ReferenceEstimate';
import {useAppBack} from '../use-app-back';
export function GuestAssessment({onLogin}:{onLogin:(card?:DiscoveryCard)=>void}){
 const [query,setQuery]=useState(''),[submitted,setSubmitted]=useState<{query:string;page:number}|null>(null),[hasMore,setHasMore]=useState(false),[cards,setCards]=useState<DiscoveryCard[]>([]),[selected,setSelected]=useState<DiscoveryCard|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[estimate,setEstimate]=useState<BundleEstimate|null>(null),[retry,setRetry]=useState(0),[searched,setSearched]=useState(false);
 const back=()=>{setBusy(false);setError('');setEstimate(null);setSelected(null)};
 const find=(page=1)=>{if(busy||!query.trim())return;prepare();setCards([]);setHasMore(false);setSubmitted({query:query.trim(),page})};
 const prepare=()=>{setBusy(true);setError('');setEstimate(null)};
 useAppBack(!!selected,20,()=>{back();return true});
 useEffect(()=>{
  if(!submitted||(!selected&&cards.length))return;
  const controller=new AbortController();let live=true;
  const timer=setTimeout(()=>controller.abort(),45000);
  const work=selected?guestCatalog<{estimate:BundleEstimate}>({action:'quote_bundle',items:[{id:'00000000-0000-4000-8000-000000000001',name:selected.name.slice(0,100),cardNumber:selected.cardNumber,grade:LENDING_GRADE,quantity:1,condition:'',source:selected.kind==='external'?'snkrdunk':'catalog',productId:selected.productId,cardUid:selected.cardUid}]},controller.signal):guestCatalog<DiscoverySearch>({action:'discover',query:submitted.query,category:'all',page:submitted.page},controller.signal);
  void work.then(data=>{if(!live)return;if('estimate' in data)setEstimate(data.estimate);else{setCards(data.cards);setHasMore(data.hasMore&&submitted.page<5);setSearched(true);if(data.partial)setError(data.message??'一部の候補を取得できませんでした。')}}).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'検索できませんでした。')}).finally(()=>{clearTimeout(timer);if(live)setBusy(false)});
  return()=>{live=false;clearTimeout(timer);controller.abort()};
 },[submitted,selected,retry,cards.length]);
 return <View style={{gap:12}}>
  {!selected&&<Text style={ui.title}>カードの参考額を調べる</Text>}
  {selected?<><Button title="検索結果に戻る" secondary onPress={back}/><View style={ui.card}>{selected.imageUrl&&<Image source={{uri:selected.imageUrl}} alt={selected.name} resizeMode="contain" style={{height:220,width:'100%'}}/>}<Text style={ui.title}>{selected.name}</Text><Text style={ui.muted}>{selected.cardNumber}</Text><Text style={ui.label}>{LENDING_GRADE_ONLY}</Text></View><ReferenceEstimate estimate={estimate} loading={busy} error={error} onRefresh={()=>{prepare();setRetry(value=>value+1)}}/><Button title="ログイン・会員登録して申し込む" onPress={()=>onLogin(selected)}/></>:<>
   <Field label="カード名・型番" placeholder="ピカチュウ、150/XY-P など" value={query} onChangeText={text=>{setQuery(text);setSubmitted(null);setSearched(false);setCards([]);setHasMore(false);setBusy(false);setError('')}} maxLength={100} returnKeyType="search" onSubmitEditing={()=>find()}/>
   <Button title="検索する" disabled={busy||!query.trim()} onPress={()=>find()}/>
   {busy&&<ActivityIndicator/>}{!!error&&<Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
   {cards.length>0&&<View style={{gap:10}}>
    {cards.map(card=><Pressable key={card.id} accessibilityRole="button" accessibilityLabel={`${card.name}の参考額を見る`}
     onPress={()=>{prepare();setSelected(card)}}
     style={({pressed})=>[ui.card,{padding:12,flexDirection:'row',alignItems:'center',gap:12,opacity:pressed?.7:1}]}>
     {card.imageUrl?<Image source={{uri:card.imageUrl}} alt={card.name} resizeMode="contain" style={{width:72,height:100}}/>:<View style={{width:72,height:100}}/>}
     <View style={{flex:1,gap:6}}>
      <Text style={[ui.title,{fontSize:15}]} numberOfLines={2}>{card.name}</Text>
      <Text style={ui.muted}>{card.cardNumber}</Text>
     </View>
     <RoyalIcon name="right" size={14}/>
    </Pressable>)}
   </View>}
   {submitted&&!busy&&(submitted.page>1||hasMore)&&<View style={ui.row}>
    <Button title="前のページ" secondary disabled={submitted.page<=1} onPress={()=>find(submitted.page-1)}/>
    <Button title="次のページ" secondary disabled={!hasMore} onPress={()=>find(submitted.page+1)}/>
   </View>}
   {searched&&!busy&&!cards.length&&!error&&<Text style={ui.muted}>該当するカードがありません。</Text>}
  </>}
 </View>;
}
