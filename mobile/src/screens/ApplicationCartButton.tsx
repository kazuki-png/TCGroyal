import {Pressable,StyleSheet,Text,View} from 'react-native';
import {colors} from '../theme';

export function ApplicationCartButton({onPress,disabled=false,count=0}:{onPress:()=>void;disabled?:boolean;count?:number}){
 return <Pressable accessibilityRole="button" accessibilityLabel="申込リストを確認" accessibilityHint={`申込リスト${count}枚`}
   disabled={disabled} onPress={onPress} style={({pressed})=>[s.button,{opacity:disabled?.4:pressed?.65:1}]}>
  <View aria-hidden style={[s.card,s.back]}/>
  <View aria-hidden style={[s.card,s.front]}><View style={s.diamond}/></View>
  {count>0&&<View pointerEvents="none" style={s.badge}>
   <Text maxFontSizeMultiplier={1.2} style={s.count}>{count>99?'99+':count}</Text>
  </View>}
 </Pressable>;
}

const s=StyleSheet.create({
 button:{width:44,height:44},
 card:{position:'absolute',width:18,height:24,borderWidth:1.8,borderRadius:3,borderColor:colors.gold},
 back:{left:9,top:9,transform:[{rotate:'-16deg'}],backgroundColor:colors.active},
 front:{left:17,top:11,alignItems:'center',justifyContent:'center',backgroundColor:colors.background},
 diamond:{width:6,height:6,backgroundColor:colors.gold,transform:[{rotate:'45deg'}]},
 badge:{position:'absolute',right:-1,top:-2,minWidth:19,height:19,borderRadius:10,paddingHorizontal:4,
  borderWidth:1,borderColor:colors.background,alignItems:'center',justifyContent:'center',backgroundColor:colors.gold},
 count:{fontSize:11,fontWeight:'700',color:colors.surface},
});
