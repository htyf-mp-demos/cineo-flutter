import React,{useState} from 'react';
import {FlatList,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import {formatDescription} from '../core/macCms';
import type {TmdbCast} from '../core/tmdb';
import {MediaImage} from './MediaImage';

type ActionIcon='match'|'download'|'favorite'|'favoriteFilled';
const paths:Record<ActionIcon,string>={
 match:'M15.5 14h-.79l-.28-.27a6.5 6.5 0 1 0-.71.71l.27.28v.78l5 4.99L20.49 19l-4.99-5zm-5 0A4.5 4.5 0 1 1 10.5 5a4.5 4.5 0 0 1 0 9zM9 8h3v1H9zm0 2h3v1H9z',
 download:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm-1-4.83-3.59-3.58L6 13l6 6 6-6-1.41-1.41L13 15.17V7h-2v8.17z',
 favorite:'M16.5 3c-1.74 0-3.41.81-4.5 2.09A5.99 5.99 0 0 0 7.5 3 5.5 5.5 0 0 0 2 8.5c0 3.78 3.4 6.87 8.55 11.54L12 21.35l1.45-1.32C18.6 15.37 22 12.28 22 8.5A5.5 5.5 0 0 0 16.5 3zm-4.4 15.55-.1.1-.1-.1C7.14 14.24 4 11.39 4 8.5 4 6.5 5.5 5 7.5 5c1.54 0 3.04.99 3.57 2.36h1.87A3.87 3.87 0 0 1 16.5 5C18.5 5 20 6.5 20 8.5c0 2.89-3.14 5.74-7.9 10.05z',
 favoriteFilled:'M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5A5.5 5.5 0 0 1 7.5 3c1.74 0 3.41.81 4.5 2.09A5.99 5.99 0 0 1 16.5 3 5.5 5.5 0 0 1 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
};
function Action({label,icon,onPress,disabled=false}:{label:string;icon:ActionIcon;onPress:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.action,disabled&&{opacity:.35}]}><Svg width={24} height={24} viewBox="0 0 24 24"><Path fill="#F8F7F4" d={paths[icon]}/></Svg></Pressable>;}

/** 源应用将非可见 HTML 去除；超长简介折叠为五行。 */
export function DescriptionSection({description,favorite,canDownload,matching,onMatch,onDownload,onFavorite}:{description:string;favorite:boolean;canDownload:boolean;matching:boolean;onMatch:()=>void;onDownload:()=>void;onFavorite:()=>void}){
 const [expanded,setExpanded]=useState(false),formatted=formatDescription(description),isLong=formatted.length>200||(formatted.match(/\n/g)?.length??0)>=5;
 return <View style={styles.descriptionSection}><View style={styles.descriptionHeader}><Text style={styles.heading}>简介</Text><View style={styles.actions}><Action label="手动匹配" icon="match" disabled={matching} onPress={onMatch}/>{canDownload&&<Action label="缓存下载" icon="download" onPress={onDownload}/>}<Action label={favorite?'取消收藏':'收藏'} icon={favorite?'favoriteFilled':'favorite'} onPress={onFavorite}/></View></View><Text numberOfLines={isLong&&!expanded?5:undefined} ellipsizeMode={isLong&&!expanded?'tail':'clip'} style={[styles.description,!formatted&&styles.emptyDescription]}>{formatted||'暂无简介'}</Text>{isLong&&<Pressable accessibilityRole="button" accessibilityLabel={expanded?'收起简介':'展开简介'} accessibilityState={{expanded}} onPress={()=>setExpanded(value=>!value)} style={styles.expand}><Svg width={18} height={18} viewBox="0 0 24 24"><Path fill="#FFA13A" d={expanded?'M7.41 15.41 12 10.83l4.59 4.58L18 14l-6-6-6 6z':'M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z'}/></Svg><Text style={styles.expandText}>{expanded?'收起简介':'展开简介'}</Text></Pressable>}</View>;
}
function CastPortrait({member}:{member:TmdbCast}){
 return <View style={styles.castItem}><View style={styles.portrait}><MediaImage uri={member.profileUrl} placeholder="person" style={styles.photo}/></View><Text numberOfLines={1} style={styles.castName}>{member.name}</Text>{!!member.character&&<Text numberOfLines={1} style={styles.character}>{member.character}</Text>}</View>;
}
/** 演员头像失败或缺失时显示人物占位；按需渲染横向列表。 */
export function CastSection({cast}:{cast:TmdbCast[]}){
 if(!cast.length)return null;
 return <View style={styles.castSection}><Text style={styles.heading}>演员</Text><FlatList horizontal showsHorizontalScrollIndicator={false} data={cast} keyExtractor={(item,index)=>`${item.id}:${item.profileUrl}:${index}`} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5} ItemSeparatorComponent={()=><View style={{width:14}}/>} renderItem={({item})=><CastPortrait member={item}/>}/></View>;
}
const styles=StyleSheet.create({descriptionSection:{},descriptionHeader:{flexDirection:'row',alignItems:'center',marginBottom:10},heading:{fontSize:18,fontWeight:'800',color:'#F8F7F4',flex:1},actions:{flexDirection:'row',alignItems:'center'},action:{width:48,height:48,alignItems:'center',justifyContent:'center'},description:{color:'#ACA9A4',fontSize:14,lineHeight:23},emptyDescription:{lineHeight:21.7},expand:{minHeight:44,alignSelf:'flex-start',flexDirection:'row',alignItems:'center',gap:8,paddingHorizontal:12},expandText:{color:'#FFA13A',fontSize:14,fontWeight:'600'},castSection:{gap:12,marginTop:30},castItem:{width:82,height:146,alignItems:'center'},portrait:{width:76,height:76,borderRadius:38,overflow:'hidden',backgroundColor:'#27272A',alignItems:'center',justifyContent:'center'},photo:{width:'100%',height:'100%'},castName:{marginTop:8,color:'#F8F7F4',fontWeight:'700',textAlign:'center'},character:{fontSize:12,color:'#ACA9A4',textAlign:'center'}});
