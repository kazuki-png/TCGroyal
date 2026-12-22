import {Platform,StyleSheet,Text,View} from 'react-native';
import {colors} from './theme';

export function LendingWordmark({compact=false}:{compact?:boolean}){
 return <View style={s.brand}>
  <View aria-hidden style={s.crown}>
   <View style={[s.point,s.left]}/>
   <View style={[s.point,s.middle]}/>
   <View style={[s.point,s.right]}/>
   <View style={s.jewel}/>
   <View style={s.base}/>
  </View>
  <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1}
    style={[s.name,compact&&s.compact]}>TCG ROYAL</Text>
 </View>;
}

const s=StyleSheet.create({
 brand:{flexDirection:'row',alignItems:'center',gap:7,flexShrink:1},
 name:{color:colors.text,fontFamily:Platform.select({ios:'Georgia',android:'serif',default:'Georgia, serif'}),
  fontWeight:'700',fontSize:19,letterSpacing:0.9,flexShrink:1},
 compact:{fontSize:16,letterSpacing:0.4},
 crown:{width:26,height:22},
 point:{position:'absolute',bottom:5,width:0,height:0,borderColor:'transparent',borderBottomColor:colors.text},
 left:{left:0,borderLeftWidth:2,borderRightWidth:11,borderBottomWidth:13},
 middle:{left:5,borderLeftWidth:8,borderRightWidth:8,borderBottomWidth:17},
 right:{right:0,borderLeftWidth:11,borderRightWidth:2,borderBottomWidth:13},
 jewel:{position:'absolute',top:10,left:11.5,width:3,height:3,backgroundColor:colors.background,transform:[{rotate:'45deg'}]},
 base:{position:'absolute',bottom:1,left:3,right:3,height:2,borderRadius:1,backgroundColor:colors.text},
});
