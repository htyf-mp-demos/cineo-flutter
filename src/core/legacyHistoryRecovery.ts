import type {Media} from './macCms';
import type {MediaStore} from './mediaStore';
import type {StoredSource} from './sourceStore';
import {demoMedia} from './demo.ts';

/** 缺少媒体快照的旧记录先查内置目录，再从启用的 API 站点恢复；网络失败时保留原始历史。 */
export async function restoreLegacyHistory(
 store:MediaStore,
 getSources:()=>StoredSource[],
 detail:(source:StoredSource,id:string)=>Promise<Media|null>,
 includeAdult:boolean,
 isCurrent:()=>boolean=()=>true,
):Promise<number>{
 if(!isCurrent())return 0;
 const allowed=(source:StoredSource)=>source.enabled&&(!source.isAdult||includeAdult)&&(source.type==='macCmsApi'||source.type==='jsonApi');
 const sources=getSources(),seen=new Set<string>(),local:Media[]=[],requests:{source:StoredSource;remoteId:string;mediaId:string}[]=[];
 for(const entry of store.history()){
  if(entry.media||seen.has(entry.value.mediaId))continue;
  const mediaId=entry.value.mediaId,demo=demoMedia.find(item=>item.id===mediaId);
  if(demo){seen.add(mediaId);local.push(demo);continue;}
  const separator=mediaId.indexOf(':');
  if(separator<1||separator===mediaId.length-1)continue;
  const source=sources.find(item=>item.id===mediaId.slice(0,separator));if(!source||!allowed(source))continue;
  seen.add(mediaId);requests.push({source,remoteId:mediaId.slice(separator+1),mediaId});
 }
 let next=0;const recovered:{source:StoredSource;media:Media}[]=[];
 const worker=async()=>{while(isCurrent()){
  const index=next++;if(index>=requests.length)return;
  const request=requests[index];try{const media=await detail(request.source,request.remoteId);if(isCurrent()&&media&&media.id===request.mediaId&&media.sourceId===request.source.id&&media.remoteId===request.remoteId)recovered.push({source:request.source,media});}catch{/* 单个来源不可用不影响其他历史。 */}
 }};
 await Promise.all(Array.from({length:Math.min(12,requests.length)},worker));
 if(!isCurrent()||(!local.length&&!recovered.length))return 0;
 // 请求结束后再次确认来源仍启用、类型和地址未更改且仍允许访问。
 const latest=getSources(),valid=recovered.filter(({source})=>latest.some(item=>item.id===source.id&&item.type===source.type&&item.baseUrl===source.baseUrl&&allowed(item))).map(item=>item.media);
 return isCurrent()?store.restoreMissingSnapshots([...local,...valid]):0;
}
