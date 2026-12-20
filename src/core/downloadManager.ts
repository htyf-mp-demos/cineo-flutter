import {parsePlaylist,type HlsPlaylist} from './hlsPlaylist.ts';
import type {KeyValueStore} from './sourceStore';
/** 下载任务状态和持久化字段；字节数及进度为非负整数。 */
export type DownloadStatus='queued'|'downloading'|'paused'|'completed'|'failed'|'cancelled';
export interface DownloadRequest {mediaId:string;sourceUrl:string;title?:string;episodeId?:string;seasonNumber?:number;episodeNumber?:number;episodeLabel?:string;posterUrl?:string;backdropUrl?:string}
export interface DownloadTask extends DownloadRequest {id:string;taskKey:string;status:DownloadStatus;createdAt:number;updatedAt:number;totalSegments:number;completedSegments:number;totalBytes:number;downloadedBytes:number;outputPath?:string;errorMessage?:string;playlistFingerprint?:string}
export interface DownloadSettings {concurrency:number;allowBackground:boolean}
/** 宿主文件与网络边界；分片写入必须先落临时文件再原子提交。 */
export interface DownloadIO {
 idFor(key:string):string;
 fetchPlaylist(url:string):Promise<string>;
 prepare(id:string):Promise<void>;
 partSize(id:string,index:number):Promise<number>;
 downloadPart(id:string,index:number,url:string,referer:string):Promise<number>;
 writePlaylist(id:string,playlist:HlsPlaylist):Promise<string>;
 removeTask(id:string):Promise<void>;
 stats?():Promise<{totalBytes:number;fileCount:number}>;
}
const TASKS='download.tasks.v1', SETTINGS='download.settings.v1';
class Interrupted extends Error {}
/** 只接受可安全恢复的持久化记录；旧记录可以没有清单指纹。 */
function validTask(value:unknown):value is DownloadTask {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const task=value as Record<string,unknown>,requiredStrings=['id','taskKey','mediaId','sourceUrl'],optionalStrings=['title','episodeId','episodeLabel','posterUrl','backdropUrl','outputPath','errorMessage','playlistFingerprint'];
 if(!requiredStrings.every(key=>typeof task[key]==='string'&&(task[key] as string).trim().length>0)||!/^https?:\/\/[^/?#]+/i.test(task.sourceUrl as string))return false;
 if(!['queued','downloading','paused','completed','failed','cancelled'].includes(String(task.status)))return false;
 if(!['createdAt','updatedAt'].every(key=>typeof task[key]==='number'&&Number.isSafeInteger(task[key])))return false;
 if(!['totalSegments','completedSegments','totalBytes','downloadedBytes'].every(key=>typeof task[key]==='number'&&Number.isSafeInteger(task[key])&&(task[key] as number)>=0))return false;
 if(!optionalStrings.every(key=>task[key]===undefined||typeof task[key]==='string'))return false;
 return ['seasonNumber','episodeNumber'].every(key=>task[key]===undefined||typeof task[key]==='number'&&Number.isSafeInteger(task[key]));
}
/** 本地 HLS 任务调度器：重启恢复、去重、暂停、恢复、取消、失败重试和前后台控制。 */
export class DownloadManager {
 private tasks:DownloadTask[]=[];private settings:DownloadSettings={concurrency:5,allowBackground:false};private running=new Set<string>();private pauseRequests=new Set<string>();private cancelRequests=new Set<string>();private backgroundPaused=new Set<string>();private deleting=new Set<string>();private cleanups=new Map<string,Promise<boolean>>();private backgrounded=false;private initialized=false;private listeners=new Set<()=>void>();private operations=new Set<Promise<void>>();private operationById=new Map<string,Promise<void>>();
 constructor(private readonly store:KeyValueStore,private readonly io:DownloadIO,private readonly now:()=>number=Date.now){}
 initialize():void {if(this.initialized)return;const rawTasks=this.store.getString(TASKS);let tasks:unknown;try{tasks=rawTasks===undefined?undefined:JSON.parse(rawTasks);}catch{throw new Error('下载任务数据损坏');}if(tasks!==undefined&&(!Array.isArray(tasks)||!tasks.every(validTask)||new Set(tasks.map(task=>task.id)).size!==tasks.length||new Set(tasks.map(task=>task.taskKey)).size!==tasks.length))throw new Error('下载任务数据损坏');this.tasks=(tasks as DownloadTask[]|undefined??[]).map(task=>task.status==='downloading'?{...task,status:'queued'}:task);const rawSettings=this.store.getString(SETTINGS);let settings:Partial<DownloadSettings>|undefined;try{settings=rawSettings===undefined?undefined:JSON.parse(rawSettings);}catch{/* 与源应用一致，格式错误的设置使用默认值；原文保留到用户主动保存。 */}this.settings=settings?{concurrency:Math.min(10,Math.max(1,Number.isFinite(settings.concurrency)?Math.trunc(settings.concurrency!):5)),allowBackground:settings.allowBackground===true}:{concurrency:5,allowBackground:false};this.initialized=true;try{this.persist();}catch(error){this.initialized=false;throw error;}this.pump();}
 subscribe(listener:()=>void):()=>void {this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 list():DownloadTask[]{this.initialize();return this.tasks.map(task=>({...task}));}
 getSettings():DownloadSettings {this.initialize();return {...this.settings};}
 async cacheStats():Promise<{totalBytes:number;fileCount:number;taskCount:number}>{this.initialize();if(!this.io.stats)throw new Error('缓存统计不可用');const stats=await this.io.stats();return {...stats,taskCount:this.tasks.length};}
 private persist():void {this.store.set(TASKS,JSON.stringify(this.tasks));this.listeners.forEach(listener=>listener());}
 private update(id:string,changes:Partial<DownloadTask>):void {const i=this.tasks.findIndex(task=>task.id===id);if(i<0)return;const next=[...this.tasks];next[i]={...next[i],...changes,updatedAt:this.now()};this.store.set(TASKS,JSON.stringify(next));this.tasks=next;this.listeners.forEach(listener=>listener());}
 enqueue(request:DownloadRequest):DownloadTask {this.initialize();if(typeof request.mediaId!=='string'||!request.mediaId.trim()||typeof request.sourceUrl!=='string'||!/^https?:\/\/[^/?#]+/i.test(request.sourceUrl))throw new Error('下载地址必须是有效的 HTTP(S) URL');const taskKey=`${request.mediaId.trim()}|${request.episodeId??request.episodeNumber??'movie'}|${request.sourceUrl}`,existing=this.tasks.find(task=>task.taskKey===taskKey);if(existing)return {...existing};const id=this.io.idFor(taskKey),now=this.now();const task:DownloadTask={...request,id,taskKey,status:'queued',createdAt:now,updatedAt:now,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0};if(!validTask(task)||this.tasks.some(item=>item.id===id))throw new Error('下载任务数据无效');this.store.set(TASKS,JSON.stringify([...this.tasks,task]));this.tasks.push(task);this.listeners.forEach(listener=>listener());this.pump();return {...task};}
 pause(id:string):void {this.initialize();const task=this.tasks.find(t=>t.id===id);if(!task||task.status==='completed'||task.status==='cancelled')return;if(!this.running.has(id))this.update(id,{status:'paused'});this.pauseRequests.add(id);}
 resume(id:string):void {this.initialize();const task=this.tasks.find(t=>t.id===id);if(!task||task.status==='completed'||this.deleting.has(id))return;if(task.status==='cancelled'||this.cancelRequests.has(id)){this.cancelRequests.add(id);void this.resumeCancelled(id);return;}this.update(id,{status:'queued',errorMessage:undefined});this.pauseRequests.delete(id);this.pump();}
 retry(id:string):void {this.resume(id);}
 /** 旧版拼接 TS 缓存不适用于本地 HLS 播放；保留任务信息并重新下载。 */
 async redownload(id:string):Promise<void>{this.initialize();const task=this.tasks.find(item=>item.id===id);if(!task||task.status!=='completed'||this.running.has(id)||this.deleting.has(id))return;this.deleting.add(id);try{
  // 先持久化不可播放状态，再删除旧文件，避免重启后任务仍声称缓存完整。
  this.update(id,{status:'cancelled',totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0,outputPath:undefined,errorMessage:undefined,playlistFingerprint:undefined});this.cancelRequests.add(id);this.pauseRequests.delete(id);this.backgroundPaused.delete(id);
  if(!await this.cleanup(id))throw new Error('清理下载缓存失败');
  this.update(id,{status:'queued',errorMessage:undefined});this.cancelRequests.delete(id);
 }finally{this.deleting.delete(id);}this.pump();}
 cancel(id:string):void {this.initialize();const task=this.tasks.find(t=>t.id===id);if(!task||task.status==='completed'||this.deleting.has(id))return;this.update(id,{status:'cancelled'});this.cancelRequests.add(id);this.pauseRequests.delete(id);if(!this.running.has(id))void this.cleanup(id);}
 async delete(id:string):Promise<void>{this.initialize();if(!this.tasks.some(task=>task.id===id)||this.deleting.has(id))return;this.deleting.add(id);try{this.update(id,{status:'cancelled'});this.cancelRequests.add(id);await this.operationById.get(id);if(!await this.cleanup(id))throw new Error('清理下载缓存失败');const next=this.tasks.filter(task=>task.id!==id);this.store.set(TASKS,JSON.stringify(next));this.tasks=next;this.cancelRequests.delete(id);this.pauseRequests.delete(id);this.backgroundPaused.delete(id);this.listeners.forEach(listener=>listener());}finally{this.deleting.delete(id);}}
 /** 已取消任务必须等文件清理结束后才能重试，避免旧清理删除新分片。 */
 private async resumeCancelled(id:string):Promise<void>{try{await this.operationById.get(id);if(this.deleting.has(id)||this.tasks.find(t=>t.id===id)?.status!=='cancelled')return;if(!await this.cleanup(id))return;if(this.deleting.has(id)||this.tasks.find(t=>t.id===id)?.status!=='cancelled')return;this.update(id,{status:'queued',errorMessage:undefined});this.cancelRequests.delete(id);this.pauseRequests.delete(id);this.pump();}catch{const index=this.tasks.findIndex(task=>task.id===id&&task.status==='cancelled');if(index>=0&&!this.deleting.has(id)){this.tasks[index]={...this.tasks[index],errorMessage:'保存下载状态失败，请重试',updatedAt:this.now()};this.listeners.forEach(listener=>listener());}}}
 private cleanup(id:string):Promise<boolean>{const existing=this.cleanups.get(id);if(existing)return existing;const operation=this.io.removeTask(id).then(()=>true).catch(error=>{try{this.update(id,{errorMessage:`清理缓存失败：${error instanceof Error?error.message:String(error)}`});}catch{/* 保存失败时保留任务以便再次清理。 */}return false;}).finally(()=>this.cleanups.delete(id));this.cleanups.set(id,operation);return operation;}
 updateSettings(settings:DownloadSettings):void {this.initialize();const next={concurrency:Math.max(1,Math.min(10,Math.trunc(settings.concurrency)||1)),allowBackground:settings.allowBackground};this.store.set(SETTINGS,JSON.stringify(next));this.settings=next;this.reconcileBackground();this.listeners.forEach(listener=>listener());this.pump();}
 setBackgrounded(value:boolean):void {this.backgrounded=value;this.initialize();this.reconcileBackground();this.pump();}
 /** 自动暂停与用户暂停分别记录，前台恢复不能撤销用户意愿。 */
 private reconcileBackground():void {
  if(this.backgrounded&&!this.settings.allowBackground){for(const id of this.running)this.backgroundPaused.add(id);return;}
  for(const id of this.backgroundPaused){const task=this.tasks.find(t=>t.id===id);if(task?.status==='paused'&&!this.pauseRequests.has(id)&&!this.cancelRequests.has(id))this.update(id,{status:'queued'});}
  this.backgroundPaused.clear();
 }
 /** 等待当前可运行任务完成；已暂停/失败任务不会使调用阻塞。 */
 async whenIdle():Promise<void>{while(this.operations.size)await Promise.all([...this.operations]);}
 private pump():void {if(!this.initialized||(this.backgrounded&&!this.settings.allowBackground))return;while(this.running.size<this.settings.concurrency){const task=this.tasks.find(t=>t.status==='queued'&&!this.running.has(t.id)&&!this.cancelRequests.has(t.id));if(!task)return;this.running.add(task.id);const op=this.run(task.id).finally(()=>{this.running.delete(task.id);this.operations.delete(op);this.operationById.delete(task.id);this.pump();});this.operations.add(op);this.operationById.set(task.id,op);}}
 private check(id:string):void {if(this.pauseRequests.has(id)||this.backgroundPaused.has(id)||this.cancelRequests.has(id)||!this.tasks.some(t=>t.id===id))throw new Interrupted();}
 private async run(id:string):Promise<void>{try{const initial=this.tasks.find(t=>t.id===id);if(!initial)return;this.update(id,{status:'downloading'});const fetchPlaylist=async(url:string)=>{this.check(id);const text=await this.io.fetchPlaylist(url);this.check(id);return text;};const playlist=await parsePlaylist(await fetchPlaylist(initial.sourceUrl),initial.sourceUrl,fetchPlaylist);this.check(id);const fingerprint=this.io.idFor(JSON.stringify([playlist.uri,playlist.targetDurationMs,playlist.segments.map(segment=>[segment.uri,segment.durationUs])]));const changed=initial.playlistFingerprint!==fingerprint;if(changed){
  // 清理前先撤销旧进度；指纹必须保持为空，直到旧文件确实清理完毕。
  this.update(id,{playlistFingerprint:undefined,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0,outputPath:undefined});
  await this.io.removeTask(id);this.check(id);
 }await this.io.prepare(id);this.check(id);if(changed)this.update(id,{playlistFingerprint:fingerprint});let bytes=0,done=0,total=changed?0:initial.totalBytes;const sizes=new Map<number,number>();for(let i=0;i<playlist.segments.length;i++){const size=await this.io.partSize(id,i);this.check(id);if(!Number.isSafeInteger(size)||size<0)throw new Error('无法读取分片大小');if(size>0){sizes.set(i,size);bytes+=size;done++;}}const estimate=()=>{if(sizes.size)total=Math.max(total,Math.round([...sizes.values()].reduce((a,b)=>a+b,0)/sizes.size*playlist.segments.length));};estimate();this.update(id,{totalSegments:playlist.segments.length,completedSegments:done,totalBytes:total,downloadedBytes:bytes});
  for(const segment of playlist.segments){this.check(id);if(sizes.has(segment.index))continue;let size=0,lastError:unknown;for(let attempt=0;attempt<3;attempt++){this.check(id);try{const received=await this.io.downloadPart(id,segment.index,segment.uri,playlist.uri);if(!Number.isSafeInteger(received)||received<=0)throw new Error('Empty HLS segment');size=received;break;}catch(e){lastError=e;}}if(!size)throw new Error(`片段下载失败: ${lastError instanceof Error?lastError.message:String(lastError)}`);this.check(id);sizes.set(segment.index,size);bytes+=size;done++;estimate();this.update(id,{completedSegments:done,totalBytes:total,downloadedBytes:bytes});}
  this.check(id);const outputPath=await this.io.writePlaylist(id,playlist);this.check(id);this.update(id,{status:'completed',outputPath,completedSegments:playlist.segments.length,totalBytes:bytes,downloadedBytes:bytes,errorMessage:undefined});
 }catch(e){const task=this.tasks.find(t=>t.id===id);try{if(e instanceof Interrupted||this.pauseRequests.has(id)||this.backgroundPaused.has(id)){if(task&&task.status!=='cancelled'&&!this.cancelRequests.has(id))this.update(id,{status:'paused'});}else if(task&&!this.cancelRequests.has(id))this.update(id,{status:'failed',errorMessage:e instanceof Error?e.message:String(e)});}catch{const index=this.tasks.findIndex(t=>t.id===id);if(index>=0&&!this.cancelRequests.has(id)){this.tasks[index]={...this.tasks[index],status:'failed',errorMessage:'保存下载状态失败，请重试',updatedAt:this.now()};this.listeners.forEach(listener=>listener());}}}finally{if(this.cancelRequests.has(id)||!this.tasks.some(t=>t.id===id))await this.cleanup(id);}}
}
