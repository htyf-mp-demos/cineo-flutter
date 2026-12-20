import React from 'react';
import {Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import type {Media} from '../core/macCms';

type Icon='star'|'calendar'|'movie'|'tv'|'category'|'site'|'swap'|'play'|'playOutline';
const paths:Record<Icon,string>={
 star:'M12 2l3.09 6.26 6.91 1-5 4.87 1.18 6.87L12 17.77 5.82 21l1.18-6.87-5-4.87 6.91-1L12 2z',
 calendar:'M19 4h-1V2h-2v2H8V2H6v2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 16H5V9h14v11zM5 7V6h14v1H5z',
 movie:'M18 4l2 4h-3l-2-4h-2l2 4h-3l-2-4H8l2 4H7L5 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V4h-4zm2 14H4v-8h16v8z',
 tv:'M21 4H3a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6v2h6v-2h6a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm0 14H3V6h18v12z',
 category:'M12 2l4 7H8l4-7zm-7 9a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 0h7v7h-7v-7z',
 site:'M4 2h16a2 2 0 0 1 2 2v6H2V4a2 2 0 0 1 2-2zm0 12h16a2 2 0 0 1 2 2v6H2v-6a2 2 0 0 1 2-2zM5 5v2h2V5H5zm0 12v2h2v-2H5z',
 swap:'M16 3l5 5-5 5v-3H4V6h12V3zM8 11l-5 5 5 5v-3h12v-4H8v-3z',
 play:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-2 5 7 5-7 5V7z',
 playOutline:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-2 3v10l7-5-7-5z',
};
function IconGlyph({name,color,size=15}:{name:Icon;color:string;size?:number}){return <Svg width={size} height={size} viewBox="0 0 24 24"><Path fill={color} d={paths[name]}/></Svg>;}
function Badge({icon,label,highlight=false}:{icon:Icon;label:string;highlight?:boolean}){const color=highlight?'#FFA13A':'#ACA9A4';return <View style={styles.badge}><IconGlyph name={icon} color={color}/><Text style={[styles.badgeText,{color,fontWeight:highlight?'800':'600'}]}>{label}</Text></View>;}
/** 详情页只展示有值的元数据，与源页的图标及换行规则一致。 */
export function DetailsMetadata({media,year,rating}:{media:Media;year:number;rating?:number}){
 return <View testID="details-metadata" style={styles.info}>{rating!==undefined&&rating>0&&<Badge icon="star" label={`${rating.toFixed(1)} 分`} highlight/>}{year>0&&<Badge icon="calendar" label={String(year)}/>}<Badge icon={media.kind==='series'?'tv':'movie'} label={media.kind==='series'?'剧集':'电影'}/>{!!media.category?.trim()&&<Badge icon="category" label={media.category.trim()}/>}</View>;
}
/** 当前资源站与线路选择保留源页样式，并向无障碍暴露选中状态。 */
export function DetailsSources({media,lines,selected,onOpen,onSelect}:{media:Media;lines:string[];selected?:string;onOpen:()=>void;onSelect:(line:string)=>void}){
 const sourceName=media.sourceName?.trim()||media.sourceId?.trim()||'当前资源站';
 return <View style={styles.sources}><Pressable accessibilityRole="button" accessibilityLabel="当前资源站" onPress={onOpen} style={styles.site}><IconGlyph name="site" size={24} color="#FFA13A"/><View style={styles.siteBody}><Text style={styles.siteCaption}>资源站</Text><Text numberOfLines={1} style={styles.siteName}>{sourceName}</Text></View><IconGlyph name="swap" size={24} color="#FFC467"/></Pressable>{lines.length?<ScrollView horizontal showsHorizontalScrollIndicator={false}><View style={styles.lines}>{lines.map(line=>{const active=line===selected;return <Pressable key={line} accessibilityRole="button" accessibilityLabel={`播放来源 ${line||'播放源'}`} accessibilityState={{selected:active}} onPress={()=>onSelect(line)} style={[styles.line,active&&styles.lineSelected]}><IconGlyph name={active?'play':'playOutline'} size={20} color={active?'#FFA13A':'#ACA9A4'}/><Text numberOfLines={1} style={[styles.lineText,active&&styles.lineTextSelected]}>{line||'播放源'}</Text></Pressable>;})}</View></ScrollView>:<View style={styles.emptyCard}><Text style={styles.empty}>暂无可用播放来源</Text></View>}</View>;
}
const styles=StyleSheet.create({info:{backgroundColor:'#1C1C1E',borderColor:'#38383A',borderWidth:1,borderRadius:10,paddingHorizontal:14,paddingVertical:12,flexDirection:'row',flexWrap:'wrap',columnGap:12,rowGap:8,alignItems:'center'},badge:{flexDirection:'row',alignItems:'center',gap:5},badgeText:{fontSize:13},sources:{gap:12},site:{backgroundColor:'#27272A',paddingHorizontal:14,paddingVertical:12,borderRadius:10,flexDirection:'row',alignItems:'center',gap:12},siteBody:{flex:1,gap:2},siteCaption:{fontSize:12,color:'#ACA9A4'},siteName:{fontWeight:'800',color:'#F8F7F4'},lines:{flexDirection:'row',gap:10},line:{height:50,minWidth:116,paddingHorizontal:14,borderRadius:8,borderWidth:1,borderColor:'rgba(172,169,164,.22)',backgroundColor:'#1C1C1E',flexDirection:'row',alignItems:'center',gap:8},lineSelected:{borderColor:'#FFA13A',backgroundColor:'rgba(255,161,58,.16)'},lineText:{color:'#ACA9A4',fontWeight:'600',flexShrink:1},lineTextSelected:{color:'#F8F7F4',fontWeight:'700'},emptyCard:{backgroundColor:'#1C1C1E',borderRadius:8,padding:18},empty:{color:'#ACA9A4'}});
