import React,{useEffect,useRef,useState} from 'react';
import {Animated,Easing,I18nManager,StyleSheet,View} from 'react-native';

// 采样 Flutter 3.13.9 的四条曲线，两个色带在 1800 ms 内各自伸缩和移动。
const duration=1800;
const stops=Array.from(new Set([...Array.from({length:361},(_,index)=>index/360),333/duration,750/duration,1000/duration,1083/duration,1267/duration,1567/duration])).sort((a,b)=>a-b);
function curve(start:number,end:number,x1:number,y1:number,x2:number,y2:number){
 const easing=Easing.bezier(x1,y1,x2,y2);
 return stops.map(value=>easing(Math.max(0,Math.min(1,(value-start/duration)/((end-start)/duration)))));
}
const head1=curve(0,750,.2,0,.8,1),tail1=curve(333,1083,.4,0,1,1),head2=curve(1000,1567,0,0,.65,1),tail2=curve(1267,1800,.1,0,.45,1);

/** 还原源应用的双段线形加载动画；退出时停止。 */
export function IndeterminateLine({label,height=2,backgroundColor='#323236'}:{label:string;height?:number;backgroundColor?:string}) {
 const value=useRef(new Animated.Value(0)).current,[width,setWidth]=useState(0);
 const ready=width>0;
 useEffect(()=>{
  if(!ready)return;
  const animation=Animated.loop(Animated.timing(value,{toValue:1,duration,easing:Easing.linear,useNativeDriver:true}));
  animation.start();
  return()=>animation.stop();
 },[value,ready]);
 const bar=(headValues:number[],tailValues:number[])=>{
  const head=value.interpolate({inputRange:stops,outputRange:headValues}),tail=value.interpolate({inputRange:stops,outputRange:tailValues});
  const center=Animated.subtract(Animated.multiply(Animated.add(head,tail),width/2),width/2);
  return {width,height,transform:[{translateX:I18nManager.isRTL?Animated.multiply(center,-1):center},{scaleX:Animated.subtract(head,tail)}]};
 };
 return <View accessible accessibilityRole="progressbar" accessibilityLabel={label} onLayout={event=>setWidth(event.nativeEvent.layout.width)} style={[styles.track,{height,backgroundColor}]}>{ready&&<><Animated.View testID="indeterminate-line-first" style={[styles.fill,bar(head1,tail1)]}/><Animated.View testID="indeterminate-line-second" style={[styles.fill,bar(head2,tail2)]}/></>}</View>;
}
const styles=StyleSheet.create({track:{overflow:'hidden'},fill:{position:'absolute',backgroundColor:'#FFA13A'}});
