import type {KeyValueStore} from './sourceStore';
import {envelopeFromJson,envelopeToJson,type SyncEnvelope} from './hubSync.ts';
import {HubApiError} from './hubApi.ts';
import {HubOutboxStore} from './hubOutbox.ts';

const STORE_KEY='hub.remote.v1';
type WireRecord=Record<string,unknown>;
export interface RemoteChanges {changes:SyncEnvelope[];missing:SyncEnvelope[];mediaRecords:SyncEnvelope[];rebuilt:boolean}
export interface RemoteSnapshot {serial:number;cursor:number;generation:number;records:SyncEnvelope[];pending:RemoteChanges|null}
interface RemoteState extends RemoteSnapshot {version:1}
const empty=():RemoteState=>({version:1,serial:0,cursor:0,generation:0,records:[],pending:null});
const identity=(record:SyncEnvelope)=>JSON.stringify([record.entity,record.key]);
function unsafe(value:unknown):boolean {
 if(Array.isArray(value))return value.some(unsafe);if(!value||typeof value!=='object')return false;
 return Object.entries(value as Record<string,unknown>).some(([key,item])=>/(?:^|_)(?:pin|token|password|secret|authorization|api_key|tmdb_key)(?:$|_)/i.test(key)||unsafe(item));
}
function safeRecord(raw:unknown):SyncEnvelope {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Hub 响应格式错误');
 const record=envelopeFromJson(raw as WireRecord);if(!record.entity||!record.key||!Number.isSafeInteger(record.updatedAt)||unsafe(record.payload))throw new Error('Hub 响应格式错误');return record;
}
function toWire(record:SyncEnvelope):WireRecord{return {...envelopeToJson(record),device_id:record.deviceId};}
function parseChanges(value:unknown):RemoteChanges|null {
 if(value===null)return null;if(!value||typeof value!=='object'||Array.isArray(value))throw new Error();const object=value as Record<string,unknown>;
 if(!Array.isArray(object.changes)||!Array.isArray(object.missing)||!Array.isArray(object.mediaRecords)||typeof object.rebuilt!=='boolean')throw new Error();
 return {changes:object.changes.map(safeRecord),missing:object.missing.map(safeRecord),mediaRecords:object.mediaRecords.map(safeRecord),rebuilt:object.rebuilt};
}
/** 远端记录与待应用日志单次提交；不接收或保存 Hub/TMDB 凭据。 */
export class HubRemoteStore {
 constructor(private readonly storage:KeyValueStore){}
 private read():RemoteState {
  const raw=this.storage.getString(STORE_KEY);if(raw===undefined)return empty();
  try{const value=JSON.parse(raw) as Record<string,unknown>;if(!value||value.version!==1||!Number.isSafeInteger(value.serial)||Number(value.serial)<0||!Number.isSafeInteger(value.cursor)||Number(value.cursor)<0||!Number.isSafeInteger(value.generation)||Number(value.generation)<0||!Array.isArray(value.records))throw new Error();
   const records=value.records.map(safeRecord);if(new Set(records.map(identity)).size!==records.length)throw new Error();return {version:1,serial:Number(value.serial),cursor:Number(value.cursor),generation:Number(value.generation),records,pending:parseChanges(value.pending)};
  }catch{throw new Error('Hub 远端同步状态损坏');}
 }
 private write(value:RemoteState):void {
  const changes=value.pending;this.storage.set(STORE_KEY,JSON.stringify({...value,records:value.records.map(toWire),pending:changes?{changes:changes.changes.map(toWire),missing:changes.missing.map(toWire),mediaRecords:changes.mediaRecords.map(toWire),rebuilt:changes.rebuilt}:null}));
 }
 snapshot():RemoteSnapshot {const state=this.read();return {serial:state.serial,cursor:state.cursor,generation:state.generation,records:state.records,pending:state.pending};}
 stage(expectedSerial:number,cursor:number,generation:number,records:SyncEnvelope[],pending:RemoteChanges):boolean {
  const state=this.read();if(state.serial!==expectedSerial||state.pending)return false;
  if(!Number.isSafeInteger(cursor)||cursor<0||!Number.isSafeInteger(generation)||generation<0)throw new Error('Hub 响应格式错误');
  const safeRecords=records.map(item=>safeRecord(toWire(item)));if(new Set(safeRecords.map(identity)).size!==safeRecords.length)throw new Error('Hub 响应格式错误');
  state.serial++;state.cursor=cursor;state.generation=generation;state.records=safeRecords;state.pending=parseChanges({changes:pending.changes.map(toWire),missing:pending.missing.map(toWire),mediaRecords:pending.mediaRecords.map(toWire),rebuilt:pending.rebuilt});this.write(state);return true;
 }
 markApplied(serial:number):boolean {const state=this.read();if(state.serial!==serial||!state.pending)return false;state.serial++;state.pending=null;this.write(state);return true;}
 clear():void {const state=this.read(),next=empty();next.serial=state.serial+1;this.write(next);}
}
export interface HubPullApi {pull(since:number,trigger?:string):Promise<WireRecord>;rebuild(generation:number,cursor?:number):Promise<WireRecord>;settings():Promise<WireRecord>}
export interface HubRemoteMaterializer {apply(changes:RemoteChanges):Promise<void>}
export interface PullResult {blocked:'unbound'|'revoked'|null;rebuilt:boolean;cursor:number;records:number}
function pageData(value:WireRecord,cursor:number,generation:number):{items:SyncEnvelope[];cursor:number;generation:number;more:boolean}{
 const raw=value.items??[];if(!Array.isArray(raw))throw new Error('Hub 响应格式错误');const next=value.next_seq??cursor,gen=value.generation??generation;
 if(!Number.isSafeInteger(next)||Number(next)<0||!Number.isSafeInteger(gen)||Number(gen)<0||value.has_more!==undefined&&typeof value.has_more!=='boolean')throw new Error('Hub 响应格式错误');
 return {items:raw.map(safeRecord),cursor:Number(next),generation:Number(gen),more:value.has_more===true};
}
/** 拉取和重建只暂存可恢复日志；账户凭据及云端设置交由安全回调处理。
 * 集成层必须将绑定、解绑和本引擎串行化，且安全回调不得把云端凭据写入普通存储。
 */
