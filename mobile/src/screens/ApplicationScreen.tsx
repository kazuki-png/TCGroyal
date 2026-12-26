import {useCallback,useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {ActivityIndicator,Image,Keyboard,Modal,Pressable,ScrollView,Text,TextInput,View} from 'react-native';
import {randomUUID} from 'expo-crypto';
import type {DiscoveryCard,DiscoverySearch,ImageDiscoverySearch} from '../../../lib/lending/discovery-types';
import type {CollateralItem} from '../../../lib/lending/collateral-types';
import {rankImageCandidates} from '../../../lib/lending/image-candidates';
import {collateralQuantity} from '../../../lib/lending/collateral-types';
import {lendingApi} from '../api';
import {appendImageFile} from '../image-upload';
import {useAppBack} from '../use-app-back';
import {useReferenceEstimate} from '../use-reference-estimate';
import {colors} from '../theme';
import {RoyalIcon} from '../RoyalIcon';
import {Button,Field,ui} from '../ui';
import {ReferenceEstimate} from './ReferenceEstimate';
import type {ApplicationForm} from '../application-draft';
import {CollateralBasket} from './CollateralBasket';
import {CardCapture} from './CardCapture';
import {LENDING_GRADE,LENDING_GRADE_ONLY} from '../../../lib/lending/grade-policy';
import {selectCardImage} from '../select-card-image';

function CardPhoto({card}:{card:DiscoveryCard}){
 const [open,setOpen]=useState(false);
 useAppBack(open,50,()=>{setOpen(false);return true});
 if(!card.imageUrl)return <Text style={ui.muted}>画像なし</Text>;
 const source={uri:card.imageUrl};
 return <>
  <Pressable accessibilityRole="button" accessibilityLabel={card.name+'を拡大表示'} onPress={()=>setOpen(true)}>
   <Image source={source} alt={card.name} style={{width:86,height:120}} resizeMode="contain"/>
  </Pressable>
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}>
   <Pressable accessibilityRole="button" accessibilityLabel="拡大画像を閉じる" onPress={()=>setOpen(false)} style={{flex:1,backgroundColor:'#07131fee',padding:24,alignItems:'center',justifyContent:'center',gap:18}}>
    <Image source={source} alt={card.name} style={{width:'100%',height:'62%'}} resizeMode="contain"/>
    <Text style={[ui.body,{textAlign:'center',color:'#fff'}]}>{card.name}</Text>
    <RoyalIcon name="close" color="#fff" size={20}/>
   </Pressable>
  </Modal>
 </>;
}

