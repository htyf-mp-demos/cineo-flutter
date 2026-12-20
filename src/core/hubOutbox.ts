import type {KeyValueStore} from './sourceStore';
import {envelopeFromJson,envelopeToJson,retryDelaySeconds,type SyncEnvelope} from './hubSync.ts';
import {HubApiError} from './hubApi.ts';

const STORE_KEY='hub.outbox.v1',MAX_ITEMS=500,MAX_BYTES=1024*1024;
const payloadFields:Record<string,ReadonlySet<string>>={
 site:new Set(['name','api','detail_url','enabled','is_adult','is_default','site_type','cover_mode','cache_ttl_seconds']),
 favorite:new Set(['title','category','added_at','video']),
 history:new Set(['title','category','line_name','episode_index','position_ms','duration_ms','video','source_api','source_key','cineo_index_base','cineo_media_kind','episode_title','episode_video_id']),
 progress:new Set(['title','category','line_name','episode_index','position_ms','duration_ms','video','source_api','source_key','cineo_index_base','cineo_media_kind','episode_title','episode_video_id']),
};
interface Pending {revision:number;item:SyncEnvelope}
export interface LocalMarker {key:string;value:string}
interface State {version:1;epoch:number;serial:number;nextRevision:number;pending:Pending[];markers:LocalMarker[];revoked:boolean;resyncPending:boolean;rebuildInProgress:boolean;lastError:string}
export interface QueueSnapshot {epoch:number;serial:number;pending:Pending[];markers:LocalMarker[];revoked:boolean;resyncPending:boolean;rebuildInProgress:boolean;lastError:string}
const initial=():State=>({version:1,epoch:0,serial:0,nextRevision:1,pending:[],markers:[],revoked:false,resyncPending:false,rebuildInProgress:false,lastError:''});
function validateItem(item:SyncEnvelope):SyncEnvelope {
 const fields=Object.prototype.hasOwnProperty.call(payloadFields,item.entity)?payloadFields[item.entity]:undefined;if(!fields||typeof item.key!=='string'||!item.key||!Number.isSafeInteger(item.updatedAt)||typeof item.deleted!=='boolean')throw new Error('Hub 待发送记录无效');
 if(item.payload!==null){if(typeof item.payload!=='object'||Array.isArray(item.payload))throw new Error('Hub 待发送记录无效');for(const [key,value] of Object.entries(item.payload)){if(key==='video'&&fields.has(key)&&value&&typeof value==='object'&&!Array.isArray(value)&&Object.entries(value).every(([name,field])=>['id','sourceId','sourceName','remoteId','title','category','year','description','posterUrl','rating'].includes(name)&&typeof field==='string'))continue;
 if(!fields.has(key)||!(value===null||typeof value==='string'||typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)))throw new Error('Hub 待发送记录无效');}}
 return {...item,deviceId:'',payload:item.payload?{...item.payload}:null};
}
function validateEntry(value:unknown):Pending {
 if(!value||typeof value!=='object')throw new Error();const row=value as Record<string,unknown>;
 if(!Number.isSafeInteger(row.revision)||Number(row.revision)<1||!row.item||typeof row.item!=='object'||Array.isArray(row.item))throw new Error();
 return {revision:Number(row.revision),item:validateItem(envelopeFromJson(row.item as Record<string,unknown>))};
}
/** 单次写入提交队列和状态；不会保存 PIN、设备令牌或云端 TMDB 凭据。 */
export class HubOutboxStore {
 constructor(private readonly storage:KeyValueStore){}
 private read():State {
  const raw=this.storage.getString(STORE_KEY);if(raw===undefined)return initial();
  try{const value=JSON.parse(raw) as Record<string,unknown>;if(!value||value.version!==1||!Number.isSafeInteger(value.epoch)||Number(value.epoch)<0||!Number.isSafeInteger(value.nextRevision)||Number(value.nextRevision)<1||!Array.isArray(value.pending)||(value.serial!==undefined&&(!Number.isSafeInteger(value.serial)||Number(value.serial)<0))||(value.markers!==undefined&&!Array.isArray(value.markers))||typeof value.revoked!=='boolean'||typeof value.resyncPending!=='boolean'||(value.rebuildInProgress!==undefined&&typeof value.rebuildInProgress!=='boolean')||typeof value.lastError!=='string')throw new Error();
   const pending=value.pending.map(validateEntry),revisions=new Set(pending.map(row=>row.revision)),keys=new Set(pending.map(row=>JSON.stringify([row.item.entity,row.item.key]))),markers=(value.markers??[]) as LocalMarker[];if(markers.some(row=>!row||typeof row.key!=='string'||!/^local_(site|history|favorite|v2_history|v2_progress|confirmed):/.test(row.key)||typeof row.value!=='string')||new Set(markers.map(row=>row.key)).size!==markers.length)throw new Error();
   if(revisions.size!==pending.length||keys.size!==pending.length||pending.some(row=>row.revision>=Number(value.nextRevision)))throw new Error();
   return {version:1,epoch:Number(value.epoch),serial:Number(value.serial??0),nextRevision:Number(value.nextRevision),pending,markers,revoked:value.revoked,resyncPending:value.resyncPending,rebuildInProgress:value.rebuildInProgress===true,lastError:value.lastError};
  }catch{throw new Error('Hub 待发送队列损坏');}
 }
 private write(state:State):void {state.serial++;this.storage.set(STORE_KEY,JSON.stringify({...state,pending:state.pending.map(row=>({revision:row.revision,item:envelopeToJson(row.item)}))}));}
 snapshot():QueueSnapshot {const state=this.read();return {epoch:state.epoch,serial:state.serial,markers:state.markers.map(marker=>({...marker})),pending:state.pending.map(row=>({revision:row.revision,item:validateItem(row.item)})),revoked:state.revoked,resyncPending:state.resyncPending,rebuildInProgress:state.rebuildInProgress,lastError:state.lastError};}
 enqueue(item:SyncEnvelope):void {const normalized=validateItem(item),state=this.read();state.pending=state.pending.filter(row=>row.item.entity!==normalized.entity||row.item.key!==normalized.key);state.pending.push({revision:state.nextRevision++,item:normalized});this.write(state);}
 /** Markers and envelopes are persisted together so a crash cannot lose a local change. */
 applyLocalPlan(serial:number,items:SyncEnvelope[],markers:LocalMarker[]):boolean {
  const normalized=items.map(validateItem);if(markers.some(marker=>!marker||typeof marker.key!=='string'||!/^local_(site|history|favorite|v2_history|v2_progress|confirmed):/.test(marker.key)||typeof marker.value!=='string')||new Set(markers.map(marker=>marker.key)).size!==markers.length)throw new Error('Hub 本地同步标记无效');
  const state=this.read();if(state.serial!==serial)return false;const pending=new Map(state.pending.map(row=>[JSON.stringify([row.item.entity,row.item.key]),row]));for(const item of normalized){const key=JSON.stringify([item.entity,item.key]);pending.delete(key);pending.set(key,{revision:state.nextRevision++,item});}state.pending=[...pending.values()];state.markers=markers.map(marker=>({...marker}));this.write(state);return true;
 }
 /** Only acknowledge the exact revisions sent; newer local changes remain queued. */
 acknowledge(epoch:number,rows:Pending[],sequences=new Map<string,number>()):void {const state=this.read();if(state.epoch!==epoch)return;
  for(const {item} of rows){
   const seq=sequences.get(JSON.stringify([item.entity,item.key]));
   if(!seq||item.deleted||!['progress','history'].includes(item.entity))continue;
   const key='local_confirmed:'+item.entity+':'+item.key,old=state.markers.find(m=>m.key===key);
   if(old&&JSON.parse(old.value).seq>=seq)continue;
   const value=JSON.stringify({seq,item});
   if(old)old.value=value;else state.markers.push({key,value});
  }
  const revisions=new Set(rows.map(row=>row.revision));state.pending=state.pending.filter(row=>!revisions.has(row.revision));this.write(state);}
 /** Only remove revisions still present and still classified as conflicts. */
 removeConflicts(snapshot:number[],conflict:(item:SyncEnvelope)=>boolean):number{
  const state=this.read(),ids=new Set(snapshot),before=state.pending.length;
  state.pending=state.pending.filter(row=>!ids.has(row.revision)||!conflict(row.item));
  if(state.pending.length!==before)this.write(state);return before-state.pending.length;
 }
 forgetConfirmed(keys:string[]){
  const state=this.read(),remove=new Set(keys);
  state.markers=state.markers.filter(row=>!remove.has(row.key));this.write(state);
 }
 markRebuilt():void {const state=this.read();state.epoch++;state.resyncPending=state.pending.length>0;this.write(state);}
 /** Freeze all sends until the rebuilt snapshot has been materialized. */
 beginRebuild():number {const state=this.read();state.epoch++;state.rebuildInProgress=true;this.write(state);return state.epoch;}
 finishRebuild(epoch:number):void {const state=this.read();if(state.epoch!==epoch||!state.rebuildInProgress)return;state.rebuildInProgress=false;state.resyncPending=state.resyncPending||state.pending.length>0;this.write(state);}
 markResyncRequired(epoch:number):void {const state=this.read();if(state.epoch!==epoch)return;state.resyncPending=true;state.lastError='需要重新同步云端数据';this.write(state);}
 markRevoked(epoch:number):void {const state=this.read();if(state.epoch!==epoch)return;state.revoked=true;state.lastError='设备已解绑，请重新绑定';this.write(state);}
 setError(epoch:number,message:string):void {const state=this.read();if(state.epoch!==epoch)return;state.lastError=message;this.write(state);}
 /** Rebuilding is explicitly requested after the stale queue has been reviewed. */
 replaceStaleWith(items:SyncEnvelope[],markers:LocalMarker[]=[]):boolean {const state=this.read();if(!state.resyncPending||state.rebuildInProgress)return false;const normalized=items.map(validateItem);if(markers.some(marker=>!marker||typeof marker.key!=='string'||!/^local_(site|history|favorite|v2_history|v2_progress|confirmed):/.test(marker.key)||typeof marker.value!=='string')||new Set(markers.map(marker=>marker.key)).size!==markers.length)throw new Error('Hub 本地同步标记无效');state.epoch++;state.pending=[];state.markers=markers.map(marker=>({...marker}));for(const item of normalized){state.pending=state.pending.filter(row=>row.item.entity!==item.entity||row.item.key!==item.key);state.pending.push({revision:state.nextRevision++,item});}state.resyncPending=false;state.lastError='';this.write(state);return true;}
 clear():void {const state=this.read();const next=initial();next.epoch=state.epoch+1;next.serial=state.serial;next.nextRevision=state.nextRevision;this.write(next);}
}

