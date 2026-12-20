import React,{useCallback,useEffect,useRef,useState} from 'react';
import {StyleSheet,Text,View} from 'react-native';

type Notice={id:number;text:string};
/** 与 ScaffoldMessenger 类似，按顺序短暂显示操作反馈。 */
export function useTransientNotices(initial:string[]=[]){
 const nextId=useRef(initial.length),[queue,setQueue]=useState<Notice[]>(()=>initial.map((text,id)=>({id,text})));
 const show=useCallback((text:string)=>{const id=nextId.current++;setQueue(current=>[...current,{id,text}]);},[]);
 const head=queue[0];
 useEffect(()=>{if(!head)return;const timer=setTimeout(()=>setQueue(current=>current[0]?.id===head.id?current.slice(1):current),4000);return()=>clearTimeout(timer);},[head?.id]);
 return {notice:head?.text,show};
}
export function TransientNotice({message}:{message?:string}){
 if(!message)return null;
 return <View pointerEvents="none" accessibilityRole="alert" style={styles.container}><Text style={styles.text}>{message}</Text></View>;
}
const styles=StyleSheet.create({container:{position:'absolute',left:0,right:0,bottom:0,minHeight:48,justifyContent:'center',paddingHorizontal:16,paddingVertical:12,backgroundColor:'#E6E1E5',zIndex:50},text:{color:'#313033',fontSize:14}});
