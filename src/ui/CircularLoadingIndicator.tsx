import React,{useEffect,useRef} from 'react';
import {Animated,Easing,type StyleProp,type ViewStyle} from 'react-native';
import Svg,{Circle} from 'react-native-svg';

// Flutter 3.13 的头尾曲线使用 fastOutSlowIn，采样后在 Animated 中运行。
const easing=Easing.bezier(.4,0,.2,1),samples=Array.from({length:21},(_,i)=>i/20),phaseInput=samples.map(value=>value/2).concat(samples.slice(1).map(value=>.5+value/2));
const headOutput=samples.map(easing).concat(samples.slice(1).map(()=>1));
const tailOutput=samples.map(()=>0).concat(samples.slice(1).map(easing));
const AnimatedCircle=Animated.createAnimatedComponent(Circle);

/** 按源应用的圆弧尺寸、线宽及独立伸缩和旋转周期显示加载状态。 */
export function CircularLoadingIndicator({size=36,strokeWidth=4,color='#FFA13A',style,testID}:{size?:number;strokeWidth?:number;color?:string;style?:StyleProp<ViewStyle>;testID?:string}){
 const phase=useRef(new Animated.Value(0)).current,rotation=useRef(new Animated.Value(0)).current;
 useEffect(()=>{const path=Animated.loop(Animated.timing(phase,{toValue:1,duration:1333,easing:Easing.linear,useNativeDriver:false})),turn=Animated.loop(Animated.timing(rotation,{toValue:1,duration:2222,easing:Easing.linear,useNativeDriver:true}));path.start();turn.start();return()=>{path.stop();turn.stop();};},[phase,rotation]);
 const radius=size/2,circumference=2*Math.PI*radius,tail=phase.interpolate({inputRange:phaseInput,outputRange:tailOutput});
 const sweep=phase.interpolate({inputRange:phaseInput,outputRange:headOutput.map((head,index)=>Math.max((head-tailOutput[index])*.75*circumference,radius*.001))});
 const dashOffset=Animated.subtract(circumference,sweep);
 // 两层二维旋转相加等价于原角度；独立转动可由原生驱动，弧长仍由 JS 驱动 SVG。
 const phaseAngle=Animated.add(Animated.multiply(tail,270),Animated.multiply(phase,90));
 const phaseRotate=phaseAngle.interpolate({inputRange:[0,360],outputRange:['0deg','360deg']});
 const rotate=rotation.interpolate({inputRange:[0,1],outputRange:['0deg','360deg']});
 return <Animated.View testID={testID} style={[{width:size,height:size,alignSelf:'center'},style,{transform:[{rotate}]}]}><Animated.View style={{width:size,height:size,transform:[{rotate:phaseRotate}]}}><Svg width={size+2*strokeWidth} height={size+2*strokeWidth} viewBox={`${-strokeWidth} ${-strokeWidth} ${size+2*strokeWidth} ${size+2*strokeWidth}`} style={{position:'absolute',left:-strokeWidth,top:-strokeWidth}}><AnimatedCircle cx={radius} cy={radius} r={radius} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="square" strokeDasharray={`${circumference} ${circumference}`} strokeDashoffset={dashOffset} rotation={-90} origin={`${radius}, ${radius}`}/></Svg></Animated.View></Animated.View>;
}