type Route='camera'|'manual'|'results'|'added';
const noop=()=>{};
export function ApplicationScreen({guestCard,consumeGuestCard,active,items,onChange,onApplied,ready,error:draftError,onNavigate=noop,onCameraModeChange=noop,onCloseCamera=noop,basketRequest=0,form,onFormChange,onBusyChange}:{guestCard?:DiscoveryCard|null;consumeGuestCard?:()=>void;active:boolean;items:CollateralItem[];onChange:(items:CollateralItem[])=>void;onApplied:()=>Promise<void>;ready:boolean;error:string;onNavigate?:()=>void;onCameraModeChange?:(fullscreen:boolean)=>void;onCloseCamera?:()=>void;basketRequest?:number;form?:ApplicationForm;onFormChange?:(patch:Partial<ApplicationForm>)=>void;onBusyChange?:(busy:boolean)=>void}){
 const [route,setRoute]=useState<Route>(guestCard?'manual':'camera'),[selected,setSelected]=useState<{card:DiscoveryCard;id:string}|null>(()=>guestCard?{card:guestCard,id:randomUUID()}:null);
 const [query,setQuery]=useState(guestCard?.name.slice(0,100)??''),[results,setResults]=useState<DiscoverySearch|null>(null);
 const [manualExpanded,setManualExpanded]=useState(false);
 const [quantity,setQuantity]=useState('1'),[condition,setCondition]=useState('');
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[manual,setManual]=useState('');
 const [pendingImage,setPendingImage]=useState<string|null>(null);
 const imageConsent=useRef(false);
 // The authenticated screen mounts once per account. Consume the guest selection only once.
 useEffect(()=>{if(guestCard)consumeGuestCard?.()},[guestCard,consumeGuestCard]);
 useAppBack(active&&!!pendingImage,50,()=>{setPendingImage(null);return true});
 const [photo,setPhoto]=useState<string|null>(null);
 const [origin,setOrigin]=useState<'manual'|'results'>(guestCard?'manual':'results');
 const [picking,setPicking]=useState(false),pickerLock=useRef(false),visible=useRef(active);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const generation=useRef(0),mounted=useRef(true),controller=useRef<AbortController|null>(null),imageRequest=useRef<{uri:string;key:string}|null>(null);
 const cancel=useCallback(()=>{generation.current++;controller.current?.abort();setBusy(false)},[]);
 const cameraRoute=useCallback(()=>{cancel();setSelected(null);setRoute('camera');setError('');setNotice('');setPhoto(null);setResults(null)},[cancel]);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;controller.current?.abort()}},[]);
 useEffect(()=>{visible.current=active;if(!active)controller.current?.abort()},[active]);
 useEffect(()=>{if(active){scroll.current?.scrollTo({y:0,animated:false});onNavigate()}},[route,selected,active,onNavigate]);
 useEffect(()=>{onCameraModeChange(active&&ready&&route==='camera'&&!selected);return()=>onCameraModeChange(false)},[active,ready,route,selected,onCameraModeChange]);
 useAppBack(active&&(!!selected||route!=='camera'),25,()=>{cancel();if(selected)setSelected(null);else cameraRoute();return true});

 const lastBasketRequest=useRef(basketRequest);
 useEffect(()=>{if(basketRequest!==lastBasketRequest.current){lastBasketRequest.current=basketRequest;cancel();setSelected(null);setPendingImage(null);setRoute('added');setNotice('')}},[basketRequest,cancel]);

 const line=useMemo<CollateralItem|null>(()=>selected&&/^\d+$/.test(quantity)&&Number(quantity)>0?{id:selected.id,name:selected.card.name.slice(0,100),cardNumber:selected.card.cardNumber,quantity:Number(quantity),grade:LENDING_GRADE,condition,source:selected.card.kind==='external'?'snkrdunk':'catalog',productId:selected.card.productId,cardUid:selected.card.cardUid,imageUrl:selected.card.imageUrl}:null,[selected,quantity,condition]);
 const reference=useReferenceEstimate(line?[line]:[],active&&!!selected);

 const searchDelay=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const search=useCallback(async(text:string,page=1)=>{
  cancel();const attempt=++generation.current,abort=new AbortController();controller.current=abort;
  setBusy(true);setError('');setResults(null);const timer=setTimeout(()=>abort.abort(),35000);
  try{const value=await lendingApi<DiscoverySearch>('/catalog',{body:{action:'discover',query:text,category:'all',page},signal:abort.signal});if(mounted.current&&attempt===generation.current){setResults(value);setNotice(value.message??'')}}
  catch(cause){if(mounted.current&&attempt===generation.current)setError(cause instanceof Error?cause.message:'検索できませんでした。')}
  finally{clearTimeout(timer);if(mounted.current&&attempt===generation.current)setBusy(false)}
 },[cancel]);
 useEffect(()=>{
  if(!active||route!=='manual'||selected||picking)return;
  if(!query.trim())return;
  searchDelay.current=setTimeout(()=>void search(query.trim()),750);
  return()=>{clearTimeout(searchDelay.current);cancel()};
 },[query,active,route,selected,picking,search,cancel]);
 function editQuery(value:string){cancel();setManualExpanded(false);setQuery(value);setResults(null);setError('');setNotice('')}
 function submitQuery(){
  Keyboard.dismiss();
  if(!query.trim()||busy||picking)return;
  clearTimeout(searchDelay.current);
  void search(query.trim());
 }

 function manualRoute(){cancel();setSelected(null);setRoute('manual');setResults(null);setError('');setNotice('');setPhoto(null)}
 async function uploadImage(){
  if(pickerLock.current)return;pickerLock.current=true;setPicking(true);cancel();setError('');
  try{const uri=await selectCardImage();if(uri&&mounted.current&&visible.current)void imageSearch(uri)}
  catch{if(mounted.current)setError('画像を開けませんでした。もう一度選択してください。')}
  finally{pickerLock.current=false;if(mounted.current)setPicking(false)}
 }
 function choose(card:DiscoveryCard){Keyboard.dismiss();cancel();setOrigin(route==='manual'?'manual':'results');setSelected({card,id:randomUUID()});setQuantity('1');setCondition('');setError('');setNotice('')}
 async function imageSearch(uri:string,retry=false){
  if(!imageConsent.current){setPendingImage(uri);return}
  cancel();Keyboard.dismiss();const attempt=++generation.current,abort=new AbortController();controller.current=abort;
  if(!retry||imageRequest.current?.uri!==uri)imageRequest.current={uri,key:randomUUID()};
  setPhoto(uri);setRoute('results');setSelected(null);setResults(null);setBusy(true);setError('');setNotice('');
  const timer=setTimeout(()=>abort.abort(),85000);
  try{
   const form=new FormData();await appendImageFile(form,uri);form.append('key',imageRequest.current!.key);form.append('consent',String(imageConsent.current));form.append('format','discovery');form.append('fast','true');
   const value=await lendingApi<ImageDiscoverySearch>('/card-image',{body:form,signal:abort.signal});
   if(!mounted.current||attempt!==generation.current)return;
   setResults(value);setQuery(value.searchQuery??value.hints?.cardNumber??value.hints?.name??'');setNotice(value.message??'');
   // The confirmed number stays at the top. Only fetch additional text matches.
   if(value.supplement && value.hints.name){
    setBusy(false);
    try{
     const extra=await lendingApi<DiscoverySearch>('/catalog',{body:{action:'discover',query:value.hints.name,category:value.hints.category??'all',page:1},signal:abort.signal});
     if(mounted.current&&attempt===generation.current&&!abort.signal.aborted){
      const related=rankImageCandidates(extra.cards.filter(card=>!value.cards.some(hit=>hit.id===card.id)),value.hints,true);
      setResults({...value,cards:[...value.cards,...related].slice(0,3)});
     }
    }catch{/* Keep the exact match available when supplementary search is unavailable. */}
   }
  }catch(cause){if(mounted.current&&attempt===generation.current)setError(cause instanceof Error?cause.message:'画像を読み取れませんでした。')}
  finally{clearTimeout(timer);if(mounted.current&&attempt===generation.current)setBusy(false)}
 }
 function addItem(item:CollateralItem){
  const same=items.find(row=>row.source===item.source&&row.productId===item.productId&&row.cardUid===item.cardUid&&row.name===item.name&&row.grade===item.grade&&row.condition===item.condition);
  if((!same&&items.length>=20)||collateralQuantity(items)+item.quantity>100){setError('20種類・合計100枚まで追加できます。枚数を確認してください。');return}
  onChange(same?items.map(row=>row.id===same.id?{...row,quantity:row.quantity+item.quantity,certificationNumbers:row.certificationNumbers?[...row.certificationNumbers,...Array<string>(item.quantity).fill('')]:undefined,imageUrl:item.imageUrl??row.imageUrl}:row):[...items,item]);
  cancel();setSelected(null);setRoute('added');setNotice(item.name+'を申請に追加しました。');setError('');
 }
 if(!ready)return <ActivityIndicator accessibilityLabel="申込下書きを復元中" color={colors.gold}/>;
 if(pendingImage)return <ScrollView contentContainerStyle={{padding:20,gap:16}}>
  <Image source={{uri:pendingImage}} resizeMode="contain" style={{height:250,width:'100%'}} alt="送信する写真"/>
  <Text style={ui.title}>画像検索を利用しますか？</Text>
  <Text style={ui.body}>カードの特定のため、今回と以降の検索画像をOpenAIへ送ります。本人確認書類や個人情報が写っていないことをご確認ください。</Text>
  <Button title="同意して画像を検索" onPress={()=>{imageConsent.current=true;setPendingImage(null);void imageSearch(pendingImage)}}/>
  <Button title="写真を選び直す" secondary onPress={()=>setPendingImage(null)}/>
  <Button title="送信せず手動で検索" secondary onPress={()=>{setPendingImage(null);manualRoute()}}/>
 </ScrollView>;
 if(route==='camera'&&!selected)return active?<CardCapture onCapture={uri=>void imageSearch(uri)} onManual={manualRoute} onClose={onCloseCamera} error={draftError}/>:null;
 if(route==='added'&&!selected)return <CollateralBasket key={basketRequest} notice={notice} error={draftError} active={active} items={items} form={form} onFormChange={onFormChange} onBusyChange={onBusyChange} onChange={onChange} onApplied={onApplied} onBack={cameraRoute} onReset={()=>{onChange([]);cameraRoute()}}/>;
 const showCandidates=!selected&&(route==='results'||route==='manual');
 const compactManual=route==='manual'&&!!query.trim()&&results?.cards.length!==0&&!manualExpanded;
 return <View style={{flex:1}}><ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:20,paddingTop:24,gap:18,paddingBottom:32}}>
  {!!draftError&&<Text accessibilityRole="alert" style={ui.error}>{draftError}</Text>}
  {!!error&&<Text accessibilityRole="alert" style={ui.error}>{error}</Text>}
  {selected?<>
   <Button title="候補一覧に戻る" secondary onPress={()=>{setSelected(null);setRoute(origin);setError('')}}/>
   <View style={[ui.card,{padding:14,borderRadius:14,gap:12}]}>
    <View style={ui.row}>
     <CardPhoto card={selected.card}/>
     <View style={{flex:1,gap:6}}>
      <Text style={[ui.title,{fontSize:16,lineHeight:23}]}>{selected.card.name}</Text>
      <Text style={ui.muted}>型番 {selected.card.cardNumber||'未登録'}</Text>
     </View>
    </View>
    {line&&line.quantity<=100?<ReferenceEstimate compact {...reference} onRefresh={reference.refresh}/>:<Text style={ui.error}>枚数は1〜100枚で入力してください。</Text>}
   </View>
   <Text style={ui.label}>{LENDING_GRADE_ONLY}</Text>
   <Field label="枚数" value={quantity} onChangeText={setQuantity} keyboardType="number-pad" maxLength={3}/>
   <Field label="傷・白かけ・ケース破損など（任意）" value={condition} onChangeText={setCondition} maxLength={300} multiline/>
   <Button title="申込に追加" disabled={!line||line.quantity>100} onPress={()=>{if(line)addItem(line)}}/>
  </>:<>
   {route==='manual'?<>
    <View style={{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:colors.inputBorder,borderRadius:12,backgroundColor:colors.surface}}>
     <TextInput accessibilityLabel="カード名・型番で検索" placeholder="カード名・型番で検索" placeholderTextColor={colors.muted}
      style={{flex:1,minWidth:0,outlineColor:colors.gold,borderRadius:10,paddingHorizontal:14,minHeight:48,color:colors.text,fontSize:16}}
      value={query} onChangeText={editQuery} maxLength={100} returnKeyType="search" onSubmitEditing={submitQuery}/>
     <Pressable accessibilityRole="button" accessibilityLabel="検索する" disabled={!query.trim()||busy||picking} onPress={submitQuery}
      style={({pressed})=>({width:48,height:48,alignItems:'center',justifyContent:'center',opacity:pressed?.6:1})}>
      <RoyalIcon name="search" size={21} color={query.trim()?colors.gold:colors.muted}/>
     </Pressable>
    </View>
    {!query.trim()&&<View style={ui.row}>
     <View style={{flex:1}}><Button title="撮影して探す" secondary disabled={picking} onPress={cameraRoute}/></View>
     <View style={{flex:1}}><Button title={picking?"画像を選択中…":"画像をアップロード"} secondary disabled={picking} onPress={()=>void uploadImage()}/></View>
    </View>}
   </>:<>{photo&&<Image alt="検索したカード画像" source={{uri:photo}} accessibilityLabel="検索したカード画像" style={{height:170,width:'100%'}} resizeMode="contain"/>}<Button title="手動で検索" secondary onPress={manualRoute}/>{!!error&&photo&&<Button title="同じ写真の結果を再確認" secondary disabled={busy} onPress={()=>void imageSearch(photo,true)}/>}</>}
   {busy&&<><ActivityIndicator accessibilityLabel="カード候補を検索中" color={colors.gold}/><Text accessibilityLiveRegion="polite" style={ui.muted}>カード候補を検索しています…</Text></>}
   {showCandidates&&results&&<>{results.partial&&<Text style={ui.error}>{results.message||'一部の候補を取得できませんでした。'}</Text>}{!results.cards.length&&<Text style={ui.body}>候補がありません。検索語を変えるか、下から個別査定のカードを追加してください。</Text>}<View style={{gap:10}}>{results.cards.map(card=><Pressable key={card.id} accessibilityRole="button" accessibilityLabel={card.name+' '+card.cardNumber+' を確認'} style={({pressed})=>[ui.card,{width:'100%',padding:12,flexDirection:'row',alignItems:'center',gap:12,opacity:pressed?.7:1}]} onPress={()=>choose(card)}>{card.imageUrl?<Image alt={card.name} source={{uri:card.imageUrl}} accessibilityLabel={card.name} style={{height:100,width:72}} resizeMode="contain"/>:<View style={{height:100,width:72}}/>}<View style={{flex:1,gap:6}}><Text style={[ui.title,{fontSize:15}]}>{card.name}</Text><Text style={[ui.body,{fontSize:12}]}>{card.cardNumber||'型番未登録'}</Text></View><RoyalIcon name="right" size={14} color={colors.gold}/></Pressable>)}</View>{route==='manual'&&(results.page>1||results.hasMore)&&<View style={ui.row}><Button title="前のページ" secondary disabled={busy||results.page<=1} onPress={()=>void search(query.trim(),results.page-1)}/><Button title="次のページ" secondary disabled={busy||!results.hasMore} onPress={()=>void search(query.trim(),results.page+1)}/></View>}</>}
   {compactManual?!!results&&<Pressable accessibilityRole="button" accessibilityLabel="見つからないカードを個別査定へ" onPress={()=>setManualExpanded(true)}
     style={{alignSelf:'center',justifyContent:'center',minHeight:44}}>
     <Text style={{fontSize:13,color:colors.gold,textDecorationLine:'underline'}}>見つからないカードを個別査定へ</Text>
    </Pressable>:
   <View style={ui.card}><Text style={ui.title}>見つからないPSA10カードは個別査定へ</Text><Field label="個別査定を依頼するカード名" value={manual} onChangeText={setManual} maxLength={100}/><Button title="個別査定のカードを申込に追加" secondary disabled={busy||!manual.trim()} onPress={()=>{addItem({id:randomUUID(),name:manual.trim(),cardNumber:'',quantity:1,grade:LENDING_GRADE,condition:'',source:'manual',cardUid:null,productId:null});setManual('')}}/></View>}
  </>}
 </ScrollView>

 </View>;
}
