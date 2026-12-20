import React,{createContext,useCallback,useContext,useMemo,useRef,useState} from 'react';
import {PanResponder,StyleSheet,View} from 'react-native';
import type {GestureResponderEvent} from 'react-native';
import type {StackScreenProps} from '@react-navigation/stack';
import type {Routes} from './Sources';
import {MiniPlayerOverlayContext} from './MiniPlayerOverlay';
import {maximizeMiniPlayer,miniPlayerLayout,resizeMiniPlayer,type MiniLayout,type Point} from './miniPlayerGeometry';

type Props=StackScreenProps<Routes,'Player'>;
type Session={id:string;props:Props;mode:'full'|'mini'};
type Host={attach:(props:Props)=>void;detach:(id:string)=>void;minimize:()=>void;restore:()=>void;close:()=>void;maximize:()=>void;setAspectRatio:(ratio:number)=>void};
const Context=createContext<Host|null>(null);
export const usePlayerHost=()=>useContext(Context);
function touchMetrics(event:GestureResponderEvent):{count:number;focal:Point;distance:number}|null {
 const touches=event.nativeEvent.touches;if(!touches.length)return null;
 const a=touches[0],b=touches[1];return {count:b?2:1,focal:b?{x:(a.pageX+b.pageX)/2,y:(a.pageY+b.pageY)/2}:{x:a.pageX,y:a.pageY},distance:b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0};
}
/** 播放器一直由根节点承载；切换浮窗只改变容器尺寸，不重新创建视频。 */
export function PlayerHost({children,renderPlayer,topInset=0}:{children:React.ReactNode;renderPlayer:(props:Props,mini:boolean,host:Host)=>React.ReactNode;topInset?:number}){
 const [session,setSession]=useState<Session|null>(null),current=useRef<Session|null>(null);
 const [overlay,setOverlay]=useState<React.ReactNode>(null);
 const [viewport,setViewport]=useState({width:0,height:0}),[aspect,setAspect]=useState(16/9),[scale,setScale]=useState(1),[offset,setOffset]=useState<Point|null>(null);
 const viewportRef=useRef(viewport),aspectRef=useRef(aspect),layoutRef=useRef<MiniLayout>(miniPlayerLayout(viewport,aspect,scale));
 const gesture=useRef<{count:number;focal:Point;distance:number;layout:MiniLayout}|null>(null);
 const update=useCallback((next:Session|null)=>{current.current=next;setSession(next);},[]);
 const attach=useCallback((props:Props)=>{const prior=current.current;const resume=props.route.params.resumeSessionId;if(prior&&prior.id===resume){update({...prior,props,mode:'full'});}else{update({id:props.route.key,props,mode:'full'});setOffset(null);setScale(1);setAspect(16/9);}},[update]);
 const detach=useCallback((id:string)=>{const value=current.current;if(value&&value.props.route.key===id&&value.mode==='full')update(null);},[update]);
 const minimize=useCallback(()=>{const value=current.current;if(!value)return;setOffset(null);setScale(1);update({...value,mode:'mini'});value.props.navigation.goBack();},[update]);
 const restore=useCallback(()=>{const value=current.current;if(!value)return;value.props.navigation.navigate('Player',{...value.props.route.params,resumeSessionId:value.id});},[]);
 const close=useCallback(()=>update(null),[update]);
 const applyLayout=useCallback((next:MiniLayout)=>{layoutRef.current=next;setOffset({x:next.x,y:next.y});setScale(next.scale);},[]);
 const maximize=useCallback(()=>applyLayout(maximizeMiniPlayer(viewportRef.current,aspectRef.current,layoutRef.current)),[applyLayout]);
 const setAspectRatio=useCallback((ratio:number)=>{if(Number.isFinite(ratio)&&ratio>0)setAspect(ratio);},[]);
 const host=useMemo(()=>({attach,detach,minimize,restore,close,maximize,setAspectRatio}),[attach,detach,minimize,restore,close,maximize,setAspectRatio]);
 viewportRef.current=viewport;aspectRef.current=aspect;const layout=miniPlayerLayout(viewport,aspect,scale,offset);layoutRef.current=layout;
 const pan=useMemo(()=>PanResponder.create({
  onMoveShouldSetPanResponderCapture:(event,state)=>event.nativeEvent.touches.length>1||Math.abs(state.dx)>6||Math.abs(state.dy)>6,
  onMoveShouldSetPanResponder:(event,state)=>event.nativeEvent.touches.length>1||Math.abs(state.dx)>6||Math.abs(state.dy)>6,
  onPanResponderGrant:event=>{const metrics=touchMetrics(event);gesture.current=metrics?{...metrics,layout:layoutRef.current}:null;},
  onPanResponderMove:event=>{const metrics=touchMetrics(event);if(!metrics)return;const start=gesture.current;if(!start||start.count!==metrics.count){gesture.current={...metrics,layout:layoutRef.current};return;}const factor=metrics.count===2&&start.distance>0?metrics.distance/start.distance:1;applyLayout(resizeMiniPlayer(viewportRef.current,aspectRef.current,start.layout,start.focal,metrics.focal,factor));},
  onPanResponderRelease:()=>{gesture.current=null;},onPanResponderTerminate:()=>{gesture.current=null;},
 }),[applyLayout]);
 return <Context.Provider value={host}><MiniPlayerOverlayContext.Provider value={{layout,viewport,setOverlay}}><View style={styles.root}>{children}<View testID="player-host-root" pointerEvents="box-none" style={[StyleSheet.absoluteFill,{top:topInset}]} onLayout={e=>setViewport(e.nativeEvent.layout)}>{session&&<View pointerEvents="box-none" style={StyleSheet.absoluteFill}><View key={session.id} testID="player-host" style={session.mode==='full'?styles.full:[styles.mini,{left:layout.x,top:layout.y,width:layout.width,height:layout.height}]} {...(session.mode==='mini'?pan.panHandlers:{})}>{renderPlayer(session.props,session.mode==='mini',host)}</View></View>}{overlay}</View></View></MiniPlayerOverlayContext.Provider></Context.Provider>;
}
const styles=StyleSheet.create({root:{flex:1},full:{position:'absolute',top:0,right:0,bottom:0,left:0},mini:{position:'absolute',backgroundColor:'#000',borderRadius:12,overflow:'hidden',elevation:14,shadowColor:'#000',shadowOpacity:.5,shadowRadius:10}});
