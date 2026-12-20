import React from 'react';
import {StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';

// Flutter MaterialIcons glyphs: brightness_6_rounded, volume_up_rounded and play_disabled_outlined.
// License and font provenance: third_party/MaterialIcons_LICENSE.txt.
const paths={
 brightness:'M 20.016 15.328 L 22.594 12.703 C 22.969 12.328 22.969 11.672 22.594 11.297 L 20.016 8.672 L 20.016 5.016 C 20.016 4.453 19.547 3.984 18.984 3.984 L 15.328 3.984 L 12.703 1.406 C 12.328 1.031 11.672 1.031 11.297 1.406 L 8.672 3.984 L 5.016 3.984 C 4.453 3.984 3.984 4.453 3.984 5.016 L 3.984 8.672 L 1.406 11.297 C 1.031 11.672 1.031 12.328 1.406 12.703 L 3.984 15.281 L 3.984 18.984 C 3.984 19.547 4.453 20.016 5.016 20.016 L 8.672 20.016 L 11.297 22.594 C 11.672 22.969 12.328 22.969 12.703 22.594 L 15.281 20.016 L 18.984 20.016 C 19.547 20.016 20.016 19.547 20.016 18.984 Z M 12.000 16.922 L 12.000 7.078 C 12.000 6.469 12.562 6.000 13.172 6.094 C 15.891 6.656 18.000 9.094 18.000 12.000 C 18.000 14.906 15.891 17.344 13.172 17.906 C 12.562 18.000 12.000 17.531 12.000 16.922 Z',
 volume:'M 3.000 9.984 L 3.000 14.016 C 3.000 14.531 3.469 15.000 3.984 15.000 L 6.984 15.000 L 10.312 18.281 C 10.922 18.938 12.000 18.469 12.000 17.578 L 12.000 6.422 C 12.000 5.531 10.922 5.062 10.312 5.719 L 6.984 9.000 L 3.984 9.000 C 3.469 9.000 3.000 9.469 3.000 9.984 Z M 16.500 12.000 C 16.500 10.219 15.469 8.719 14.016 7.969 L 14.016 16.031 C 15.469 15.281 16.500 13.781 16.500 12.000 Z M 14.016 4.453 L 14.016 4.641 C 14.016 5.016 14.250 5.344 14.578 5.484 C 17.203 6.516 18.984 9.047 18.984 12.000 C 18.984 14.953 17.203 17.484 14.578 18.516 C 14.250 18.656 14.016 18.984 14.016 19.359 L 14.016 19.547 C 14.016 20.203 14.625 20.625 15.188 20.391 C 18.609 19.125 21.000 15.844 21.000 12.000 C 21.000 8.156 18.609 4.875 15.188 3.609 C 14.625 3.375 14.016 3.797 14.016 4.453 Z',
 failure:'M 16.453 13.641 L 18.984 12.000 L 8.016 5.016 L 8.016 5.156 Z M 2.812 2.812 L 1.406 4.219 L 8.016 10.828 L 8.016 18.984 L 12.984 15.797 L 19.781 22.594 L 21.188 21.188 Z M 9.984 15.375 L 9.984 12.844 L 11.531 14.391 Z',
};

export function PlayerFailureIcon(){return <Svg width={52} height={52} viewBox="0 0 24 24"><Path d={paths.failure} fill="#ACA9A4"/></Svg>;}

/** 播放器的音量和亮度手势提示，显示与原应用一致的图标、轨道及百分比。 */
export function PlayerLevelIndicator({type,value,x,y}:{type:'brightness'|'volume';value:number;x:number;y:number}){
 const fraction=Math.max(0,Math.min(1,value)),label=type==='volume'?'音量':'亮度';
 return <View pointerEvents="none" accessibilityLabel={`${label} ${Math.round(fraction*100)}%`} style={[styles.indicator,{left:Math.max(0,x-40),top:Math.max(0,y-40)}]}>
  <Svg width={32} height={32} viewBox="0 0 24 24"><Path d={paths[type]} fill="#fff"/></Svg>
  <View style={styles.track}><View style={[styles.fill,{width:`${fraction*100}%`}]}/></View>
  <Text style={styles.value}>{Math.round(fraction*100)}%</Text>
 </View>;
}

const styles=StyleSheet.create({
 indicator:{position:'absolute',width:80,height:80,borderRadius:12,backgroundColor:'rgba(0,0,0,.87)',alignItems:'center',justifyContent:'center'},
 track:{width:60,height:4,borderRadius:2,backgroundColor:'rgba(255,255,255,.24)',overflow:'hidden',marginTop:8},
 fill:{height:4,backgroundColor:'#FFA13A'},
 value:{marginTop:6,color:'#fff',fontSize:10,fontWeight:'600'},
});
