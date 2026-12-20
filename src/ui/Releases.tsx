import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import type {StackScreenProps} from '@react-navigation/stack';
import type {Routes} from './Sources';
import {CapsuleAware} from './CapsuleAware';
import {CircularLoadingIndicator} from './CircularLoadingIndicator';
import Svg,{Path} from 'react-native-svg';
import {WebView} from 'react-native-webview';
import {ReleaseService,SOURCE_VERSION,previewReleaseNotes,RELEASES_URL,type Release} from '../core/releases';
import {releaseService} from '../platform/releases';
import {useRelease} from './useRelease';
import {ReleaseMarkdown} from './ReleaseMarkdown';

const {htyf:{version:miniVersion}}=require('../../app.json') as {htyf:{version:string}};
function Button({title,onPress,disabled=false}:{title:string;onPress:()=>void;disabled?:boolean}){return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={onPress} style={[styles.textButton,disabled&&{opacity:.5}]}><Text style={styles.textButtonLabel}>{title}</Text></Pressable>;}
function ReleaseIcon({name,size=24,color='#F8F7F4'}:{name:'back'|'refresh'|'update'|'download';size?:number;color?:string}) {const paths={back:'M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20z',refresh:'M17.65 6.35A8 8 0 1 0 20 12h-2a6 6 0 1 1-1.76-4.24L13 11h7V4z',update:'M17 1.01 7 1c-1.1 0-2 .9-2 2v18c0 1.1.9 2 2 2h10c1.1 0 2-.9 2-2V3c0-1.1-.9-1.99-2-1.99zM17 19H7V5h10zm-5-1 4-4h-3v-4h-2v4H8z',download:'M5 20h14v-2H5v2zM11 3v8.17L8.41 8.59 7 10l5 5 5-5-1.41-1.41L13 11.17V3z'};return <Svg width={size} height={size} viewBox="0 0 24 24"><Path fill={color} d={paths[name]}/></Svg>;}
function ReleaseHeader({title,onBack}:{title:string;onBack:()=>void}) {return <View style={styles.header}><CapsuleAware><Pressable accessibilityRole="button" accessibilityLabel="‹ 返回" onPress={onBack} style={styles.headerButton}><ReleaseIcon name="back"/></Pressable></CapsuleAware><CapsuleAware><View style={styles.headerTitle}><Text style={styles.title}>{title}</Text></View></CapsuleAware></View>;}
type Props=StackScreenProps<Routes,'Releases'>&{load?:()=>Promise<Release>;openUrl?:(url:string)=>Promise<unknown>};
/** 原应用发布记录和下载入口；HTYF 小程序更新仍由宿主负责。 */
export function ReleasesScreen({navigation,load,openUrl}:Props){
 const service=useMemo(()=>load?new ReleaseService(load):releaseService,[load]),{release,loading,error,hasUpdate:newer}=useRelease(service);
 const [openError,setOpenError]=useState(''),[expanded,setExpanded]=useState(false),[opening,setOpening]=useState(false);
 const mounted=useRef(false);
 useEffect(()=>{mounted.current=true;if(!service.snapshot().release)void service.check();return()=>{mounted.current=false;};},[service]);
 useEffect(()=>{setExpanded(false);},[release]);
 const open=async(url:string)=>{if(opening)return;setOpenError('');setOpening(true);try{if(openUrl)await openUrl(url);else navigation.navigate('ReleaseWeb',{url});}catch{if(mounted.current)setOpenError('无法打开版本下载页面');}finally{if(mounted.current)setOpening(false);}};
 const notes=release?.notes.trim()??'',collapsible=notes.split('\n').length>6||notes.length>300;
 return <View style={styles.page}><ReleaseHeader title="版本更新" onBack={()=>navigation.goBack()}/><ScrollView style={styles.page} contentContainerStyle={styles.content}>
 <View style={styles.identity}><View style={styles.logo}><Image source={require('../assets/cineo_mark.png')} style={styles.image}/></View><Text style={styles.identityTitle}>Cineo</Text><Text style={styles.secondary}>小程序版本 v{miniVersion}</Text></View>
 <View style={styles.statusPanel}><ReleaseIcon name="update" color="#FFA13A"/><View style={styles.statusBody}><Text style={styles.statusTitle}>{loading?'正在检查更新':error?'检查更新失败':newer?`原应用发现新版本 ${release?.version}`:release?'原应用版本信息':'暂无版本信息'}</Text><Text style={styles.statusSubtitle}>{loading?'正在连接版本服务':error||(!release?'点击右侧按钮重新检查':`Flutter 迁移基线 v${SOURCE_VERSION} · 最新 ${release.version}`)}</Text></View>{loading?<CircularLoadingIndicator size={20} strokeWidth={2}/>:<Pressable accessibilityRole="button" accessibilityLabel="检查更新" onPress={()=>{void service.check();}} style={styles.refresh}><ReleaseIcon name="refresh"/></Pressable>}</View>
 <Text style={styles.heading}>更新日志</Text><View style={styles.notesPanel}>{!notes?<Text style={styles.secondary}>暂无可用更新日志，检查更新后会在这里显示。</Text>:expanded?<ReleaseMarkdown notes={notes} open={url=>{void open(url);}}/>:<Text numberOfLines={6} style={styles.notes}>{previewReleaseNotes(notes)}</Text>}{collapsible&&<Button title={expanded?'收起':'查看全部'} onPress={()=>setExpanded(!expanded)}/>}</View>
 {!!openError&&<Text accessibilityRole="alert" style={styles.openError}>{openError}</Text>}<Pressable accessibilityRole="button" accessibilityState={{disabled:opening}} disabled={opening} onPress={()=>{void open(RELEASES_URL);}} style={[styles.download,opening&&{opacity:.5}]}>{opening?<CircularLoadingIndicator size={18} strokeWidth={2} color="#251300"/>:<ReleaseIcon name="download" size={20} color="#251300"/>}<Text style={styles.downloadLabel}>{opening?'正在打开…':'打开原应用版本下载页'}</Text></Pressable><Text style={styles.disclaimer}>上述版本和下载页属于 Cineo 原应用。小程序更新由红糖云服检查。</Text>
 </ScrollView></View>;
}
const styles=StyleSheet.create({page:{flex:1,backgroundColor:'#000'},header:{minHeight:56,flexDirection:'row',paddingHorizontal:16,alignItems:'flex-start'},headerButton:{width:48,height:56,alignItems:'center',justifyContent:'center'},headerTitle:{height:56,justifyContent:'center',paddingHorizontal:4},content:{paddingHorizontal:20,paddingTop:24,paddingBottom:40},row:{flexDirection:'row',alignItems:'center',gap:12},title:{fontSize:24,fontWeight:'800',color:'#F8F7F4'},identity:{alignItems:'center'},identityTitle:{fontSize:24,fontWeight:'800',color:'#F8F7F4',marginTop:18,marginBottom:6},logo:{width:112,height:112,padding:16,borderRadius:28,backgroundColor:'#fff',alignItems:'center',justifyContent:'center'},image:{width:80,height:80,resizeMode:'contain'},statusPanel:{marginTop:28,backgroundColor:'#1C1C1E',borderRadius:20,minHeight:72,paddingLeft:16,paddingRight:8,paddingVertical:8,flexDirection:'row',alignItems:'center',gap:16},statusBody:{flex:1,gap:3},statusTitle:{color:'#F8F7F4',fontSize:16},statusSubtitle:{color:'#ACA9A4',fontSize:14,lineHeight:20},refresh:{width:48,height:48,alignItems:'center',justifyContent:'center'},heading:{color:'#F8F7F4',fontSize:16,fontWeight:'800',marginTop:20,marginBottom:10},notesPanel:{backgroundColor:'#1C1C1E',padding:16,borderRadius:20},secondary:{color:'#ACA9A4',lineHeight:21},notes:{color:'#ACA9A4',lineHeight:23},textButton:{alignSelf:'flex-start',minHeight:40,justifyContent:'center',paddingHorizontal:12},textButtonLabel:{color:'#FFA13A',fontWeight:'700'},download:{marginTop:28,minHeight:48,borderRadius:24,backgroundColor:'#FFA13A',flexDirection:'row',alignItems:'center',justifyContent:'center',gap:8},downloadLabel:{color:'#251300',fontSize:14,fontWeight:'800'},openError:{color:'#FF8A80',marginTop:12},disclaimer:{color:'#ACA9A4',fontSize:12,lineHeight:18,marginTop:12},link:{color:'#FFC467',textDecorationLine:'underline'}});

/** 宿主无法打开系统浏览器时，在小程序导航树内展示发布页面。 */
export function ReleaseWebScreen({navigation,route}:StackScreenProps<Routes,'ReleaseWeb'>){
 const [error,setError]=useState(false);const url=route.params.url;
 return <View style={{flex:1,backgroundColor:'#000'}}><ReleaseHeader title="版本下载页" onBack={()=>navigation.goBack()}/>{error?<Text accessibilityRole="alert" style={styles.secondary}>无法加载网页，请检查网络后返回重试。</Text>:<WebView source={{uri:url}} originWhitelist={['*']} onShouldStartLoadWithRequest={request=>/^https?:\/\//i.test(request.url)} onError={()=>setError(true)}/>}</View>;
}
