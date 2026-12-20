import {matchResumeHistory} from './resume.ts';
import {retainStatus} from './poster.ts';
import type {Media} from './macCms';
import type {KeyValueStore,StoredSource} from './sourceStore';
import {canonicalHubSourceUrl,hubSourceKey,syncEncode,type SyncEnvelope} from './hubSync.ts';
import {progressFraction} from './historyDisplay.ts';
/** 源应用的按媒体和剧集保存的观看进度，时间单位为毫秒。 */
export interface WatchProgress {hubOwned?:boolean; mediaId:string; episodeId?:string; episodeLabel?:string; lineName?:string; episodeNumber?:number; episodeCount?:number; positionMs:number; durationMs:number; updatedAt:number; isHidden:boolean}
interface State {removedSeasons?:Record<string,number>;favorites: {media:Media; createdAt:number}[]; progress: {media?:Media; value:WatchProgress}[]; searches: {query:string;updatedAt:number}[]; snapshots:Media[]}
interface ProgressEnrichment {observed:WatchProgress;resolved:WatchProgress;original:Media;details:Media}
const KEY='media.v1';
/** 非敏感的收藏、观看进度和搜索历史；同一媒体的不同剧集独立存储。 */
export class MediaStore {
 constructor(private readonly storage:KeyValueStore,private readonly listSources?:()=>StoredSource[]) {}
 // Same address after a re-add is the same favorite. Never merge unknown sources by title.
 private favoriteKey(){
  const urls=new Map<string,string>();
  for(const source of this.listSources?.()??[]){
   try{urls.set(source.id,canonicalHubSourceUrl(source.baseUrl));}catch{/* Keep ambiguous rows distinct. */}
  }
  return (media:Media)=>urls.has(media.sourceId)&&media.remoteId?JSON.stringify([urls.get(media.sourceId),media.remoteId]):JSON.stringify([media.id]);
 }
 private deduplicate(state:State){
  if(state.favorites.length<2)return;
  const key=this.favoriteKey(),unique=new Map<string,State['favorites'][number]>();
  const score=(m:Media)=>(m.title.trim()&&m.title.trim()!=='Hub 媒体'?2:0)+(m.posterUrl?.trim()?1:0);
  for(const row of state.favorites){
   const id=key(row.media),old=unique.get(id);
   if(!old||score(row.media)>score(old.media)||score(row.media)===score(old.media)&&(row.createdAt>old.createdAt||row.createdAt===old.createdAt&&row.media.id<old.media.id))unique.set(id,row);
  }
  state.favorites=[...unique.values()];
 }
 private readLibrary(){
  const state=this.read(),before=state.favorites.length;
  this.deduplicate(state);
  if(before!==state.favorites.length)this.write(state);
  return state;
 }
 private read():State {const raw=this.storage.getString(KEY); if(raw===undefined) return {favorites:[],progress:[],searches:[],snapshots:[]}; try {const value: unknown=JSON.parse(raw); if(!value||typeof value!=='object'||!Array.isArray((value as State).favorites)||!Array.isArray((value as State).progress)||!Array.isArray((value as State).searches)) throw new Error();const state=value as State;if(state.snapshots!==undefined&&!Array.isArray(state.snapshots))throw new Error();if(!state.snapshots){const candidates=[...state.favorites.map(item=>({media:item.media,time:item.createdAt})),...state.progress.filter(item=>item.media).map(item=>({media:item.media!,time:item.value.updatedAt}))].sort((a,b)=>b.time-a.time),seen=new Set<string>();state.snapshots=candidates.filter(item=>{if(seen.has(item.media.id))return false;seen.add(item.media.id);return true;}).map(item=>item.media);}const snapshots=new Map(state.snapshots.map(item=>[item.id,item]));state.favorites=state.favorites.map(item=>({...item,media:snapshots.get(item.media.id)??item.media}));state.progress=state.progress.map(item=>({...item,media:snapshots.get(item.value.mediaId)??item.media}));return state;} catch {throw new Error('媒体库数据损坏');}}
 private write(state:State):void {this.storage.set(KEY,JSON.stringify(state));}
 /** 源应用的影片快照按 mediaId 共享；更新详情时同步收藏和所有分集。 */
 private updateSnapshot(state:State,media:Media):void {
  media=retainStatus(media,state.snapshots.find(item=>item.id===media.id));
  state.snapshots=state.snapshots.filter(item=>item.id!==media.id);state.snapshots.push(media);
  state.favorites=state.favorites.map(item=>item.media.id===media.id?{...item,media}:item);
  state.progress=state.progress.map(item=>item.value.mediaId===media.id?{...item,media}:item);
 }
 favorites():Media[] {return this.readLibrary().favorites.sort((a,b)=>b.createdAt-a.createdAt).map(item=>item.media);}
 /** 缓存管理等页面可读取既有媒体快照，不需要联网补详情。 */
 getMedia(id:string):Media|undefined {return this.read().snapshots.find(item=>item.id===id);}
 favoriteRecords():{media:Media;createdAt:number}[] {return this.readLibrary().favorites.sort((a,b)=>b.createdAt-a.createdAt).map(item=>({...item}));}
 isFavorite(id:string,candidate?:Media):boolean {
  const state=this.read(),media=candidate??state.snapshots.find(item=>item.id===id),key=this.favoriteKey();
  return state.favorites.some(item=>item.media.id===id||!!media&&key(media)===key(item.media));
 }
 setFavorite(media:Media,value:boolean,now=Date.now()):void {
  const state=this.read(),key=this.favoriteKey();
  if(value)this.updateSnapshot(state,media);
  state.favorites=state.favorites.filter(item=>item.media.id!==media.id&&(value||key(item.media)!==key(media)));
  if(value)state.favorites.push({media,createdAt:now});
  this.deduplicate(state);this.write(state);
 }
 saveProgress(value:WatchProgress, media?:Media):void {
  const state=this.read();
  if(media&&media.id!==value.mediaId)throw new Error('播放记录与媒体不匹配');
  if(media)this.updateSnapshot(state,media);
  const snapshot=media??state.snapshots.find(item=>item.id===value.mediaId);
  state.progress=state.progress.filter(({value:old,media:original})=>{
   if(old.mediaId===value.mediaId){
    if((old.episodeId??'')===(value.episodeId??''))return false;
    if(value.mediaId.startsWith('huangguo:')&&value.episodeNumber&&old.episodeNumber===value.episodeNumber)return false;
   }
   if(!snapshot||(!old.episodeId?.startsWith('hub0:')&&!old.mediaId.startsWith('hub:')))return true;
   const [resolved]=matchResumeHistory(snapshot,[old],original);
   return !resolved||resolved.episodeId!==value.episodeId;
  });
  state.progress.push({value,media:snapshot});
  this.write(state);
 }
 /** 只为仍存在的旧历史补充缺失快照，不覆盖等待期间产生的新资料。 */
 restoreMissingSnapshots(candidates:Media[]):number {
  if(!candidates.length)return 0;
  const state=this.read(),existing=new Set(state.snapshots.map(item=>item.id)),missing=new Set(state.progress.filter(item=>!item.media).map(item=>item.value.mediaId)),restored=new Map<string,Media>(),embedded=new Map<string,{media:Media;updatedAt:number}>();
  for(const item of state.progress)if(item.media&&(!embedded.has(item.value.mediaId)||embedded.get(item.value.mediaId)!.updatedAt<item.value.updatedAt))embedded.set(item.value.mediaId,{media:item.media,updatedAt:item.value.updatedAt});
  for(const media of candidates)if(missing.has(media.id)&&!existing.has(media.id)&&!restored.has(media.id))restored.set(media.id,embedded.get(media.id)?.media??media);
  if(!restored.size)return 0;
  state.snapshots.push(...restored.values());state.progress=state.progress.map(item=>({...item,media:item.media??restored.get(item.value.mediaId)}));this.write(state);return restored.size;
 }
 /** 异步详情返回后只合并仍未变更的剧集字段，不能回退播放进度或复活已删记录。 */
 enrichProgress(observed:WatchProgress,resolved:WatchProgress,original:Media,details:Media):void {
  this.enrichProgressBatch([{observed,resolved,original,details}]);
 }
 /** 一轮历史补全共用一次媒体库读取和写入，仍逐项检查过期结果。 */
 enrichProgressBatch(entries:ProgressEnrichment[]):void {
  if(!entries.length)return;
  const state=this.read(),key=(value:WatchProgress)=>JSON.stringify([value.mediaId,value.episodeId??'']);
  const progress=new Map<string,State['progress'][number]>();
  for(const item of state.progress){const id=key(item.value);if(!progress.has(id))progress.set(id,item);}
  const snapshots=new Map<string,Media>();let changed=false;
  for(const {observed,resolved,original,details} of entries){
   const item=progress.get(key(observed));if(!item)continue;
   const current={...item.value};
   for(const field of ['episodeNumber','episodeCount','episodeLabel'] as const){if(current[field]===observed[field]&&resolved[field]!==observed[field]){if(field==='episodeLabel')current.episodeLabel=resolved.episodeLabel;else if(field==='episodeNumber')current.episodeNumber=resolved.episodeNumber;else current.episodeCount=resolved.episodeCount;changed=true;}}
   item.value=current;
   const media=snapshots.get(observed.mediaId)??item.media;
   if(details.id===original.id&&media&&JSON.stringify(media)===JSON.stringify(original)&&JSON.stringify(original)!==JSON.stringify(details)){snapshots.delete(details.id);snapshots.set(details.id,retainStatus(details,original));changed=true;}
  }
  if(!changed)return;
  if(snapshots.size){state.snapshots=state.snapshots.filter(item=>!snapshots.has(item.id));state.snapshots.push(...snapshots.values());state.favorites=state.favorites.map(item=>({...item,media:snapshots.get(item.media.id)??item.media}));state.progress=state.progress.map(item=>({...item,media:snapshots.get(item.value.mediaId)??item.media}));}
  this.write(state);
 }

