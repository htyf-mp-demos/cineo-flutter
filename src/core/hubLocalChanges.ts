import {watchPlan} from './hubWatch.ts';
import type {Media} from './macCms';
import type {WatchProgress} from './mediaStore';
import type {StoredSource} from './sourceStore';
import {hubMediaKey,hubSourceKey,siteEnvelope,type SyncEnvelope} from './hubSync.ts';
import {HubOutboxStore,type LocalMarker} from './hubOutbox.ts';

export interface HubLocalData {
 dramaBase?:string;
 sources:StoredSource[];
 favorites:{media:Media;createdAt:number}[];
 progress:{media?:Media;value:WatchProgress}[];
}
export interface HubLocalPlan {items:SyncEnvelope[];markers:LocalMarker[]}
/** 对照源端本地标记生成变更和墓碑，不访问网络或读取凭据。 */
export function planHubLocalChanges(data:HubLocalData,previous:LocalMarker[],sha256:(value:string)=>string,now:number,pending:SyncEnvelope[]=[]):HubLocalPlan {
 const markers=new Map(previous.map(marker=>[marker.key,marker.value])),items:SyncEnvelope[]=[],sources=new Map(data.sources.map(source=>[source.id,source]));
 const add=(entity:string,key:string,updatedAt:number,deleted:boolean,payload:Record<string,unknown>|null)=>items.push({entity,key,updatedAt,deleted,payload,deviceId:''});
 for(const source of data.sources){try{const envelope=siteEnvelope(source,now,sha256);if(!envelope)continue;const marker=`local_site:${envelope.key}`,serialized=JSON.stringify(envelope.payload);if(markers.get(marker)!==serialized){items.push(envelope);markers.set(marker,serialized);}}catch{/* 失效来源不阻止其他记录。 */}}
 // Do not convert missing legacy history markers to deletes.
 for(const item of watchPlan(data,sha256,pending).items){
  const marker='local_v2_'+item.entity+':'+item.key;
  if(markers.get(marker)===String(item.updatedAt))continue;
  items.push(item);markers.set(marker,String(item.updatedAt));
 }
 const keyFor=(media:Media)=>{
  const base=media.id.startsWith('huangguo:')?data.dramaBase:sources.get(media.sourceId)?.baseUrl;
  if(!base||!media.remoteId)return;
  try{return hubMediaKey(hubSourceKey(base,sha256),media.remoteId);}catch{return;}
 };
 const activeFavorites=new Set<string>();
 for(const entry of data.favorites){const key=keyFor(entry.media);if(!key)continue;const marker=`local_favorite:${key}`;activeFavorites.add(marker);if(markers.get(marker)===String(entry.createdAt))continue;
  add('favorite',key,entry.createdAt,false,{title:entry.media.title??'',category:entry.media.category??'',video:{posterUrl:entry.media.posterUrl??''},added_at:entry.createdAt});markers.set(marker,String(entry.createdAt));
 }
 for(const marker of [...markers.keys()]){if(!marker.startsWith('local_favorite:')||activeFavorites.has(marker))continue;add('favorite',marker.slice('local_favorite:'.length),now,true,null);markers.delete(marker);}
 return {items,markers:[...markers].map(([key,value])=>({key,value}))};
}

/** 同步提交标记与队列；若队列已被其他操作修改则要求调用方重新计算。 */
export function enqueueHubLocalChanges(queue:HubOutboxStore,data:HubLocalData,sha256:(value:string)=>string,now:number):HubLocalPlan {
 const snapshot=queue.snapshot(),plan=planHubLocalChanges(data,snapshot.markers,sha256,now,snapshot.pending.map(row=>row.item));
 if(!queue.applyLocalPlan(snapshot.serial,plan.items,plan.markers))throw new Error('Hub 待发送队列已变更，请重试');return plan;
}
/** 只有用户确认处理过期队列后，才可用当前本地状态原子替换。 */
export function rebuildHubLocalChanges(queue:HubOutboxStore,data:HubLocalData,sha256:(value:string)=>string,now:number):boolean {
 if(!queue.snapshot().resyncPending)return false;const plan=planHubLocalChanges(data,[],sha256,now);return queue.replaceStaleWith(plan.items,plan.markers);
}
