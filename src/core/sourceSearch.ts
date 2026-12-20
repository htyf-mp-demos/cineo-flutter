import type {Media} from './macCms';
import type {StoredSource} from './sourceStore';
/** 一次站点搜索完成后的增量结果；失败的站点也计入进度。 */
export interface SourceSearchProgress {searched:number;total:number;matches:Media[];isComplete:boolean}
/** 搜索启用的非成人 API 来源，最多并发 12 个；调用方通过 isCurrent 丢弃过期结果。 */
export async function searchOtherSources(media:Media,sources:StoredSource[],search:(source:StoredSource,query:string)=>Promise<Media[]>,onProgress:(progress:SourceSearchProgress)=>void,isCurrent:()=>boolean=()=>true):Promise<void>{
 const candidates=sources.filter(s=>s.enabled&&s.id!==media.sourceId&&(s.type==='macCmsApi'||s.type==='jsonApi')&&!s.isAdult);
 let next=0,searched=0; if(isCurrent())onProgress({searched:0,total:candidates.length,matches:[],isComplete:candidates.length===0});
 const worker=async()=>{while(isCurrent()) {const i=next++;if(i>=candidates.length)return;let matches:Media[]=[];try{matches=await search(candidates[i],media.title);}catch{/* 源项目将单个站点失败计作空结果，其他站点继续。 */}if(!isCurrent())return;searched++;onProgress({searched,total:candidates.length,matches,isComplete:searched===candidates.length});}};
 await Promise.all(Array.from({length:Math.min(12,candidates.length)},worker));
}
