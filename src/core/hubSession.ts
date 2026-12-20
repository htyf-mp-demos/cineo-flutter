import {watchPlan,posterCandidates} from './hubWatch.ts';
import type {DramaSettings} from './drama';
import type {SecureStorage} from './secureStorage';
import {HubSecureCredentials} from './hubCredentials.ts';
import {HubApi} from './hubApi.ts';
import {HubOutboxSender,HubOutboxStore,type HubRetryScheduler,type PushSummary} from './hubOutbox.ts';
import {HubPullEngine,HubRemoteStore,type PullResult} from './hubPull.ts';
import {HubLocalMaterializer} from './hubMaterializer.ts';
import {enqueueHubLocalChanges,rebuildHubLocalChanges,type HubLocalData} from './hubLocalChanges.ts';
import {HubTriggerCoordinator,type HubTriggerScheduler} from './hubTriggerCoordinator.ts';
import {hubMediaKey,hubSourceKey,normalizeProgressPushInterval,type SyncEnvelope} from './hubSync.ts';
import type {SourceStore,KeyValueStore} from './sourceStore';
import type {MediaStore,WatchProgress} from './mediaStore';
import type {Media} from './macCms';

const INTERVAL_KEY='hub.progress.interval.v1';
export interface HubStatus {bound:boolean;hubUrl:string|null;revoked:boolean;resyncPending:boolean;staleOutboxCount:number;lastError:string;cursor:number;generation:number}
/** Bind/unbind, pull, push and retries all pass through one serial session gate. */
export class HubSession {
 private readonly credentials:HubSecureCredentials;private readonly api:HubApi;private readonly outbox:HubOutboxStore;private readonly remote:HubRemoteStore;private readonly puller:HubPullEngine;
 private sender?:HubOutboxSender;private triggers?:HubTriggerCoordinator;private tail:Promise<void>=Promise.resolve();private sessionEpoch=0;private operationEpoch=0;private closed=false;
 constructor(secure:SecureStorage,private readonly storage:KeyValueStore,private readonly sources:SourceStore,private readonly media:MediaStore,private readonly sha256:(value:string)=>string,fetcher:typeof fetch=fetch,private readonly now:()=>number=Date.now,private readonly retryScheduler?:HubRetryScheduler,private readonly triggerScheduler?:HubTriggerScheduler,private readonly drama?:DramaSettings){
  this.credentials=new HubSecureCredentials(secure);this.api=new HubApi({hubUrl:()=>this.credentials.hubUrl(),token:()=>this.credentials.token(),save:async value=>{if(!this.current(this.operationEpoch))throw new Error('Hub 绑定状态已变化');await this.credentials.save(value);}},fetcher);this.outbox=new HubOutboxStore(storage);this.remote=new HubRemoteStore(storage);
  this.puller=new HubPullEngine(this.remote,this.outbox,this.api,()=>this.credentials.isBound(),new HubLocalMaterializer(sources,media,sha256,()=>this.drama?.client?.baseUrl,()=>this.outbox.snapshot().pending.filter(r=>['progress','history'].includes(r.item.entity)).map(r=>r.item.key.split(':').slice(0,2).join(':'))),async settings=>{
   if('huangguo' in settings&&this.drama){
    try{await this.drama.applyCloud(settings.huangguo);}catch{/* 无效红果配置不能中断其他同步项。 */}
    this.media.applyHubMedia(this.remote.snapshot().records,this.sources.list(),this.sha256,this.drama.client?.baseUrl);
   }
   await this.credentials.applyCloudSettings(settings);
  },()=>this.operationEpoch===this.sessionEpoch&&!this.closed);
 }
 private run<T>(operation:()=>Promise<T>):Promise<T>{const task=this.tail.then(operation);this.tail=task.then(()=>{},()=>{});return task;}
 private local():HubLocalData{return {dramaBase:this.drama?.client?.baseUrl,sources:this.sources.list(),favorites:this.media.favoriteRecords(),progress:this.media.history()};}
 private current(epoch:number):boolean{return !this.closed&&epoch===this.sessionEpoch;}
 private activate(epoch:number):void {
  this.triggers?.cancel();this.sender?.dispose();
  const dispatch=(operation:()=>Promise<void>)=>this.run(async()=>{if(this.current(epoch))await operation();});
  this.sender=new HubOutboxSender(this.outbox,this.api,()=>this.credentials.isBound(),this.retryScheduler,dispatch,pending=>watchPlan(this.local(),this.sha256,pending).safe);
  this.triggers=new HubTriggerCoordinator({dispatch,intervalSeconds:()=>this.progressInterval(),pushOutbox:async()=>{await this.sender?.push('retry');},pushFavorite:(media,value)=>this.sendFavorite(epoch,media,value),pushProgress:(media,value)=>this.sendProgress(epoch,media,value)},this.triggerScheduler);
 }
 private interval():number {const value=this.storage.getString(INTERVAL_KEY);return normalizeProgressPushInterval(value===undefined?undefined:Number(value));}
 progressInterval():number{return this.interval();}
 setProgressInterval(seconds:number):void {const value=normalizeProgressPushInterval(seconds);this.storage.set(INTERVAL_KEY,String(value));this.triggers?.updateInterval(value);}
 async status():Promise<HubStatus>{return this.run(async()=>{const queue=this.outbox.snapshot(),remote=this.remote.snapshot();return {bound:await this.credentials.isBound(),hubUrl:await this.credentials.hubUrl(),revoked:queue.revoked,resyncPending:queue.resyncPending||queue.rebuildInProgress,staleOutboxCount:queue.resyncPending?queue.pending.length:0,lastError:queue.lastError,cursor:remote.cursor,generation:remote.generation};});}
 /** Return null for an unbound phone, and an empty list for a bound phone with no sessions. */
 inputSessions(){const epoch=this.sessionEpoch;return this.run(async()=>this.current(epoch)&&await this.credentials.isBound()&&this.current(epoch)?this.api.inputSessions():null);}
 submitInput(id:string,text:string){const epoch=this.sessionEpoch;return this.run(async()=>{if(!this.current(epoch)||!await this.credentials.isBound()||!this.current(epoch))throw Error('设备尚未绑定');await this.api.submitInput(id,text);});}
 saveHubUrl(value:string):Promise<void>{return this.run(()=>this.credentials.saveHubUrl(value));}
 private readonly launchListeners=new Set<()=>void>();
 /** 启动拉取落库后通知前台首页重读快照。失焦时调用返回的注销函数。 */
 onLaunchPull(listener:()=>void):()=>void {
  this.launchListeners.add(listener);
  return ()=>{this.launchListeners.delete(listener);};
 }
 /** 启动只拉取。后续设置请求失败时本地记录可能已更新，仍通知同一绑定的页面。 */
 start():Promise<void>{
  const epoch=this.sessionEpoch;
  return this.run(async()=>{
   this.closed=false;
   await this.drama?.refresh();
   if(!this.current(epoch)||!await this.credentials.isBound()||!this.current(epoch))return;
   this.activate(epoch);
   this.operationEpoch=epoch;
   try{await this.puller.pull('launch_pull');}
   finally{
    if(this.current(epoch))for(const listener of this.launchListeners)listener();
   }
  });
 }
 bind(hubUrl:string,pin:string,deviceName='Cineo Flutter'):Promise<void>{
  const epoch=this.sessionEpoch;
  return this.run(async()=>{if(!this.current(epoch))throw new Error('Hub 绑定状态已变化');if(await this.credentials.isBound())throw new Error('请先解除现有绑定');if(!this.current(epoch))throw new Error('Hub 绑定状态已变化');await this.credentials.clearCloudSettings();await this.drama?.applyCloud(null);if(!this.current(epoch))throw new Error('Hub 绑定状态已变化');this.operationEpoch=epoch;await this.api.bind(hubUrl,pin,deviceName);if(!this.current(epoch))return;
   try{this.outbox.clear();this.remote.clear();enqueueHubLocalChanges(this.outbox,this.local(),this.sha256,this.now());}catch(error){await this.credentials.clear();throw error;}
   if(!this.current(epoch))return;this.activate(epoch);this.operationEpoch=epoch;await this.puller.pull('launch_pull');
  });
 }
 /** Invalidate timers immediately; clearing credentials waits for the current operation. */
 unbind():Promise<void>{
  ++this.sessionEpoch;this.triggers?.cancel();this.sender?.dispose();this.triggers=undefined;this.sender=undefined;
  return this.run(async()=>{this.triggers?.cancel();this.sender?.dispose();this.triggers=undefined;this.sender=undefined;let firstError:unknown;for(const action of [()=>this.credentials.clear(),()=>this.credentials.clearCloudSettings(),()=>this.drama?.applyCloud(null)])try{await action();}catch(error){firstError??=error;}
   try{this.outbox.clear();this.remote.clear();}catch(error){firstError??=error;}if(firstError)throw firstError;
  });
 }
 pullNow():Promise<PullResult>{const epoch=this.sessionEpoch;return this.run(async()=>{if(!this.current(epoch))throw new Error('Hub 绑定状态已变化');this.operationEpoch=epoch;return this.puller.pull('manual_pull');});}
 pushAll(onProgress?:(completed:number,total:number)=>void):Promise<PushSummary>{const epoch=this.sessionEpoch;return this.run(async()=>{if(!this.current(epoch)||!await this.credentials.isBound()||!this.current(epoch))throw new Error('设备尚未绑定');enqueueHubLocalChanges(this.outbox,this.local(),this.sha256,this.now());if(!this.sender)this.activate(epoch);const summary=await this.sender!.push('full_push',onProgress);
   if(!summary.blocked&&this.current(epoch))await this.fillPosters(epoch);
   return summary;});}
 syncNow():Promise<PullResult>{const epoch=this.sessionEpoch;return this.run(async()=>{if(!this.current(epoch)||!await this.credentials.isBound()||!this.current(epoch))throw new Error('设备尚未绑定');if(!this.sender)this.activate(epoch);await this.sender!.push('full_push');if(!this.current(epoch))throw new Error('Hub 绑定状态已变化');this.operationEpoch=epoch;return this.puller.pull('manual_pull');});}
 resolveResync():Promise<boolean>{const epoch=this.sessionEpoch;return this.run(async()=>{if(!this.current(epoch)||!await this.credentials.isBound()||!this.current(epoch))throw new Error('设备尚未绑定');return rebuildHubLocalChanges(this.outbox,this.local(),this.sha256,this.now());});}
 favoriteChanged(media:Media,value:boolean):void {this.triggers?.favoriteChanged(media,value);}
 trackProgress(media:Media,progress:WatchProgress):void {this.triggers?.trackProgress(media,progress);}
 async flushProgress(media:Media,progress:WatchProgress):Promise<void>{await this.triggers?.flushProgress(media,progress);}
 onBackground():void {this.triggers?.onLifecycleBackgrounded();}
 onResume():void {this.triggers?.onLifecycleResumed();}
 /** Conflict confirmation is pinned to queue revisions, never just a record key. */
 conflictSnapshot(){
  const pending=this.outbox.snapshot().pending;
  const {conflict}=watchPlan(this.local(),this.sha256,pending.map(r=>r.item));
  return pending.filter(r=>conflict(r.item)).map(r=>r.revision);
 }
 clearConflictOutbox(ids:number[]){
  return this.run(()=>{const {conflict}=watchPlan(this.local(),this.sha256,this.outbox.snapshot().pending.map(r=>r.item));return Promise.resolve(this.outbox.removeConflicts(ids,conflict));});
 }
 private async fillPosters(epoch:number){
  const collect=()=>posterCandidates(this.local(),this.media.snapshots(),this.remote.snapshot().records,this.outbox.snapshot().pending.map(row=>row.item),this.sha256);
  const initial=collect();
  for(let i=0;i<initial.length&&this.current(epoch);i+=100){
   const live=new Set(collect().map(item=>JSON.stringify(item)));
   const batch=initial.slice(i,i+100).filter(row=>live.has(JSON.stringify(row)));
   if(!batch.length)continue;
   const {updated}=await this.api.fillPosters(batch);
   if(typeof updated!=='number'||!Number.isInteger(updated)||updated<0||updated>batch.length)throw Error('封面补全响应无效');
  }
 }
 private key(media:Media):string|undefined {
  const base=media.id.startsWith('huangguo:')?this.drama?.client?.baseUrl:this.sources.list().find(s=>s.id===media.sourceId)?.baseUrl;
  if(!base||!media.remoteId)return;
  try{return hubMediaKey(hubSourceKey(base,this.sha256),media.remoteId);}catch{return;}
 }
 /** Local deletion precedes the network operation. Only the season history gets a tombstone. */
 removeSeason(media:Media){
  const epoch=this.sessionEpoch,updatedAt=this.now();
  this.media.removeSeason(media.id,updatedAt);
  const key=this.key(media);
  return this.run(async()=>{
   if(!key||!await this.credentials.isBound()||!this.current(epoch))return;
   this.outbox.enqueue({entity:'history',key,updatedAt,deleted:true,payload:null,deviceId:''});
   await this.sender?.pushSingle('history',key,'manual_history_delete');
  });
 }
 private async sendFavorite(epoch:number,media:Media,value:boolean):Promise<void>{if(!await this.credentials.isBound()||!this.current(epoch))return;const key=this.key(media);if(!key)return;const updatedAt=this.now(),item:SyncEnvelope={entity:'favorite',key,updatedAt,deleted:!value,payload:value?{title:media.title,category:media.category,video:{posterUrl:media.posterUrl??'',...(media.id.startsWith('huangguo:')?{sourceId:'huangguo',remoteId:media.remoteId,title:media.title,sourceName:'红果短剧',category:'短剧'}:{})},added_at:updatedAt}:null,deviceId:''};this.outbox.enqueue(item);await this.sender?.pushSingle('favorite',key,'auto_favorite');}
 private async sendProgress(epoch:number,media:Media,progress:WatchProgress){
  if(!await this.credentials.isBound()||!this.current(epoch))return;
  const pending=this.outbox.snapshot().pending.map(r=>r.item),local=this.local();
  const item=watchPlan(local,this.sha256,pending).items.find(i=>i.entity==='progress'&&i.updatedAt===progress.updatedAt&&(i.payload?.video as Media)?.id===media.id&&i.payload?.position_ms===progress.positionMs&&i.payload?.line_name===(progress.lineName??'')&&i.payload?.episode_index===(progress.episodeNumber??1)-1);
  if(!item)return;
  this.outbox.enqueue(item);await this.sender?.pushSingle('progress',item.key,'auto_progress');
 }
 shutdown():Promise<void>{this.sender?.dispose();this.triggers?.dispose();return this.run(async()=>{this.closed=true;this.triggers?.cancel();this.sender?.dispose();this.triggers=undefined;this.sender=undefined;});}
}
