import React,{useState} from 'react';
import {Image,StyleSheet,View,type StyleProp,type ViewStyle} from 'react-native';
import Svg,{Circle,Path} from 'react-native-svg';
import {CircularLoadingIndicator} from './CircularLoadingIndicator';

type Placeholder='movie'|'tv'|'person'|'check'|'library';
const icons:Record<Placeholder,string>={
 movie:'M 3.984 6.469 L 5.766 9.984 L 20.016 9.984 L 20.016 18.000 L 3.984 18.000 Z M 21.984 3.984 L 18.000 3.984 L 20.016 8.016 L 17.016 8.016 L 15.000 3.984 L 12.984 3.984 L 15.000 8.016 L 12.000 8.016 L 9.984 3.984 L 8.016 3.984 L 9.984 8.016 L 6.984 8.016 L 5.016 3.984 L 3.984 3.984 C 2.906 3.984 2.016 4.922 2.016 6.000 L 2.016 18.000 C 2.016 19.078 2.906 20.016 3.984 20.016 L 20.016 20.016 C 21.094 20.016 21.984 19.078 21.984 18.000 Z',
 tv:'M 9.000 9.984 L 9.000 18.000 L 15.984 14.016 Z M 21.000 6.000 L 13.406 6.000 L 16.688 2.719 L 15.984 2.016 L 12.000 6.000 L 11.953 6.000 L 7.969 2.016 L 7.266 2.719 L 10.547 6.000 L 3.000 6.000 C 1.922 6.000 0.984 6.891 0.984 8.016 L 0.984 20.016 C 0.984 21.094 1.922 21.984 3.000 21.984 L 21.000 21.984 C 22.078 21.984 23.016 21.094 23.016 20.016 L 23.016 8.016 C 23.016 6.891 22.078 6.000 21.000 6.000 Z M 21.000 20.016 L 3.000 20.016 L 3.000 8.016 L 21.000 8.016 Z',
 person:'M 12.000 5.906 C 13.172 5.906 14.109 6.844 14.109 8.016 C 14.109 9.141 13.172 10.078 12.000 10.078 C 10.828 10.078 9.891 9.141 9.891 8.016 C 9.891 6.844 10.828 5.906 12.000 5.906 Z M 12.000 14.906 C 14.953 14.906 18.094 16.359 18.094 17.016 L 18.094 18.094 L 5.906 18.094 L 5.906 17.016 C 5.906 16.359 9.047 14.906 12.000 14.906 Z M 12.000 3.984 C 9.797 3.984 8.016 5.812 8.016 8.016 C 8.016 10.219 9.797 12.000 12.000 12.000 C 14.203 12.000 15.984 10.219 15.984 8.016 C 15.984 5.812 14.203 3.984 12.000 3.984 Z M 12.000 12.984 C 9.328 12.984 3.984 14.344 3.984 17.016 L 3.984 18.984 C 3.984 19.547 4.453 20.016 5.016 20.016 L 18.984 20.016 C 19.547 20.016 20.016 19.547 20.016 18.984 L 20.016 17.016 C 20.016 14.344 14.672 12.984 12.000 12.984 Z',
 check:'M 12.000 2.016 C 6.469 2.016 2.016 6.469 2.016 12.000 C 2.016 17.531 6.469 21.984 12.000 21.984 C 17.531 21.984 21.984 17.531 21.984 12.000 C 21.984 6.469 17.531 2.016 12.000 2.016 Z M 9.281 16.312 L 5.719 12.703 C 5.297 12.328 5.297 11.672 5.719 11.297 C 6.094 10.922 6.703 10.922 7.125 11.297 L 9.984 14.156 L 16.875 7.312 C 17.250 6.891 17.906 6.891 18.281 7.312 C 18.703 7.688 18.703 8.297 18.281 8.719 L 10.688 16.312 C 10.312 16.688 9.703 16.688 9.281 16.312 Z',
 library:'M 3.984 6.000 L 2.016 6.000 L 2.016 20.016 C 2.016 21.094 2.906 21.984 3.984 21.984 L 18.000 21.984 L 18.000 20.016 L 3.984 20.016 Z M 20.016 2.016 L 8.016 2.016 C 6.891 2.016 6.000 2.906 6.000 3.984 L 6.000 15.984 C 6.000 17.109 6.891 18.000 8.016 18.000 L 20.016 18.000 C 21.094 18.000 21.984 17.109 21.984 15.984 L 21.984 3.984 C 21.984 2.906 21.094 2.016 20.016 2.016 Z M 20.016 15.984 L 8.016 15.984 L 8.016 3.984 L 20.016 3.984 Z M 12.000 5.484 L 12.000 14.484 L 18.000 9.984 Z',
};

const circumference=2*Math.PI*10;

/** 与源应用一样，在图片缺失、加载中或失败时保留占位；地址变化时重新加载。 */
export function MediaImage({uri,style,placeholder='movie'}:{uri:string;style?:StyleProp<ViewStyle>;placeholder?:Placeholder}){
 const normalized=uri.trim();
 return <ImageContent key={normalized} uri={normalized} style={style} placeholder={placeholder}/>;
}
function ImageContent({uri,style,placeholder}:{uri:string;style?:StyleProp<ViewStyle>;placeholder:Placeholder}){
 const [failed,setFailed]=useState(false),[loaded,setLoaded]=useState(false),[progress,setProgress]=useState<number|null>(null);
 const loading=!!uri&&!failed&&!loaded&&!/^file:/i.test(uri);
 return <View pointerEvents="none" style={[styles.root,style]}>
  {(!uri||failed||!loaded)&&<View testID="media-image-placeholder" style={StyleSheet.absoluteFill}><View style={styles.center}><Svg width={32} height={32} viewBox="0 0 24 24"><Path fill="#ACA9A4" d={icons[placeholder]}/></Svg>{loading&&(progress===null?<CircularLoadingIndicator size={20} strokeWidth={2} testID="media-image-loading" style={styles.spinner}/>:<View testID="media-image-progress" style={[styles.spinner,styles.indicator]}><Svg width={24} height={24} viewBox="-2 -2 24 24" style={styles.circle}><Circle cx={10} cy={10} r={10} fill="none" stroke="#FFA13A" strokeWidth={2} strokeDasharray={`${(circumference-.01)*progress} ${circumference}`} rotation={-90} origin="10, 10"/></Svg></View>)}</View></View>}
  {!!uri&&!failed&&<Image source={{uri}} style={styles.image} onProgress={event=>{const {loaded:bytes,total}=event.nativeEvent;setProgress(Number.isFinite(bytes)&&Number.isFinite(total)&&total>0?Math.max(0,Math.min(1,bytes/total)):null);}} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>}
 </View>;
}
const styles=StyleSheet.create({root:{backgroundColor:'#27272A',overflow:'hidden'},center:{flex:1,alignItems:'center',justifyContent:'center'},image:{position:'absolute',top:0,left:0,right:0,bottom:0,width:'100%',height:'100%',resizeMode:'cover'},spinner:{position:'absolute'},indicator:{width:20,height:20},circle:{position:'absolute',left:-2,top:-2}});
