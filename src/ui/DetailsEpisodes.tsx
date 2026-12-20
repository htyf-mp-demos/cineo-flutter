import React,{useEffect,useRef} from 'react';
import {Animated,BackHandler,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {CircularLoadingIndicator} from './CircularLoadingIndicator';
import type {PlaybackOption} from '../core/macCms';
import type {Rect} from './capsule';

export type SeasonAnchor={x:number;y:number;width:number;height:number};
/** Keep the menu inside the detail viewport, and avoid the host capsule only when they overlap. */
export function seasonMenuLayout(anchor:SeasonAnchor,viewport:{width:number;height:number},count:number,capsule:Rect|null){
 const margin=8,width=Math.max(0,Math.min(anchor.width,viewport.width-margin*2)),left=Math.max(margin,Math.min(anchor.x,viewport.width-margin-width));
 const top=margin,bottom=Math.max(margin,viewport.height-margin),desired=Math.min(count*48,240);let intervals:Array<[number,number]>=[[top,bottom]];
 if(capsule&&[capsule.left,capsule.right,capsule.top,capsule.bottom].every(Number.isFinite)&&capsule.right>capsule.left&&capsule.bottom>capsule.top&&left<capsule.right+margin&&left+width>capsule.left-margin){
  const before=Math.max(top,Math.min(bottom,capsule.top-margin)),after=Math.max(top,Math.min(bottom,capsule.bottom+margin));
  intervals=[[top,before],[after,bottom]];
 }
 const candidates=intervals.flatMap(([start,end])=>{const belowStart=Math.max(start,Math.min(end,anchor.y+anchor.height)),aboveEnd=Math.max(start,Math.min(end,anchor.y)),belowHeight=Math.min(desired,end-belowStart),aboveHeight=Math.min(desired,aboveEnd-start);return [{top:belowStart,height:belowHeight,distance:Math.max(0,belowStart-anchor.y-anchor.height)},{top:aboveEnd-aboveHeight,height:aboveHeight,distance:Math.max(0,anchor.y-aboveEnd)}];});
 candidates.sort((a,b)=>Number(b.height===desired)-Number(a.height===desired)||(a.height===desired?a.distance-b.distance:b.height-a.height)||a.distance-b.distance);
 const best=candidates[0];return {left,top:best.top,width,height:best.height};
}

const play='M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-2 3v10l7-5-7-5z';
const chevron='M9.29 6.71 13.88 11.3a1 1 0 0 1 0 1.41l-4.59 4.58L10.7 18.7l6-6a1 1 0 0 0 0-1.41l-6-6z';
// Flutter MaterialIcons 的 layers_outlined 与 DropdownButton 默认箭头。
const layers='M 12.000 18.562 L 4.641 12.797 L 3.000 14.062 L 12.000 21.047 L 21.000 14.062 L 19.359 12.797 Z M 12.000 15.984 L 19.359 10.266 L 21.000 9.000 L 12.000 2.016 L 3.000 9.000 L 4.641 10.266 Z M 12.000 4.547 L 17.719 9.000 L 12.000 13.453 L 6.281 9.000 Z';
const dropDown='M 6.984 9.984 L 12.000 15.000 L 17.016 9.984 Z';
function Glyph({path,color='#FFA13A'}:{path:string;color?:string}){return <Svg width={24} height={24} viewBox="0 0 24 24"><Path fill={color} d={path}/></Svg>;}
/** 详情页播放来源与剧集共用的橙色分区标题。 */
export function DetailsSectionTitle({title}:{title:string}){return <View style={styles.sectionTitle}><View style={styles.sectionMark}/><Text style={styles.sectionText}>{title}</Text></View>;}
/** 仅在详情请求期间展示剧集占位，不把加载中当作空内容。 */
export function DetailsEpisodesLoading(){
 const opacity=useRef(new Animated.Value(.45)).current;
 useEffect(()=>{const animation=Animated.loop(Animated.sequence([Animated.timing(opacity,{toValue:1,duration:1100,useNativeDriver:true}),Animated.timing(opacity,{toValue:.45,duration:1100,useNativeDriver:true})]));animation.start();return()=>animation.stop();},[opacity]);
 return <View testID="episodes-loading" accessible accessibilityRole="progressbar" accessibilityLabel="正在加载剧集" style={styles.loading}><View style={styles.loadingHeader}><DetailsSectionTitle title="剧集"/><CircularLoadingIndicator size={18} strokeWidth={2}/></View><Animated.View style={{opacity}}><ScrollView horizontal scrollEnabled={false} showsHorizontalScrollIndicator={false}><View style={styles.skeletonRow}>{[0,1,2].map(index=><View key={index} style={styles.skeleton}><View style={styles.skeletonImage}><CircularLoadingIndicator strokeWidth={2}/></View><View style={styles.skeletonText}/></View>)}</View></ScrollView></Animated.View></View>;
}
/** 季数选择在页面 React 树内展开，避免创建宿主外原生窗口。 */
export function DetailsSeasonSelector({selected,open,onOpen}:{selected?:number;open:boolean;onOpen:(anchor:React.ComponentRef<typeof View>)=>void}){
 const ref=useRef<React.ComponentRef<typeof View>>(null);
 return <View ref={ref} testID="season-anchor" collapsable={false}><Pressable accessibilityRole="button" accessibilityLabel="选择季数" accessibilityState={{expanded:open}} onPress={()=>{if(ref.current)onOpen(ref.current);}} style={styles.season}><Glyph path={layers} color="#ACA9A4"/><View style={styles.seasonBody}><Text style={styles.seasonCaption}>选择季数</Text><Text style={styles.seasonValue}>{selected?`第${selected}季`:'请选择'}</Text></View><Glyph path={dropDown} color="#ACA9A4"/></Pressable></View>;
}
export function DetailsSeasonMenu({anchor,viewport,capsule,seasons,selected,onClose,onSelect}:{anchor:SeasonAnchor;viewport:{width:number;height:number};capsule:Rect|null;seasons:number[];selected?:number;onClose:()=>void;onSelect:(season:number)=>void}){
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{onClose();return true;});return()=>sub.remove();},[onClose]);
 const layout=seasonMenuLayout(anchor,viewport,seasons.length,capsule);
 return <View style={StyleSheet.absoluteFill} accessibilityViewIsModal><Pressable accessibilityRole="button" accessibilityLabel="关闭季数选择" onPress={onClose} style={StyleSheet.absoluteFill}/><View style={[styles.seasonOptions,{position:'absolute',left:layout.left,top:layout.top,width:layout.width,height:layout.height}]}><ScrollView nestedScrollEnabled>{seasons.map(season=><Pressable key={season} accessibilityRole="button" accessibilityLabel={`第 ${season} 季`} accessibilityState={{selected:season===selected}} onPress={()=>onSelect(season)} style={styles.seasonOption}><Text style={[styles.seasonValue,season===selected&&styles.selectedSeason]}>{`第${season}季`}</Text></Pressable>)}</ScrollView></View></View>;
}
/** 无剧集模型的来源按原页展示每个播放地址和格式。 */
export function DetailsPlaybackList({options,onPlay}:{options:PlaybackOption[];onPlay:(option:PlaybackOption)=>void}){
 return <View style={styles.playbackList}>{options.map(option=><Pressable key={option.id} accessibilityRole="button" accessibilityLabel={option.label} onPress={()=>onPlay(option)} style={styles.playback}><Glyph path={play}/><View style={styles.playbackBody}><Text style={styles.playbackTitle}>{option.label}</Text><Text style={styles.playbackSubtitle}>{option.isHls?`HLS · ${option.quality}`:option.quality}</Text></View><Glyph path={chevron} color="#F8F7F4"/></Pressable>)}</View>;
}
const styles=StyleSheet.create({sectionTitle:{flexDirection:'row',alignItems:'center',gap:8},sectionMark:{width:3,height:18,borderRadius:2,backgroundColor:'#FFA13A'},sectionText:{fontSize:18,fontWeight:'800',color:'#F8F7F4'},loading:{gap:12},loadingHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},skeletonRow:{flexDirection:'row',gap:10,height:184},skeleton:{width:220,gap:6},skeletonImage:{width:220,aspectRatio:16/9,borderRadius:8,backgroundColor:'#1C1C1E',alignItems:'center',justifyContent:'center'},skeletonText:{width:110,height:16,borderRadius:4,backgroundColor:'#1C1C1E'},seasonContainer:{gap:6},season:{minHeight:60,borderRadius:14,borderWidth:1,borderColor:'#38383A',backgroundColor:'#27272A',paddingHorizontal:16,flexDirection:'row',alignItems:'center',gap:12},seasonBody:{flex:1,gap:2},seasonCaption:{fontSize:12,color:'#ACA9A4'},seasonValue:{fontSize:14,color:'#F8F7F4'},seasonOptions:{backgroundColor:'#27272A',borderRadius:10,borderWidth:1,borderColor:'#38383A',overflow:'hidden'},seasonOption:{minHeight:48,justifyContent:'center',paddingHorizontal:20},selectedSeason:{color:'#FFC467',fontWeight:'700'},playbackList:{gap:8,paddingBottom:8},playback:{minHeight:72,borderRadius:8,backgroundColor:'#1C1C1E',paddingHorizontal:16,paddingVertical:10,flexDirection:'row',alignItems:'center',gap:16},playbackBody:{flex:1,gap:4},playbackTitle:{fontSize:16,color:'#F8F7F4'},playbackSubtitle:{fontSize:14,color:'#ACA9A4'}});