 /** 切换来源时合并同名同类型的进度，剧集按集数映射且最新记录优先。 */
 mergeHistory(current:Media):void {
  const state=this.read();
  this.updateSnapshot(state,current);
  const matching=state.progress.filter(item=>item.media?.title===current.title&&item.media.kind===current.kind).sort((a,b)=>b.value.updatedAt-a.value.updatedAt);
  const merged=new Map<string,{media:Media;value:WatchProgress}>();
  const episodeNumber=(value?:string)=>{const match=/第\s*0*(\d+)\s*集/.exec(value??'');return match?Number(match[1]):undefined;};
  for(const item of matching){let episodeId=item.value.episodeId;if(current.kind==='movie')episodeId=undefined;else {const n=item.value.episodeNumber??episodeNumber(item.value.episodeLabel)??episodeNumber(episodeId);if(n!==undefined)episodeId=current.playbackOptions.find(option=>episodeNumber(option.label)===n)?.id??episodeId;}const key=episodeId??'';if(!merged.has(key))merged.set(key,{media:current,value:{...item.value,mediaId:current.id,episodeId}});}
  const ids=new Set(matching.map(item=>item.value.mediaId));state.progress=state.progress.filter(item=>!ids.has(item.value.mediaId));state.progress.push(...merged.values());this.write(state);
 }
 history():{media?:Media;value:WatchProgress}[] {return this.read().progress.sort((a,b)=>b.value.updatedAt-a.value.updatedAt);}
 /** 首页按名称和类型归并未看完的影片，并遵守最近一条记录的隐藏状态。 */
 continueWatching(excludedSourceIds:ReadonlySet<string>=new Set()):{media:Media;value:WatchProgress;railProgress:number}[] {
  return this.continueWatchingFromHistory(this.history(),excludedSourceIds);
 }
 /** 首页使用同一份本地快照，避免分别读取和解析整个媒体库。 */
 homeSnapshot(excludedHistory:ReadonlySet<string>=new Set(),excludedFavorites:ReadonlySet<string>=new Set()):{searches:string[];continued:{media:Media;value:WatchProgress;railProgress:number}[];favorites:Media[]} {
  const state=this.readLibrary();
  return {
   searches:state.searches.sort((a,b)=>b.updatedAt-a.updatedAt).slice(0,12).map(item=>item.query),
   continued:this.continueWatchingFromHistory(state.progress.sort((a,b)=>b.value.updatedAt-a.value.updatedAt),excludedHistory),
   favorites:state.favorites.sort((a,b)=>b.createdAt-a.createdAt).map(item=>item.media).filter(item=>!excludedFavorites.has(item.sourceId)),
  };
 }
 private continueWatchingFromHistory(history:State['progress'],excludedSourceIds:ReadonlySet<string>):{media:Media;value:WatchProgress;railProgress:number}[] {
  const seen=new Set<string>(), result:{media:Media;value:WatchProgress;railProgress:number}[]=[],railProgress=new Map<string,number>(),latestByMedia=new Map<string,WatchProgress>();
  // Flutter 首页先按更新时间倒序读取，再依次写入同媒体 ID；较早记录会覆盖较新记录。
  for(const item of history){railProgress.set(item.value.mediaId,progressFraction(item.value));if(!latestByMedia.has(item.value.mediaId))latestByMedia.set(item.value.mediaId,item.value);}
  for(const item of history){
   const media=item.media, value=item.value;
   if(!media||excludedSourceIds.has(media.sourceId)||value.durationMs>0&&value.positionMs/value.durationMs>=0.95)continue;
   const key=`${media.kind}:${media.title.trim().toLowerCase()}`;
   if(seen.has(key))continue;
   seen.add(key);
   if(!latestByMedia.get(media.id)?.isHidden)result.push({media,value,railProgress:railProgress.get(media.id)??0});
  }
  return result;
 }
 removeHistory(mediaId:string):void {const state=this.read();state.progress=state.progress.filter(item=>item.value.mediaId!==mediaId);this.write(state);}
 clearHistory():void {const state=this.read();state.progress=[];this.write(state);}
 /** All snapshots are evidence when deciding whether a legacy Hub cover is unambiguous. */
 snapshots():Media[]{return this.read().snapshots;}
 /** 下载时留存来源和剧集元数据，用于无网络时按原 ID 恢复进度。 */
 saveDownloadSnapshot(media:Media){
  const state=this.read();this.updateSnapshot(state,media);this.write(state);
 }
 /** Remove just this season. The watermark prevents stale remote episodes from reviving it. */
 removeSeason(id:string,until=Date.now()){
  const state=this.read();this.dropSeason(state,id,until);this.write(state);
 }
 private dropSeason(state:State,id:string,until:number){
  const deleted=state.removedSeasons??={};
  deleted[id]=Math.max(deleted[id]??0,until);
  state.progress=state.progress.filter(row=>row.value.mediaId!==id||row.value.updatedAt>until);
 }
 /** Apply only records whose source and episode identities agree. Time values are milliseconds. */
 applyHubMedia(records:SyncEnvelope[],sources:StoredSource[],sha256:(value:string)=>string,dramaBase?:string,missing=false):void {
  const state=this.read();
  const dramaKey=dramaBase?hubSourceKey(dramaBase,sha256):undefined;
  const text=(value:unknown)=>typeof value==='string'?value.trim():'';
  const integer=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?Math.trunc(value):0;
  const tombstones=new Map<string,number>();
  for(const row of records)if(row.deleted&&row.entity==='progress'){
   tombstones.set(row.key,Math.max(row.updatedAt,tombstones.get(row.key)??-1));
  }
  let changed=false;
  for(const item of records){
   if(!['favorite','history','progress'].includes(item.entity))continue;
   let parts:string[];try{parts=item.key.split(':').map(decodeURIComponent);}catch{continue;}
   if(![2,4].includes(parts.length)||parts.some(v=>!v))continue;
   const [sourceKey,vodId,rawLine,rawIndex]=parts,p=item.payload??{},video=(p.video&&typeof p.video==='object'?p.video:{}) as Record<string,unknown>;
   if((video.remoteId!=null&&video.remoteId!==vodId)||(p.source_key!=null&&p.source_key!==sourceKey))continue;
   if(text(p.source_api)){try{if(hubSourceKey(text(p.source_api),sha256)!==sourceKey)continue;}catch{continue;}}
   const drama=sourceKey===dramaKey;
   if(!drama&&video.sourceId==='huangguo')continue;
   const source=drama?{id:'huangguo',name:'红果短剧'}:sources.find(s=>s.externalId===sourceKey)??sources.find(s=>{try{return hubSourceKey(s.baseUrl,sha256)===sourceKey;}catch{return false;}});
   if(!source)continue;
   const found=state.snapshots.filter(m=>m.sourceId===source.id&&m.remoteId===vodId);
   if(found.length>1&&missing)continue;
   const old=found.at(0),mediaId=old?.id??source.id+':'+vodId;
   if(!old&&state.snapshots.some(m=>m.id===mediaId))continue;
   if(drama&&item.entity==='history'&&item.deleted&&parts.length===2){
    this.dropSeason(state,mediaId,item.updatedAt);changed=true;continue;
   }
   const line=text(p.line_name),index=p.episode_index;
   const verifiedTv=p.cineo_index_base==null&&!!text(p.source_api)&&Number.isInteger(p.line_index)&&typeof p.episode_title==='string'&&video.remoteId===vodId;
   const normalized=(p.cineo_index_base===0||verifiedTv)&&!!line&&Number.isSafeInteger(index)&&Number(index)>=0;
   if(rawLine&&(!/^\d+$/.test(rawIndex)||normalized&&(line!==rawLine||Number(index)!==Number(rawIndex))))continue;
   if(drama&&item.entity!=='favorite'&&(parts.length!==4||item.deleted||!normalized||line!=='红果短剧'||item.updatedAt<=(state.removedSeasons?.[mediaId]??-1)))continue;
   const category=drama?'短剧':text(video.category)||text(p.category),poster=text(video.posterUrl),title=text(p.title)||text(video.title);
   const year=Number(video.year)>0?Number(video.year):Number(p.year)||0;
   const media:Media={
    id:mediaId,sourceId:source.id,sourceName:source.name,remoteId:vodId,playbackOptions:[],episodes:[],durationMs:integer(p.duration_ms),categoryId:'',
    ...old,title:old?.title&&old.title!=='Hub 媒体'?old.title:title||'Hub 媒体',
    year:old?.year||year,description:old?.description||text(video.description),rating:old?.rating||Number(video.rating)||0,
    kind:old?.playbackOptions?.length?old.kind:drama||p.cineo_media_kind===1||/剧|番|动漫|动画|综艺/.test(category)||!!rawLine||normalized?'series':old?.kind??'movie',
    category:old?.category||category,genres:old?.genres?.length?old.genres:category.split(/[,/， ]+/).filter(Boolean),
    posterUrl:old?.posterUrl||poster,backdropUrl:old?.backdropUrl||poster,
   };
   if(!item.deleted&&JSON.stringify(old)!==JSON.stringify(media)){this.updateSnapshot(state,media);changed=true;}
   if(item.entity==='favorite'){
    if(parts.length!==2)continue;
    const key=this.favoriteKey(),same=(m:Media)=>key(m)===key(media);
    const added=integer(p.added_at)||item.updatedAt;
    if(item.deleted){
     const length=state.favorites.length;
     state.favorites=state.favorites.filter(row=>!same(row.media)||row.createdAt>item.updatedAt);
     if(length!==state.favorites.length)changed=true;
    }else if(!state.favorites.some(row=>same(row.media)&&row.createdAt>=added)){
     state.favorites=state.favorites.filter(row=>row.media.id!==mediaId);
     state.favorites.push({media,createdAt:added});changed=true;
    }
    continue;
   }
   const number=normalized?Number(index)+1:rawIndex==null?undefined:Number(rawIndex);
   const id=normalized?'hub0:'+syncEncode(line)+':'+index:rawLine?rawLine+':'+number:undefined;
   if(!item.deleted&&normalized&&(tombstones.get(sourceKey+':'+syncEncode(vodId)+':'+syncEncode(line)+':'+index)??-1)>=item.updatedAt)continue;
   // A bare progress tombstone carries only the encoded line and zero-based index.
   const removedId=item.deleted&&item.entity==='progress'&&rawLine&&!normalized
    ?'hub0:'+syncEncode(rawLine)+':'+rawIndex:undefined;
   const candidates=state.progress.filter(({value:v})=>{
    if(v.mediaId!==mediaId)return false;
    if(drama)return v.episodeNumber===number;
    if(normalized)return v.lineName===line&&v.episodeNumber===number;
    return v.episodeId===id||(removedId!==undefined&&v.episodeId===removedId);
   });
   if(!drama&&candidates.length>1)continue;
   const existing=candidates.sort((a,b)=>b.value.updatedAt-a.value.updatedAt)[0]?.value;
   if(item.deleted){
    if(!existing||existing.updatedAt>item.updatedAt)continue;
    const generated=existing.hubOwned||existing.episodeId?.startsWith('hub0:');
    const exact=missing&&p.cineo_index_base===0&&video.remoteId===vodId&&!!text(p.source_api)&&existing.updatedAt===item.updatedAt&&existing.positionMs===p.position_ms&&existing.durationMs===p.duration_ms;
    if(!generated&&!exact)continue;
    state.progress=state.progress.filter(row=>row.value!==existing);changed=true;continue;
   }
   if(existing&&existing.updatedAt>=item.updatedAt)continue;
   const known=candidates.map(row=>row.value.episodeId).find(e=>e&&!e.startsWith('ep-'));
   const episodeId=drama?text(p.episode_video_id)||known||'ep-'+number:existing?.episodeId??id;
   const value:WatchProgress={mediaId,episodeId,episodeLabel:text(p.episode_title)||rawLine,lineName:normalized?line:undefined,episodeNumber:number,episodeCount:existing?.episodeCount,positionMs:integer(p.position_ms),durationMs:integer(p.duration_ms),updatedAt:item.updatedAt,isHidden:existing?.isHidden??false,hubOwned:existing?.hubOwned??!existing};
   state.progress=state.progress.filter(row=>!candidates.includes(row));state.progress.push({media,value});changed=true;
  }
  if(changed){this.deduplicate(state);this.write(state);}
 }
 searches():string[] {return this.read().searches.sort((a,b)=>b.updatedAt-a.updatedAt).map(item=>item.query);}
 addSearch(query:string,now=Date.now()):void {query=query.trim();if(!query)return;const state=this.read();state.searches=state.searches.filter(item=>item.query!==query);state.searches.push({query,updatedAt:now});this.write(state);}
}
