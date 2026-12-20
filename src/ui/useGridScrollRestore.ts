import {useCallback,useLayoutEffect,useRef,type RefObject} from 'react';
import type {FlatList} from 'react-native';

/** 网格列数变化需重建 FlatList，重建后恢复原有滚动距离并限制在新内容范围内。 */
export function useGridScrollRestore<T>(list:RefObject<FlatList<T>|null>,columns:number,enabled=true,onRestore?:(offset:number)=>void){
 const previous=useRef(columns),offset=useRef(0),pending=useRef<number|null>(null),viewport=useRef<number|null>(null),content=useRef<number|null>(null),callback=useRef(onRestore);
 callback.current=onRestore;
 useLayoutEffect(()=>{
  if(!enabled){previous.current=columns;offset.current=0;pending.current=null;viewport.current=null;content.current=null;return;}
  if(previous.current!==columns){previous.current=columns;pending.current=offset.current;viewport.current=null;content.current=null;}
 },[columns,enabled]);
 const restore=useCallback(()=>{
  if(pending.current===null||viewport.current===null||content.current===null||!list.current)return;
  const value=Math.max(0,Math.min(pending.current,content.current-viewport.current));
  pending.current=null;offset.current=value;list.current.scrollToOffset({offset:value,animated:false});callback.current?.(value);
 },[list]);
 const recordScroll=useCallback((value:number):number|null=>{
  if(pending.current!==null||!Number.isFinite(value))return null;
  offset.current=Math.max(0,value);return offset.current;
 },[]);
 const recordViewport=useCallback((value:number)=>{if(Number.isFinite(value)&&value>0){viewport.current=value;restore();}},[restore]);
 const recordContent=useCallback((value:number)=>{if(Number.isFinite(value)&&value>=0){content.current=value;restore();}},[restore]);
 const cancelRestore=useCallback(()=>{pending.current=null;},[]);
 return {recordScroll,recordViewport,recordContent,cancelRestore};
}
