import {useCallback,useState} from 'react';
import type {LayoutChangeEvent} from 'react-native';

/** 页面嵌入宿主时使用实际容器宽度；首次布局前回退到窗口宽度。 */
export function useMeasuredWidth(fallback:number):[number,(event:LayoutChangeEvent)=>void] {
 const [width,setWidth]=useState(0);
 const onLayout=useCallback((event:LayoutChangeEvent)=>{
  const value=event.nativeEvent.layout.width;
  if(Number.isFinite(value)&&value>0)setWidth(previous=>previous===value?previous:value);
 },[]);
 return [width||fallback,onLayout];
}
