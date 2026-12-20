import React,{createContext,useContext,useEffect} from 'react';
import {BackHandler,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import type {MiniLayout} from './miniPlayerGeometry';
import {formatPlayerSpeed} from './PlayerControls';

type Viewport={width:number;height:number};
type OverlayContext={layout:MiniLayout;viewport:Viewport;setOverlay:(node:React.ReactNode)=>void};
export const MiniPlayerOverlayContext=createContext<OverlayContext|null>(null);
export const useMiniPlayerOverlay=()=>useContext(MiniPlayerOverlayContext);
const speeds=[.5,.75,1,1.25,1.5,2];
/** Flutter PopupMenuButton 默认选中项与触发按钮对齐，菜单受视口约束。 */
export function miniSpeedMenuLayout(layout:MiniLayout,viewport:Viewport,speed:number){
 const margin=8,width=Math.max(0,Math.min(112,viewport.width-2*margin));
 const height=Math.max(0,Math.min(304,viewport.height-2*margin));
 const anchorX=layout.x+layout.width-126,anchorY=layout.y+2;
 const selected=Math.max(0,speeds.indexOf(speed));
 const left=anchorX+22>viewport.width/2?anchorX+44-width:anchorX;
 const top=anchorY+20-(8+24+48*selected);
 return {left:Math.max(margin,Math.min(left,viewport.width-margin-width)),top:Math.max(margin,Math.min(top,viewport.height-margin-height)),width,height};
}
export function MiniSpeedMenu({layout,viewport,speed,onClose,onSelect}:{layout:MiniLayout;viewport:Viewport;speed:number;onClose:()=>void;onSelect:(speed:number)=>void}){
 useEffect(()=>{const subscription=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>subscription.remove();},[onClose]);
 const position=miniSpeedMenuLayout(layout,viewport,speed);
 return <View testID="mini-speed-overlay" style={StyleSheet.absoluteFill} accessibilityViewIsModal><Pressable accessibilityRole="button" accessibilityLabel="关闭悬浮播放速度" onPress={onClose} style={StyleSheet.absoluteFill}/><View testID="mini-speed-menu" style={[styles.menu,position]}><ScrollView nestedScrollEnabled contentContainerStyle={styles.menuContent}>{speeds.map(value=><Pressable key={value} accessibilityRole="radio" accessibilityLabel={`悬浮 ${value}倍速`} accessibilityState={{checked:speed===value}} onPress={()=>onSelect(value)} style={styles.option}><View style={styles.check}>{speed===value&&<Svg width={24} height={24} viewBox="0 0 24 24"><Path fill="#F8F7F4" d="M9 16.17 4.83 12 3.41 13.41 9 19 21 7 19.59 5.59z"/></Svg>}</View><Text style={styles.label}>{formatPlayerSpeed(value)}</Text></Pressable>)}</ScrollView></View></View>;
}
const styles=StyleSheet.create({menu:{position:'absolute',borderRadius:4,backgroundColor:'#2B2927',overflow:'hidden',elevation:3,shadowColor:'#000',shadowOpacity:.24,shadowRadius:6,shadowOffset:{width:0,height:2}},menuContent:{paddingVertical:8},option:{height:48,flexDirection:'row',alignItems:'center',paddingHorizontal:12},check:{width:28,alignItems:'flex-start',justifyContent:'center'},label:{fontSize:16,color:'#F8F7F4'}});
