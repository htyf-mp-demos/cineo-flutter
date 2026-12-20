import React,{useState} from 'react';
import {Image,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Path} from 'react-native-svg';
import type {Media} from '../core/macCms';
import {CircularLoadingIndicator} from './CircularLoadingIndicator';

// Flutter MaterialIcons 的 movie_outlined 和 chevron_right_rounded 字形。
const movie='M 3.984 6.469 L 5.766 9.984 L 20.016 9.984 L 20.016 18.000 L 3.984 18.000 Z M 21.984 3.984 L 18.000 3.984 L 20.016 8.016 L 17.016 8.016 L 15.000 3.984 L 12.984 3.984 L 15.000 8.016 L 12.000 8.016 L 9.984 3.984 L 8.016 3.984 L 9.984 8.016 L 6.984 8.016 L 5.016 3.984 L 3.984 3.984 C 2.906 3.984 2.016 4.922 2.016 6.000 L 2.016 18.000 C 2.016 19.078 2.906 20.016 3.984 20.016 L 20.016 20.016 C 21.094 20.016 21.984 19.078 21.984 18.000 Z';
const chevron='M 9.281 6.703 C 8.906 7.078 8.906 7.734 9.281 8.109 L 13.172 12.000 L 9.281 15.891 C 8.906 16.266 8.906 16.922 9.281 17.297 C 9.703 17.672 10.312 17.672 10.688 17.297 L 15.281 12.703 C 15.703 12.328 15.703 11.672 15.281 11.297 L 10.688 6.703 C 10.312 6.328 9.703 6.328 9.281 6.703 Z';
/** 搜索结果的原版图片在请求中留空，只有失败后显示图标。 */
function SearchPosterContent({uri}:{uri:string}){
 const [failed,setFailed]=useState(false);
 if(!uri||failed)return <View testID="search-poster-error" style={styles.posterError}><Svg width={24} height={24} viewBox="0 0 24 24"><Path d={movie} fill="#ACA9A4"/></Svg></View>;
 return <Image testID="search-poster" source={{uri}} style={styles.poster} resizeMode="cover" onError={()=>setFailed(true)}/>;
}
export function SearchResultCard({media,opening,onPress}:{media:Media;opening:boolean;onPress:()=>void}){
 const uri=media.posterUrl.trim();
 return <Pressable accessibilityRole="button" accessibilityLabel={`打开 ${media.title}`} accessibilityState={{disabled:opening,busy:opening}} disabled={opening} onPress={onPress} style={styles.card}>
  <SearchPosterContent key={uri} uri={uri}/><View style={styles.body}><Text numberOfLines={2} style={styles.title}>{media.title}</Text><Text style={styles.meta}>{`${media.year}  ·  ${media.kind==='series'?'剧集':'电影'}  ·  ${media.rating.toFixed(1)} 分`}</Text><Text numberOfLines={2} style={styles.description}>{media.description}</Text></View><View style={styles.trailing}>{opening?<CircularLoadingIndicator size={22} strokeWidth={2}/>:<Svg width={24} height={24} viewBox="0 0 24 24"><Path d={chevron} fill="#F8F7F4"/></Svg>}</View>
 </Pressable>;
}
const styles=StyleSheet.create({card:{minHeight:116,marginBottom:12,flexDirection:'row',alignItems:'center',backgroundColor:'#1C1C1E',borderRadius:8,overflow:'hidden'},poster:{width:82,height:116},posterError:{width:82,height:116,backgroundColor:'#27272A',alignItems:'center',justifyContent:'center'},body:{flex:1,minWidth:0,padding:14,gap:7},title:{fontWeight:'700',color:'#F8F7F4',fontSize:14},meta:{fontSize:12,color:'#ACA9A4'},description:{fontSize:14,lineHeight:18.2,color:'#ACA9A4'},trailing:{width:24,alignItems:'center',justifyContent:'center',marginRight:14}});
