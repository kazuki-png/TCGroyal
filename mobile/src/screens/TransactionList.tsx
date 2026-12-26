import {useState,type ReactNode} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import type {LendingTransaction} from '../../../lib/lending/transactions';
import {RoyalIcon} from '../RoyalIcon';
import {colors} from '../theme';
import {Button,ui,yen} from '../ui';

function TransactionRow({item,image,onOpen}:{item:LendingTransaction;image?:string|null;onOpen:()=>void}){
 const closed=item.group==='completed';
 const amount=item.amountJpy!=null?item.amountLabel+' '+yen(item.amountJpy):'';
 const when=closed?item.updatedAt:item.dueAt;
 const deadline=when?(closed?'終了 ':'期限 ')+new Date(when).toLocaleDateString('ja-JP',{timeZone:'Asia/Tokyo'}):'';
 return <Pressable accessibilityRole="button" accessibilityLabel={[item.reference,item.statusLabel,item.title,item.quantity+'枚',amount,deadline,item.nextAction].filter(Boolean).join('、')}
  onPress={onOpen} style={({pressed})=>[s.row,pressed&&{backgroundColor:colors.active}]}>
  {image?<Image source={{uri:image}} alt="" resizeMode="contain" style={s.image}/>:<View style={s.image}><RoyalIcon name="document" color={colors.muted}/></View>}
  <View style={{flex:1,gap:3}}>
   <View style={s.line}>
    <Text style={[s.status,closed&&{color:colors.muted}]}>{item.statusLabel}</Text>
    <Text style={s.small}>{item.reference}</Text>
   </View>
   <View style={[ui.row,{gap:6}]}>
    <Text style={{flex:1,fontWeight:'600',fontSize:14,color:colors.text}} numberOfLines={1} ellipsizeMode="tail">{item.title}</Text>
    <Text style={s.small}>{item.quantity}枚</Text>
   </View>
   {!!(amount||deadline)&&<View style={s.line}>
    {!!amount&&<Text style={s.value}>{amount}</Text>}
    {!!deadline&&<Text style={s.small}>{deadline}</Text>}
   </View>}
  </View>
  <RoyalIcon name="right"/>
 </Pressable>;
}

export function TransactionList({items,selectedId,onSelect,renderDetail,onApply,imageFor}:{items:LendingTransaction[];selectedId:string|null;onSelect:(id:string|null)=>void;renderDetail:(item:LendingTransaction)=>ReactNode;onApply:()=>void;imageFor:(item:LendingTransaction)=>string|null|undefined}){
 const [includePast,setIncludePast]=useState(false);
 const selected=items.find(item=>item.id===selectedId);
 if(selectedId)return <View style={{gap:12}}>{selected?renderDetail(selected):<Text style={ui.body}>この取引を表示できません。一覧を更新して確認してください。</Text>}</View>;
 if(!items.length)return <View style={ui.card}><Text style={ui.title}>取引はまだありません</Text><Text style={ui.body}>査定依頼から返却まで、ここで状況を確認できます。</Text><Button title="カードを選んで申し込む" onPress={onApply}/></View>;
 // Actionable offers and upcoming deadlines are open transactions too.
 const shown=includePast?items:items.filter(item=>item.group!=='completed');
 return <View style={{gap:8}}>
  {items.some(item=>item.group==='completed')&&<Pressable accessibilityRole="button" accessibilityState={{expanded:includePast}}
   onPress={()=>setIncludePast(value=>!value)} style={({pressed})=>({alignSelf:'flex-end',minHeight:44,flexDirection:'row',gap:8,alignItems:'center',opacity:pressed?.65:1})}>
   <Text style={{fontSize:13,fontWeight:'600',color:colors.gold}}>{includePast?'進行中のみ表示':'過去の借り入れも表示'}</Text>
   <RoyalIcon name="down" style={includePast?{transform:[{rotate:'-90deg'}]}:undefined}/>
  </Pressable>}
  {!shown.length&&<Text style={ui.body}>進行中の取引はありません。</Text>}
  {shown.map(item=><TransactionRow key={item.id} item={item} image={imageFor(item)} onOpen={()=>onSelect(item.id)}/>)}
 </View>;
}

const s=StyleSheet.create({
 row:{flexDirection:'row',alignItems:'center',gap:9,padding:10,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:12},
 image:{width:42,height:60,justifyContent:'center',alignItems:'center'},
 line:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',flexWrap:'wrap',columnGap:6},
 status:{fontSize:12,lineHeight:18,fontWeight:'700',color:colors.gold},
 small:{fontSize:11,lineHeight:17,color:colors.muted},
 value:{fontSize:12,lineHeight:18,color:colors.text,fontVariant:['tabular-nums']},
});
