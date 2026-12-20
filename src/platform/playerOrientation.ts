type OrientationModule={
 lockToLandscapeLeft:()=>void;
 lockToPortrait:()=>void;
 lockToAllOrientationsButUpsideDown:()=>void;
 unlockAllOrientations:()=>void;
 addLockListener:(listener:(orientation:string)=>void)=>void;
 removeLockListener:(listener:(orientation:string)=>void)=>void;
};
type Mode='auto'|'portrait'|'landscape';

/** 播放器方向与小窗、后台及手动切换共用同一生命周期。 */
export class PlayerOrientation {
 private module:OrientationModule|null=null;
 private mode:Mode='auto';
 private active=false;
 private owns=false;
 private expected:string[]=[];
 private restorePending=false;
 private duplicatePortraitUntil=0;
 private readonly onLock=(value:string)=>{
  // suspend 的竖屏请求在原生主队列异步执行，恢复监听后可能才送达。
  // 自动旋转的确认也是 PORTRAIT，允许短时间内出现一次相同确认。
  if(this.restorePending){
   this.restorePending=false;
   if(value==='PORTRAIT'){
    if(this.expected[0]==='PORTRAIT'){this.expected.shift();this.duplicatePortraitUntil=Date.now()+1000;}
    return;
   }
  }
  const duplicate=this.duplicatePortraitUntil>Date.now()&&value==='PORTRAIT'&&this.expected[0]!=='PORTRAIT';
  this.duplicatePortraitUntil=0;
  if(duplicate)return;
  // 原生事件不含调用者标识：匹配自己排队的请求，其余变更停止恢复。
  if(this.expected[0]===value){this.expected.shift();return;}
  this.expected=[];this.owns=false;
 };
 constructor(private readonly load:()=>OrientationModule=()=>require('react-native-orientation-locker').default,private readonly platform:'ios'|'android'='ios'){}
 start(){this.mode='auto';this.resume();}
 resume(){
  if(this.active)return;
  const module=this.load();module.addLockListener(this.onLock);this.module=module;this.active=true;
  try{this.apply(this.mode);}catch(error){this.active=false;this.owns=false;this.disposeListener();throw error;}
 }
 toggle(landscape:boolean){
  if(!this.active)this.resume();
  this.apply(landscape?'portrait':'landscape');
 }
 private apply(mode:Mode){
  const module=this.module;if(!module)return;
  const event=mode==='auto'?(this.platform==='android'?'UNKNOWN':'PORTRAIT'):mode==='portrait'?'PORTRAIT':'LANDSCAPE-LEFT';
  const previouslyOwned=this.owns;this.expected.push(event);this.owns=true;
  try{if(mode==='auto'){if(this.platform==='android')module.unlockAllOrientations();else module.lockToAllOrientationsButUpsideDown();}else if(mode==='portrait')module.lockToPortrait();else module.lockToLandscapeLeft();this.mode=mode;}
  catch(error){this.expected.pop();this.owns=previouslyOwned;throw error;}
 }
 suspend(){
  const module=this.module,restore=this.owns;
  this.active=false;this.owns=false;this.expected=[];this.duplicatePortraitUntil=0;this.disposeListener();
  if(restore&&module){this.restorePending=true;try{module.lockToPortrait();}catch(error){this.restorePending=false;throw error;}}
 }
 exit(){this.suspend();this.mode='auto';}
 private disposeListener(){const module=this.module;this.module=null;module?.removeLockListener(this.onLock);}
}
