import type {Media} from './macCms';
import {TmdbClient,type TmdbDetails,type TmdbMatch,type TmdbType} from './tmdb.ts';
import type {TmdbRequestConfig} from './tmdbSettings';

/** 缓存接口只保存非敏感元数据；凭据由安全存储接口另行提供。 */
export interface TmdbCache {
 getDetails(mediaId:string):Promise<TmdbDetails|undefined>;
 putDetails(mediaId:string,details:TmdbDetails,ttlMs:number,expectedEpoch?:number):Promise<void>;
 epoch?():number;
 getOverride(mediaId:string):Promise<TmdbMatch|undefined>;
 setOverride(mediaId:string,match:TmdbMatch):Promise<void>;
 getCachedImagePath(url:string):Promise<string|undefined>;
 cacheImage(url:string,ttlMs:number):Promise<void>;
}
type Client=Pick<TmdbClient,'findBestMatch'|'search'|'getDetails'|'getEnrichedDetails'>;
/** 分阶段加载预览、详情与演职员，缓存始终保留原始远程图片地址。 */
export class TmdbMetadataRepository {
 private readonly revisions=new Map<string,number>();
 private readonly writes=new Map<string,Promise<void>>();
 constructor(private readonly cache:TmdbCache,private readonly readToken:()=>Promise<string|TmdbRequestConfig|null>,private readonly retention:()=>number,private readonly createClient:(token:string,config?:TmdbRequestConfig)=>Client=(token,config)=>new TmdbClient(token,fetch,15000,config?.language??'zh-CN',config?.includeAdult??false)){}
 private revision(id:string):number{return this.revisions.get(id)??0;}
 private advance(id:string):number{const revision=this.revision(id)+1;this.revisions.set(id,revision);return revision;}
 private cacheCurrent(epoch:number|undefined):boolean{return epoch===undefined||this.cache.epoch?.()===epoch;}
 private async localizeCurrent(mediaId:string,details:TmdbDetails,revision:number,epoch:number|undefined,heroOnly=false):Promise<TmdbDetails|undefined>{if(revision!==this.revision(mediaId)||!this.cacheCurrent(epoch))return undefined;const value=await this.localize(details,heroOnly);return revision===this.revision(mediaId)&&this.cacheCurrent(epoch)?value:undefined;}
 private async client():Promise<Client|undefined>{const config=await this.readToken();return config?this.createClient(typeof config==='string'?config:config.token,typeof config==='string'?undefined:config):undefined;}
 async loadCachedForMedia(media:Pick<Media,'id'>):Promise<TmdbDetails|undefined>{const revision=this.revision(media.id),epoch=this.cache.epoch?.(),cached=await this.cache.getDetails(media.id);return cached?this.localizeCurrent(media.id,cached,revision,epoch,true):undefined;}
 async loadPreviewForMedia(media:Media):Promise<TmdbDetails|undefined>{const revision=this.revision(media.id),epoch=this.cache.epoch?.(),cached=await this.cache.getDetails(media.id);if(!this.cacheCurrent(epoch))return undefined;if(cached)return this.localizeCurrent(media.id,cached,revision,epoch,true);const client=await this.client();if(!client)return undefined;const override=await this.cache.getOverride(media.id),match=override??await client.findBestMatch(media.title,{type:media.kind==='series'?'tv':'movie',year:media.year>0?media.year:undefined});if(!match)return undefined;return this.store(media.id,{...match,runtime:undefined,seasons:[],cast:[],genres:[],releaseDate:'',level:'preview'},revision,undefined,epoch);}
 async loadDetailsForMedia(media:Media):Promise<TmdbDetails|undefined>{const revision=this.revision(media.id),epoch=this.cache.epoch?.(),cached=await this.cache.getDetails(media.id);if(!this.cacheCurrent(epoch))return undefined;if(!cached)return this.loadPreviewForMedia(media);if(cached.level!=='preview')return this.localizeCurrent(media.id,cached,revision,epoch);const client=await this.client();return client?this.store(media.id,await client.getDetails(cached),revision,undefined,epoch):this.localizeCurrent(media.id,cached,revision,epoch);}
 async loadEnrichmentForMedia(media:Media):Promise<TmdbDetails|undefined>{const revision=this.revision(media.id),epoch=this.cache.epoch?.();let details=await this.cache.getDetails(media.id);if(!this.cacheCurrent(epoch))return undefined;if(!details||details.level==='preview'){await this.loadDetailsForMedia(media);if(!this.cacheCurrent(epoch))return undefined;details=await this.cache.getDetails(media.id);}if(!details||!this.cacheCurrent(epoch))return undefined;if(details.level==='enriched')return this.localizeCurrent(media.id,details,revision,epoch);const client=await this.client();return client?this.store(media.id,await client.getEnrichedDetails(details),revision,undefined,epoch):this.localizeCurrent(media.id,details,revision,epoch);}
 async search(query:string,type?:TmdbType,year?:number):Promise<TmdbMatch[]>{const client=await this.client();return client?client.search(query,{type,year}):[];}
 async loadMatchDetails(match:TmdbMatch):Promise<TmdbDetails|undefined>{return (await this.client())?.getDetails(match);}
 async selectForMedia(media:Media,match:TmdbMatch):Promise<TmdbDetails|undefined>{const revision=this.advance(media.id),epoch=this.cache.epoch?.(),client=await this.client();if(!client)return undefined;const details=await client.getDetails(match);if(revision!==this.revision(media.id)||!this.cacheCurrent(epoch)||match.matchedSeason!==undefined&&!details.seasons.some(item=>item.seasonNumber===match.matchedSeason))return undefined;return this.store(media.id,details,this.advance(media.id),match,epoch);}
 /** 同一媒体的写入串行化，手动匹配使更早的自动匹配和详情请求失效。 */
 private async store(mediaId:string,details:TmdbDetails,revision:number,override?:TmdbMatch,epoch?:number):Promise<TmdbDetails|undefined>{
  const previous=this.writes.get(mediaId)??Promise.resolve();
  const operation=previous.then(async()=>{
   if(revision!==this.revision(mediaId)||!this.cacheCurrent(epoch))return undefined;
   const ttl=this.retention();if(override)await this.cache.setOverride(mediaId,override);
   if(!this.cacheCurrent(epoch))return undefined;
   await this.cache.putDetails(mediaId,details,ttl,epoch);
   if(revision!==this.revision(mediaId)||!this.cacheCurrent(epoch))return undefined;
   const urls=[details.posterUrl,details.backdropUrl,...details.seasons.flatMap(item=>[item.posterUrl,...item.episodes.map(episode=>episode.stillUrl)]),...details.cast.map(item=>item.profileUrl)].filter(Boolean);
   void Promise.all(urls.map(url=>this.cache.cacheImage(url,ttl).catch(()=>{})));return this.localizeCurrent(mediaId,details,revision,epoch);
  });
  const settled=operation.then(()=>{},()=>{});this.writes.set(mediaId,settled);
  try{return await operation;}finally{if(this.writes.get(mediaId)===settled)this.writes.delete(mediaId);}
 }
 private async localize(details:TmdbDetails,heroOnly=false):Promise<TmdbDetails>{const local=async(url:string)=>{if(!url.trim())return url;const path=await this.cache.getCachedImagePath(url);return path?`file://${encodeURI(path)}`:url;};const [posterUrl,backdropUrl]=await Promise.all([local(details.posterUrl),local(details.backdropUrl)]);if(heroOnly)return {...details,posterUrl,backdropUrl};const seasons=await Promise.all(details.seasons.map(async item=>({...item,posterUrl:await local(item.posterUrl),episodes:await Promise.all(item.episodes.map(async episode=>({...episode,stillUrl:await local(episode.stillUrl)})))})));const cast=await Promise.all(details.cast.map(async item=>({...item,profileUrl:await local(item.profileUrl)})));return {...details,posterUrl,backdropUrl,seasons,cast};}
}
