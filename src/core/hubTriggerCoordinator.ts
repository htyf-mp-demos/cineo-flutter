import type {Media} from './macCms';
import type {WatchProgress} from './mediaStore';
import {normalizeProgressPushInterval} from './hubSync.ts';

type Timer = ReturnType<typeof setTimeout>;
export interface HubTriggerScheduler {
  now(): number;
  once(delayMs:number, callback:()=>void): Timer;
  periodic(delayMs:number, callback:()=>void): Timer;
  cancel(timer:Timer): void;
}
const defaultScheduler:HubTriggerScheduler = {
  now:()=>Date.now(), once:(delay,callback)=>setTimeout(callback,delay),
  periodic:(delay,callback)=>setInterval(callback,delay), cancel:timer=>{clearTimeout(timer);clearInterval(timer);},
};
export interface HubTriggerActions {
  pushFavorite(media:Media,favorite:boolean):Promise<void>;
  pushProgress(media:Media,progress:WatchProgress):Promise<void>;
  pushOutbox():Promise<void>;
  intervalSeconds():number;
  dispatch?(operation:()=>Promise<void>):Promise<void>;
}
/** Trigger policy only. No sync is started until a secure, functioning engine supplies the actions. */
export class HubTriggerCoordinator {
  private readonly favorites = new Map<string,{media:Media;favorite:boolean;timer:Timer}>();
  private readonly positions = new Map<string,number>();
  private current?:{key:string;media:Media;progress:WatchProgress};
  private progressTimer?:Timer;
  private lastPushAt?:number;
  private intervalOverride?:number;
  private disposed=false;
  constructor(private readonly actions:HubTriggerActions,private readonly scheduler:HubTriggerScheduler=defaultScheduler,
    private readonly checkEveryMs=1000,private readonly favoriteDebounceMs=2000) {}
  updateInterval(seconds:number):void {this.intervalOverride=normalizeProgressPushInterval(seconds);}
  favoriteChanged(media:Media,favorite:boolean):void {
    if(this.disposed)return;
    const old=this.favorites.get(media.id);if(old)this.scheduler.cancel(old.timer);
    const timer=this.scheduler.once(this.favoriteDebounceMs,()=>this.flushFavorite(media.id));
    this.favorites.set(media.id,{media,favorite,timer});
  }
  onLifecycleResumed():void {/* Pulling is limited to launch and explicit user requests. */}
  onLifecycleBackgrounded():void {if(!this.disposed&&this.current)void this.flushProgress(this.current.media,this.current.progress).catch(()=>{});}
  trackProgress(media:Media,progress:WatchProgress):void {
    if(this.disposed)return;
    this.current={key:this.progressKey(media,progress),media,progress};
    this.lastPushAt ??= this.scheduler.now();
    this.progressTimer ??= this.scheduler.periodic(this.checkEveryMs,()=>this.checkProgress());
  }
  async flushProgress(media:Media,progress:WatchProgress):Promise<void> {
    if(this.disposed)return;
    const key=this.progressKey(media,progress);if(this.positions.get(key)===progress.positionMs)return;
    this.current={key,media,progress};this.positions.set(key,progress.positionMs);this.lastPushAt=this.scheduler.now();
    await this.dispatch(()=>this.actions.pushProgress(media,progress));
  }
  /** 解绑时丢弃尚未发送的旧会话事件；普通释放仍按源行为刷新收藏。 */
  cancel():void {
    if(this.disposed)return;this.disposed=true;
    for(const item of this.favorites.values())this.scheduler.cancel(item.timer);
    this.favorites.clear();if(this.progressTimer!==undefined)this.scheduler.cancel(this.progressTimer);
  }
  dispose():void {
    if(this.disposed)return;this.disposed=true;
    for(const [key,item] of this.favorites){this.scheduler.cancel(item.timer);this.flushFavorite(key);}
    if(this.progressTimer!==undefined)this.scheduler.cancel(this.progressTimer);
  }
  private checkProgress():void {
    const item=this.current;if(this.disposed||!item)return;
    const interval=this.intervalOverride??normalizeProgressPushInterval(this.actions.intervalSeconds());
    if(this.lastPushAt!==undefined&&this.scheduler.now()-this.lastPushAt<interval*1000)return;
    if(this.positions.get(item.key)===item.progress.positionMs)return;
    this.positions.set(item.key,item.progress.positionMs);this.lastPushAt=this.scheduler.now();
    void this.dispatch(()=>this.actions.pushProgress(item.media,item.progress)).catch(()=>{});
  }
  private flushFavorite(key:string):void {
    const pending=this.favorites.get(key);if(!pending)return;this.favorites.delete(key);
    void this.dispatch(()=>this.actions.pushFavorite(pending.media,pending.favorite)).catch(()=>{});
  }
  private dispatch(operation:()=>Promise<void>):Promise<void> {
    try{return this.actions.dispatch?this.actions.dispatch(operation):operation();}catch(error){return Promise.reject(error);}
  }
  private progressKey(media:Media,progress:WatchProgress):string {return `${media.id}:${progress.episodeId??''}`;}
}