export class HubPullEngine {
 private running=false;
 constructor(private readonly remote:HubRemoteStore,private readonly outbox:HubOutboxStore,private readonly api:HubPullApi,private readonly isBound:()=>Promise<boolean>,private readonly materializer:HubRemoteMaterializer,private readonly applyCloudSettings:(settings:WireRecord)=>Promise<void>,private readonly isCurrent:()=>boolean=()=>true){}
 private async flush(epoch:number):Promise<void>{
  const state=this.remote.snapshot();if(!state.pending)return;if(!this.isCurrent()||this.outbox.snapshot().epoch!==epoch)throw new Error('Hub 绑定状态已变化');
  await this.materializer.apply(state.pending);if(!this.isCurrent()||this.outbox.snapshot().epoch!==epoch)throw new Error('Hub 绑定状态已变化');
  if(state.pending.rebuilt)this.outbox.finishRebuild(epoch);if(!this.remote.markApplied(state.serial))throw new Error('Hub 远端状态已变化');
 }
 async pull(trigger='manual_pull'):Promise<PullResult>{
  if(this.running)throw new Error('已有同步任务进行中');this.running=true;let operationEpoch:number|undefined;
  try{const initial=this.remote.snapshot();if(!await this.isBound())return {blocked:'unbound',rebuilt:false,cursor:initial.cursor,records:0};let queue=this.outbox.snapshot();operationEpoch=queue.epoch;if(queue.revoked)return {blocked:'revoked',rebuilt:false,cursor:initial.cursor,records:0};
   await this.flush(queue.epoch);queue=this.outbox.snapshot();operationEpoch=queue.epoch;const before=this.remote.snapshot(),startEpoch=queue.epoch;let cursor=before.cursor,generation=before.generation,rebuilt=false,raw:WireRecord;
   if(queue.rebuildInProgress){rebuilt=true;cursor=0;raw=await this.api.rebuild(generation,0);}else{try{raw=await this.api.pull(cursor,trigger);}catch(error){if(!(error instanceof HubApiError&&error.resyncRequired))throw error;rebuilt=true;cursor=0;raw=await this.api.rebuild(generation,0);}}
   const changes:SyncEnvelope[]=[],seen=new Set<string>();let iterations=0;
   while(true){if(++iterations>10000)throw new Error('Hub 分页过多');const page=pageData(raw,cursor,generation);if(page.more&&page.cursor<=cursor)throw new Error('Hub 分页游标未前进');changes.push(...page.items);for(const item of page.items)seen.add(identity(item));cursor=page.cursor;generation=page.generation;if(!page.more)break;raw=await this.api.rebuild(generation,cursor);}
   if(!this.isCurrent()||this.outbox.snapshot().epoch!==startEpoch)throw new Error('Hub 绑定状态已变化');const records=new Map(before.records.map(item=>[identity(item),item]));const missing:SyncEnvelope[]=[];
   const consumed:string[]=[];
   // A server-confirmed write may not have been pulled yet. Only a snapshot at or beyond its sequence can disprove it.
   if(rebuilt)for(const marker of queue.markers){
    if(!marker.key.startsWith('local_confirmed:'))continue;
    const {seq,item}=JSON.parse(marker.value) as {seq:number;item:SyncEnvelope};
    if(seq>Number(raw.snapshot_seq??cursor))continue;
    if(!seen.has(identity(item)))missing.push(item);
    consumed.push(marker.key);
   }
   if(rebuilt){for(const item of before.records)if(!seen.has(identity(item))){missing.push(item);records.delete(identity(item));}}
   for(const item of changes){const key=identity(item);if(item.entity==='site'&&item.deleted)records.delete(key);else records.set(key,item);}
   const mediaRecords=[...records.values()].filter(item=>['favorite','history','progress'].includes(item.entity));
   if(rebuilt){this.outbox.beginRebuild();queue=this.outbox.snapshot();operationEpoch=queue.epoch;}else queue=this.outbox.snapshot();
   if(!this.remote.stage(before.serial,cursor,generation,[...records.values()],{changes,missing,mediaRecords,rebuilt}))throw new Error('Hub 远端状态已变化');
   await this.flush(queue.epoch);if(consumed.length)this.outbox.forgetConfirmed(consumed);const settings=await this.api.settings();if(!this.isCurrent()||this.outbox.snapshot().epoch!==queue.epoch)throw new Error('Hub 绑定状态已变化');await this.applyCloudSettings(settings);if(!this.isCurrent()||this.outbox.snapshot().epoch!==queue.epoch)throw new Error('Hub 绑定状态已变化');this.outbox.setError(queue.epoch,'');return {blocked:null,rebuilt,cursor,records:changes.length};
  }catch(error){const snapshot=this.outbox.snapshot();if(operationEpoch!==undefined&&snapshot.epoch===operationEpoch){if(error instanceof HubApiError&&error.revoked)this.outbox.markRevoked(operationEpoch);else if(error instanceof HubApiError)this.outbox.setError(operationEpoch,'Hub 暂时不可用');}throw error;}finally{this.running=false;}
 }
}
