import React,{useEffect,useRef} from 'react';
import {Animated,Easing,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {formatPlayerSpeed,PlayerGlyph} from './PlayerControls';
import {MiniSpeedMenu,useMiniPlayerOverlay} from './MiniPlayerOverlay';

interface Props {
 title:string;speed:number;paused:boolean;speedOpen:boolean;visible?:boolean;
 onSpeedOpen:()=>void;onSpeed:(speed:number)=>void;onRestore?:()=>void;onClose:()=>void;onRewind:()=>void;onForward:()=>void;onToggle:()=>void;
}
/** 应用内浮窗的控制层：布局和图形与 Flutter 播放器共享同一套素材。 */
export function MiniPlayerControls(props:Props){
 const visible=props.visible!==false,opacity=useRef(new Animated.Value(visible?1:0)).current;
 const overlay=useMiniPlayerOverlay(),latest=useRef(props);latest.current=props;
 const setOverlay=overlay?.setOverlay,layout=overlay?.layout,viewport=overlay?.viewport;
 useEffect(()=>{const animation=Animated.timing(opacity,{toValue:visible?1:0,duration:160,easing:Easing.linear,useNativeDriver:true});animation.start();return()=>animation.stop();},[opacity,visible]);
 useEffect(()=>{if(!setOverlay||!layout||!viewport||!props.speedOpen||!visible)return;setOverlay(<MiniSpeedMenu layout={layout} viewport={viewport} speed={props.speed} onClose={()=>latest.current.onSpeedOpen()} onSelect={value=>latest.current.onSpeed(value)}/>);return()=>setOverlay(null);},[setOverlay,layout?.x,layout?.y,layout?.width,layout?.height,viewport?.width,viewport?.height,props.speed,props.speedOpen,visible]);
 return <Animated.View testID="mini-controls" pointerEvents={visible?'box-none':'none'} accessibilityElementsHidden={!visible} importantForAccessibility={visible?'auto':'no-hide-descendants'} style={[styles.root,{opacity}]}>
  <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%"><Defs><LinearGradient id="miniPlayerGradient" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#000" stopOpacity={.87}/><Stop offset="0.45" stopColor="#000" stopOpacity={0}/><Stop offset="1" stopColor="#000" stopOpacity={.87}/></LinearGradient></Defs><Rect width="100%" height="100%" fill="url(#miniPlayerGradient)"/></Svg>
  <View style={styles.top}><Text numberOfLines={1} style={styles.title}>{props.title}</Text><Pressable accessibilityRole="button" accessibilityLabel="悬浮播放速度" onPress={props.onSpeedOpen} style={styles.speed}><Text style={styles.speedText}>{formatPlayerSpeed(props.speed)}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="返回播放页面" onPress={props.onRestore} style={styles.compact}><PlayerGlyph icon="miniRestore" size={18} color="#fff"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="关闭悬浮播放" onPress={props.onClose} style={styles.compact}><PlayerGlyph icon="miniClose" size={19} color="#fff"/></Pressable></View>
  <View style={styles.transport}><Pressable accessibilityRole="button" accessibilityLabel="悬浮快退 10 秒" onPress={props.onRewind} style={styles.button}><PlayerGlyph icon="rewind" size={24} color="#fff"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel={props.paused?'悬浮播放':'悬浮暂停'} onPress={props.onToggle} style={styles.button}><PlayerGlyph icon={props.paused?'play':'pause'} size={34} color="#FFA13A"/></Pressable><Pressable accessibilityRole="button" accessibilityLabel="悬浮快进 10 秒" onPress={props.onForward} style={styles.button}><PlayerGlyph icon="forward" size={24} color="#fff"/></Pressable></View>

 </Animated.View>;
}
const styles=StyleSheet.create({root:{position:'absolute',top:0,right:0,bottom:0,left:0,justifyContent:'space-between'},top:{paddingTop:2,paddingLeft:4,paddingRight:2,flexDirection:'row',alignItems:'center'},title:{flex:1,minWidth:0,color:'#fff',fontSize:12,fontWeight:'700'},speed:{width:44,height:40,alignItems:'center',justifyContent:'center'},speedText:{color:'#fff',fontSize:12,fontWeight:'700'},compact:{width:40,height:40,alignItems:'center',justifyContent:'center'},transport:{alignSelf:'center',flexDirection:'row',alignItems:'center',paddingBottom:4},button:{width:48,height:48,alignItems:'center',justifyContent:'center'}});
