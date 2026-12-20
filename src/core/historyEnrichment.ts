import type {Media} from './macCms';
import type {WatchProgress} from './mediaStore';
import {resolveHistoryMetadata} from './historyDisplay.ts';

export interface HistoryEntry {media:Media;value:WatchProgress}

/** 限制旧历史详情并发；页面失效后不启动剩余请求，也不返回旧批次。 */
export async function resolveHistoryEntries(
 entries:HistoryEntry[],
 detail:(media:Media,index:number)=>Promise<Media|null>,
 isCurrent:()=>boolean=()=>true,
 concurrency=12,
 isEntryCurrent:(entry:HistoryEntry)=>boolean=()=>true,
):Promise<HistoryEntry[]|undefined>{
 const result=entries.slice();let next=0;
 const worker=async()=>{while(isCurrent()){
  const index=next++;if(index>=entries.length)return;
  const entry=entries[index];
  if(entry.value.episodeId==null||(entry.value.episodeNumber!=null&&entry.value.episodeCount!=null)||!isEntryCurrent(entry))continue;
  let details:Media|null=null;
  try{details=await detail(entry.media,index);}catch{/* 离线时保留快照，并尝试旧剧集 ID。 */}
  if(!isCurrent())return;
  result[index]={media:details??entry.media,value:resolveHistoryMetadata(entry.value,details)};
 }};
 await Promise.all(Array.from({length:Math.min(entries.length,Math.max(1,Math.floor(concurrency)||1))},worker));
 return isCurrent()?result.map((entry,index)=>entry===entries[index]||isEntryCurrent(entries[index])?entry:entries[index]):undefined;
}