export interface HubPushApi {push(items:Record<string,unknown>[],trigger?:string):Promise<Record<string,unknown>>}
export interface HubRetryScheduler {schedule(delayMs:number,callback:()=>void):unknown;cancel(handle:unknown):void}
const scheduler:HubRetryScheduler={schedule:(delay,callback)=>setTimeout(callback,delay),cancel:handle=>clearTimeout(handle as ReturnType<typeof setTimeout>)};
export interface PushSummary {sent:number;accepted:number;ignored:number;failed:number;blocked:'unbound'|'revoked'|'resync'|null}
/** UTF-8 byte count without assuming TextEncoder is installed in the host. */
export function utf8Bytes(value:string):number {let length=0;for(const char of value){const code=char.codePointAt(0)!;length+=code<=0x7f?1:code<=0x7ff?2:code<=0xffff?3:4;}return length;}
function safeError(error:unknown):string {if(error instanceof HubApiError){if(error.revoked)return '设备已解绑，请重新绑定';if(error.resyncRequired)return '需要重新同步云端数据';if(error.code===42900||error.code===42901)return 'Hub 请求受限，请稍后重试';}return 'Hub 暂时不可用';}
/** 只处理待发送队列；真实调用必须由具备安全凭据的集成层显式启动。 */
export class HubOutboxSender {
 private running=false;private attempt=0;private timer:unknown;private disposed=false;
 constructor(private readonly queue:HubOutboxStore,private readonly api:HubPushApi,private readonly isBound:()=>Promise<boolean>,private readonly clock:HubRetryScheduler=scheduler,private readonly dispatch:(operation:()=>Promise<void>)=>Promise<void>=operation=>operation(),private readonly allowed?:(queue:SyncEnvelope[])=>(item:SyncEnvelope)=>boolean){}
 dispose():void {this.disposed=true;this.cancelRetry();}
 private cancelRetry():void {if(this.timer!==undefined){this.clock.cancel(this.timer);this.timer=undefined;}}
 private scheduleRetry(epoch:number,retryAfter?:number):void {if(this.disposed)return;this.cancelRetry();const delay=retryDelaySeconds(this.attempt++,Number.isFinite(retryAfter)?retryAfter:undefined)*1000;this.timer=this.clock.schedule(delay,()=>{this.timer=undefined;if(this.disposed||this.queue.snapshot().epoch!==epoch)return;void this.dispatch(async()=>{await this.push('retry');}).catch(()=>{});});}
 async pushSingle(entity:string,key:string,trigger:string):Promise<PushSummary>{return this.push(trigger,undefined,{entity,key});}
 async push(trigger='retry',onProgress?:(completed:number,total:number)=>void,only?:{entity:string;key:string}):Promise<PushSummary>{
  if(this.running)throw new Error('已有推送任务进行中');this.running=true;const result:PushSummary={sent:0,accepted:0,ignored:0,failed:0,blocked:null};
  try{if(this.disposed||!await this.isBound()||this.disposed){result.blocked='unbound';return result;}const snapshot=this.queue.snapshot();if(snapshot.revoked){result.blocked='revoked';return result;}if(snapshot.resyncPending||snapshot.rebuildInProgress){result.blocked='resync';return result;}
   const allowed=this.allowed?.(snapshot.pending.map(r=>r.item));
   const pending=snapshot.pending.filter(row=>(!allowed||allowed(row.item))&&(!only||row.item.entity===only.entity&&row.item.key===only.key)).sort((a,b)=>a.item.updatedAt-b.item.updatedAt),total=pending.length;let index=0;
   while(index<total){const latest=this.queue.snapshot();if(latest.epoch!==snapshot.epoch||latest.revoked||latest.resyncPending||latest.rebuildInProgress)break;const batch:Pending[]=[];let bytes=utf8Bytes('{"items":[]}');
    while(index<total&&batch.length<MAX_ITEMS){const row=pending[index],size=utf8Bytes(JSON.stringify(envelopeToJson(row.item))),increment=size+(batch.length?1:0);if(bytes+increment>MAX_BYTES){if(batch.length)break;this.queue.acknowledge(snapshot.epoch,[row]);index++;result.failed++;onProgress?.(result.sent+result.failed,total);continue;}batch.push(row);bytes+=increment;index++;}
    if(!batch.length)continue;
    try{const response=await this.api.push(batch.map(row=>envelopeToJson(row.item)),trigger);const ack=confirmedBatch(response,batch);this.queue.acknowledge(snapshot.epoch,ack.rows,ack.sequences);result.sent+=ack.rows.length;result.accepted+=ack.accepted;result.ignored+=ack.ignored;result.failed+=batch.length-ack.rows.length;onProgress?.(result.sent+result.failed,total);}
    catch(error){result.failed+=total-result.sent-result.failed;const message=safeError(error);if(error instanceof HubApiError&&error.revoked){this.queue.markRevoked(snapshot.epoch);this.cancelRetry();}else if(error instanceof HubApiError&&error.resyncRequired){this.queue.markResyncRequired(snapshot.epoch);this.cancelRetry();}else{this.queue.setError(snapshot.epoch,message);this.scheduleRetry(snapshot.epoch,error instanceof HubApiError?error.retryAfterSeconds:undefined);}throw error;}
   }
   if(this.queue.snapshot().epoch===snapshot.epoch){this.attempt=0;this.cancelRetry();if(result.failed===0)this.queue.setError(snapshot.epoch,'');else this.queue.setError(snapshot.epoch,snapshot.pending.some(row=>utf8Bytes(JSON.stringify(envelopeToJson(row.item)))>MAX_BYTES)?'单条记录超过 1 MB，已跳过':'Hub 未确认全部记录');}return result;
  }finally{this.running=false;}
 }
}

// Validate all identities before mutating the queue. A partial acknowledgement retains unconfirmed rows.
function confirmedBatch(response:Record<string,unknown>,rows:Pending[]){
 const {accepted,ignored}=response,sequences=new Map<string,number>();
 if(Array.isArray(accepted)&&Array.isArray(ignored)){
  const key=(item:SyncEnvelope)=>JSON.stringify([item.entity,item.key]);
  const expected=new Set(rows.map(r=>key(r.item))),seen=new Set<string>();
  for(const group of [accepted,ignored])for(const entry of group){
   if(!entry||!expected.has(key(entry))||seen.has(key(entry)))throw Error('服务器确认记录不匹配');
   seen.add(key(entry));if(group===accepted&&Number.isSafeInteger(entry.seq)&&entry.seq>0)sequences.set(key(entry),entry.seq);
  }
  return {rows:rows.filter(r=>seen.has(key(r.item))),sequences,accepted:accepted.length,ignored:ignored.length};
 }
 if(typeof accepted!=='number'||typeof ignored!=='number'||!Number.isInteger(accepted)||!Number.isInteger(ignored)||accepted<0||ignored<0||accepted+ignored!==rows.length)throw Error('服务器确认格式错误');
 return {rows,sequences,accepted,ignored};
}
