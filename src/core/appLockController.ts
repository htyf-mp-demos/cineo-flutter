import {AppLockService,type GraceMinutes,type PinResult} from './appLock.ts';

export interface AppLockState {initialized:boolean;hasPin:boolean;enabled:boolean;locked:boolean;transitioning:boolean;busy:boolean;graceMinutes:GraceMinutes;unavailable:boolean}
/** 串行化设置、验证与生命周期；任何安全存储异常都不放行已保护的内容。 */
export class AppLockController {
 private state:AppLockState={initialized:false,hasPin:false,enabled:false,locked:true,transitioning:true,busy:false,graceMinutes:30,unavailable:false};
 private listeners=new Set<()=>void>();private tail:Promise<void>=Promise.resolve();private foreground=true;private lifecycleRevision=0;private validatedRevision=-1;
 constructor(private readonly service:AppLockService){}
 snapshot=():AppLockState=>this.state;
 subscribe=(listener:()=>void):(()=>void)=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
 private update(patch:Partial<AppLockState>):void {this.state={...this.state,...patch};this.listeners.forEach(listener=>listener());}
 private run<T>(action:()=>Promise<T>):Promise<T>{const task=this.tail.then(action);this.tail=task.then(()=>{},()=>{});return task;}
 private async refresh():Promise<void>{const enabled=this.service.isEnabled(),graceMinutes=this.service.getGracePeriod(),hasPin=await this.service.hasPin();this.update({initialized:true,enabled,hasPin,graceMinutes,locked:!this.foreground||this.validatedRevision!==this.lifecycleRevision||this.service.isLocked,transitioning:!this.foreground||this.validatedRevision!==this.lifecycleRevision,unavailable:false});}
 private fail():void{this.update({initialized:true,locked:true,unavailable:true});}
 initialize():Promise<void>{const revision=this.lifecycleRevision;return this.run(async()=>{try{await this.service.restoreSession();if(this.lifecycleRevision===revision)this.validatedRevision=revision;await this.refresh();}catch(error){this.fail();throw error;}});}
 background():Promise<void>{this.lifecycleRevision++;this.foreground=false;this.update({locked:true,transitioning:true});return this.run(async()=>{try{await this.service.handleBackground();await this.refresh();}catch(error){this.fail();throw error;}});}
 resume():Promise<void>{const revision=++this.lifecycleRevision;this.foreground=true;this.update({locked:true,transitioning:true});return this.run(async()=>{try{await this.service.handleResume();if(this.lifecycleRevision===revision)this.validatedRevision=revision;await this.refresh();}catch(error){this.fail();throw error;}});}
 private operation<T>(action:()=>Promise<T>):Promise<T>{return this.run(async()=>{this.update({busy:true});try{const result=await action();await this.refresh();return result;}catch(error){this.fail();throw error;}finally{this.update({busy:false});}});}
 setupPin(pin:string):Promise<void>{return this.operation(()=>this.service.setupPin(pin));}
 verifyPin(pin:string):Promise<PinResult>{return this.operation(()=>this.service.verifyPin(pin));}
 setEnabled(enabled:boolean):Promise<void>{return this.operation(()=>this.service.setEnabled(enabled));}
 setGracePeriod(minutes:GraceMinutes):Promise<void>{return this.operation(()=>this.service.setGracePeriod(minutes));}
 lock():Promise<void>{return this.operation(()=>this.service.lock());}
}
