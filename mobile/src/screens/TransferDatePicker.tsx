import {useState} from 'react';
import {Modal,Pressable,ScrollView,Text,View} from 'react-native';
import {RoyalIcon} from '../RoyalIcon';
import {colors} from '../theme';
import {ui} from '../ui';
import {useAppBack} from '../use-app-back';

export function japanDay(time:number){
 return new Date(time+9*3600000).toISOString().slice(0,10);
}

type Props={value:string;min:string;max:string;disabled:boolean;onChange:(day:string)=>void};

export function TransferDatePicker({value,min,max,disabled,onChange}:Props){
 // Calendar dates are bank days in Japan. Navigate months independently of the device time zone.
 const [month,setMonth]=useState<string|null>(null);
 const close=()=>setMonth(null);
 useAppBack(!!month,50,()=>{close();return true});
 const [year,m]=(month||value).split('-').map(Number);
 const first=new Date(Date.UTC(year,m-1,1)).getUTCDay();
 const count=new Date(Date.UTC(year,m,0)).getUTCDate();
 const monthKey=(offset:number)=>new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7);
 const arrow=(step:number)=>{
  const target=monthKey(step);
  const blocked=target<min.slice(0,7)||target>max.slice(0,7);
  return <Pressable accessibilityRole="button" accessibilityLabel={step<0?'前の月':'次の月'} disabled={blocked} onPress={()=>setMonth(target)}
   style={{height:44,width:44,alignItems:'center',justifyContent:'center',opacity:blocked?.25:1}}>
   <RoyalIcon name={step<0?'back':'right'}/>
  </Pressable>;
 };
 return <View style={{gap:6}}>
  <Text style={ui.label}>振込日</Text>
  <Pressable accessibilityRole="button" accessibilityLabel={'振込日を選択 '+value} disabled={disabled} onPress={()=>setMonth((value>max?max:value).slice(0,7))}
   style={[ui.input,ui.row,{justifyContent:'space-between'}]}>
   <Text style={[ui.body,{fontSize:16}]}>{value.replaceAll('-',' / ')}</Text><RoyalIcon name="down"/>
  </Pressable>
  <Modal visible={!!month} transparent animationType="fade" onRequestClose={close}>
   <View style={{flex:1,justifyContent:'center',alignItems:'center',padding:12,backgroundColor:'#12283977'}}>
    <Pressable accessibilityLabel="カレンダーを閉じる" onPress={close} style={{position:'absolute',top:0,right:0,bottom:0,left:0}}/>
    <View style={[ui.card,{width:'100%',maxWidth:384,maxHeight:'92%',padding:10}]}>
     <ScrollView keyboardShouldPersistTaps="handled">
      <View style={[ui.row,{justifyContent:'space-between'}]}>
       {arrow(-1)}<Text accessibilityRole="header" style={[ui.title,{fontSize:17}]}>{year}年{m}月</Text>{arrow(1)}
      </View>
      <View style={{flexDirection:'row'}}>{Array.from('日月火水木金土',d=><Text key={d} style={[ui.muted,{flex:1,textAlign:'center'}]}>{d}</Text>)}</View>
      {Array.from({length:Math.ceil((first+count)/7)},(_,week)=><View key={week} style={{flexDirection:'row'}}>
       {Array.from({length:7},(_,column)=>{
        const n=week*7+column-first+1;
        if(n<1||n>count)return <View key={column} style={{flex:1}}/>;
        const day=monthKey(0)+'-'+String(n).padStart(2,'0');
        const blocked=day<min||day>max||disabled,selected=day===value;
        return <Pressable key={column} accessibilityRole="button" accessibilityLabel={day} accessibilityState={{disabled:blocked,selected}}
         disabled={blocked} onPress={()=>{close();if(!selected)onChange(day)}}
         style={({pressed})=>({flex:1,minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:12,backgroundColor:selected?colors.gold:pressed?colors.active:colors.surface})}>
         <Text style={[ui.body,{fontWeight:selected?'700':'500',color:selected?colors.surface:blocked?colors.inputBorder:colors.text}]}>{n}</Text>
        </Pressable>;
       })}
      </View>)}
      <Pressable accessibilityRole="button" accessibilityLabel="日付を変更せず閉じる" onPress={close} style={{minHeight:44,justifyContent:'center',alignItems:'center'}}><Text style={ui.buttonText}>キャンセル</Text></Pressable>
     </ScrollView>
    </View>
   </View>
  </Modal>
 </View>;
}
