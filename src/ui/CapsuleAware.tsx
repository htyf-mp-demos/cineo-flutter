import React, {createContext, useCallback, useContext, useEffect, useRef, useState} from 'react';
import {View, useWindowDimensions, type LayoutChangeEvent} from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {capsulePlacement, sceneMeasurementOffset, measuredRectInWindow, type Rect} from './capsule';

const WindowOriginContext = createContext<{x:number;y:number}|null>(null);
export function useScreenOrigin(){return useContext(WindowOriginContext);}
export function WindowOriginProvider({children}:{children:React.ReactNode}) {
 const root=useRef<React.ComponentRef<typeof View>>(null), [origin,setOrigin]=useState<{x:number;y:number}|null>(null),dimensions=useWindowDimensions();
 const measure=useCallback(()=>root.current?.measureInWindow((x,y)=>setOrigin(old=>old?.x===x&&old.y===y?old:{x,y})),[]);
 useEffect(()=>{measure();},[measure,dimensions.width,dimensions.height]);
 return <View ref={root} collapsable={false} onLayout={measure} style={{flex:1}}><WindowOriginContext.Provider value={origin}>{children}</WindowOriginContext.Provider></View>;
}

/** 转换导航场景的测量坐标；安全区的位置仍属于窗口坐标。 */
export function ScreenOriginProvider({children,topInsetApplied=true}:{children:React.ReactNode;topInsetApplied?:boolean}) {
 const appOrigin=useContext(WindowOriginContext),insets=useSafeAreaInsets(),dimensions=useWindowDimensions();
 const root=useRef<React.ComponentRef<typeof View>>(null),[origin,setOrigin]=useState<{x:number;y:number}|null>(null);
 const measure=useCallback(()=>root.current?.measureInWindow((x,y)=>{if(!appOrigin)return;const value=sceneMeasurementOffset({x,y},appOrigin,{left:insets.left,top:topInsetApplied?insets.top:0});setOrigin(old=>old?.x===value.x&&old.y===value.y?old:value);}),[appOrigin,insets.left,insets.top,topInsetApplied]);
 useEffect(()=>{measure();},[measure,dimensions.width,dimensions.height]);
 return <View ref={root} collapsable={false} onLayout={measure} style={{flex:1}}><WindowOriginContext.Provider value={origin}>{children}</WindowOriginContext.Provider></View>;
}

/** 保持不相交控件原位，仅对被宿主胶囊遮挡的内容增加局部位移。 */
export function CapsuleAware({children,avoidLeftOf,refreshRef,refreshAfterRotation=false}: {children: React.ReactNode;avoidLeftOf?:React.RefObject<React.ComponentRef<typeof View>|null>;refreshRef?:React.RefObject<(()=>void)|null>;refreshAfterRotation?:boolean}) {
  const origin=useContext(WindowOriginContext);
  const wrapper = useRef<React.ComponentRef<typeof View>>(null), [size, setSize] = useState({width:0,height:0}), [offset, setOffset] = useState({x:0,y:0}), [capsule, setCapsule] = useState<Rect | null>(null);
  const dimensions = useWindowDimensions(),offsetRef=useRef(offset),measurementRevision=useRef(0);offsetRef.current=offset;
  useEffect(() => {
    let active = true,revision=0;
    const refresh=()=>{const current=++revision;const update=(value:Rect)=>{if(active&&current===revision)setCapsule(value);};try{update(jssdk.getMenuButtonBoundingClientRect());void jssdk.getMenuButtonBoundingClientRectAsync().then(update).catch(()=>{});}catch{if(active&&current===revision)setCapsule(null);}};
    refresh();
    // 宿主胶囊会在方向动画后重新测量；窗口尺寸变化时立即读取可能仍是旧矩形。
    const timers=refreshAfterRotation?[150,600,1500].map(delay=>setTimeout(refresh,delay)):[];
    return () => {active=false;timers.forEach(clearTimeout);};
  }, [dimensions.width, dimensions.height, dimensions.scale,refreshAfterRotation]);
  const measure = useCallback(() => {
    const revision=++measurementRevision.current;
    wrapper.current?.measureInWindow((x,y) => {
      if(revision!==measurementRevision.current)return;
      const element=origin?measuredRectInWindow({x:x-offsetRef.current.x,y},size,origin):null;
      const apply=(leftLimit?:number)=>{if(revision!==measurementRevision.current)return;const next=element?capsulePlacement(element,capsule,leftLimit):{x:0,y:0};setOffset(old=>old.x===next.x&&old.y===next.y?old:next);};
      if(element&&avoidLeftOf?.current&&origin){avoidLeftOf.current.measureInWindow((left,_top,width)=>{apply(Number.isFinite(left)&&Number.isFinite(width)&&width>0?left-origin.x+width+8:undefined);});}else apply();
    });
  }, [capsule,size,origin,avoidLeftOf]);
  useEffect(() => { measure(); }, [measure]);
  useEffect(()=>{if(!refreshRef)return;refreshRef.current=measure;return()=>{if(refreshRef.current===measure)refreshRef.current=null;};},[measure,refreshRef]);
  const onLayout = (e: LayoutChangeEvent) => { const {width,height} = e.nativeEvent.layout; setSize(old => old.width === width && old.height === height ? old : {width,height}); };
  return <View ref={wrapper} collapsable={false} style={{alignSelf:'flex-start', flexShrink:1, left:offset.x, paddingTop:offset.y}} onLayout={measure}><View onLayout={onLayout}>{children}</View></View>;
}
