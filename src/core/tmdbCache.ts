import type {TmdbDetails,TmdbMatch} from './tmdb';
import type {TmdbCache} from './tmdbRepository';

/** 只接受缓存根目录内的相对路径；实现负责临时文件写入及替换。 */
export interface TmdbCacheIO {
 hash(value:string):string;
 read(path:string):Promise<string|undefined>;
 write(path:string,contents:string):Promise<void>;
 exists(path:string):Promise<boolean>;
 download(url:string,path:string):Promise<void>;
 list():Promise<{path:string;size:number}[]>;
 remove(path:string):Promise<void>;
 absolute(path:string):string;
}
type Json=Record<string,unknown>;
const object=(value:unknown):value is Json=>!!value&&typeof value==='object'&&!Array.isArray(value);
const isMatch=(value:unknown):value is TmdbMatch=>object(value)&&typeof value.id==='number'&&(value.mediaType==='movie'||value.mediaType==='tv')&&['title','originalTitle','overview','posterUrl','backdropUrl'].every(key=>typeof value[key]==='string')&&typeof value.rating==='number';
const isDetails=(value:unknown):value is TmdbDetails=>isMatch(value)&&object(value)&&['preview','base','enriched'].includes(String(value.level))&&typeof value.releaseDate==='string'&&Array.isArray(value.genres)&&Array.isArray(value.cast)&&Array.isArray(value.seasons)&&value.seasons.every(item=>object(item)&&Array.isArray(item.episodes)&&typeof item.posterUrl==='string'&&item.episodes.every((episode:unknown)=>object(episode)&&typeof episode.stillUrl==='string'))&&value.cast.every(item=>object(item)&&typeof item.profileUrl==='string')&&value.genres.every(item=>typeof item==='string');
const sensitive=(key:string)=>/token|authorization|apikey|bearer/.test(key.toLowerCase().replace(/[^a-z0-9]/g,''));
function sanitized(value:unknown):unknown{if(Array.isArray(value))return value.map(sanitized);if(object(value))return Object.fromEntries(Object.entries(value).filter(([key])=>!sensitive(key)).map(([key,item])=>[key,sanitized(item)]));return value;}
/** 文件元数据与图片缓存，手动匹配默认不随缓存清理而删除。 */
export class TmdbFileCache implements TmdbCache {
 private readonly inFlight=new Map<string,Promise<void>>();
 private readonly metadataWrites=new Set<Promise<void>>();
 private overrideWrites:Promise<void>=Promise.resolve();
 private maintenance:Promise<void>=Promise.resolve();
 private maintenanceVersion=0;
 private generation=0;
 constructor(private readonly io:TmdbCacheIO,private readonly clock:()=>number=Date.now){}
 /** 清理前启动的元数据请求不能在清理后重新填充缓存。 */
 epoch():number{return this.generation;}
 private runMaintenance<T>(action:()=>Promise<T>,invalidate:boolean):Promise<T>{
  if(invalidate)this.generation++;this.maintenanceVersion++;
  const prior=this.maintenance,writes=[...this.metadataWrites],overrides=this.overrideWrites,images=[...this.inFlight.values()];
  const operation=prior.then(async()=>{await Promise.all([overrides,...writes.map(task=>task.catch(()=>{})),...images.map(task=>task.catch(()=>{}))]);return action();});
  this.maintenance=operation.then(()=>{},()=>{});return operation;
 }
 private path(kind:'metadata'|'images',key:string,suffix:string):string{if(!key.trim())throw new Error('缓存键不能为空');const hash=this.io.hash(key);if(!/^[a-f0-9]{64}$/.test(hash))throw new Error('无效缓存哈希');return `${kind}/${hash}.${suffix}`;}
 private ttl(value:number):number{if(!Number.isFinite(value)||value<=0)throw new Error('缓存有效期必须为正数');return value;}
 private async json(path:string):Promise<Json|undefined>{try{const raw=await this.io.read(path);if(raw===undefined)return undefined;const value:unknown=JSON.parse(raw);return object(value)?value:undefined;}catch{return undefined;}}
 private valid(record:Json|undefined,maxAgeMs?:number):boolean{if(!record||typeof record.expiresAt!=='number'||record.expiresAt<=this.clock())return false;return maxAgeMs===undefined||typeof record.cachedAt!=='number'||record.cachedAt+maxAgeMs>this.clock();}
 async getDetails(mediaId:string):Promise<TmdbDetails|undefined>{const record=await this.json(this.path('metadata',mediaId,'json'));return this.valid(record)&&isDetails(record?.data)?record.data:undefined;}
 async putDetails(mediaId:string,details:TmdbDetails,ttlMs:number,expectedEpoch=this.generation):Promise<void>{const gate=this.maintenance;const operation=gate.then(async()=>{if(expectedEpoch!==this.generation)return;const now=this.clock();await this.io.write(this.path('metadata',mediaId,'json'),JSON.stringify({version:1,mediaId,cachedAt:now,expiresAt:now+this.ttl(ttlMs),data:sanitized(details)}));});this.metadataWrites.add(operation);try{await operation;}finally{this.metadataWrites.delete(operation);}}
 async getOverride(mediaId:string):Promise<TmdbMatch|undefined>{if(!mediaId.trim())throw new Error('缓存键不能为空');const record=await this.json('overrides.json');const value=record?.[mediaId];return isMatch(value)?value:undefined;}
 async setOverride(mediaId:string,match:TmdbMatch):Promise<void>{if(!mediaId.trim())throw new Error('缓存键不能为空');const gate=this.maintenance;const operation=this.overrideWrites.catch(()=>{}).then(()=>gate).then(async()=>{const record=await this.json('overrides.json')??{};Object.defineProperty(record,mediaId,{value:sanitized(match),enumerable:true,writable:true,configurable:true});await this.io.write('overrides.json',JSON.stringify(record));});this.overrideWrites=operation;await operation;}
 async removeOverride(mediaId:string):Promise<void>{if(!mediaId.trim())throw new Error('缓存键不能为空');const gate=this.maintenance;const operation=this.overrideWrites.catch(()=>{}).then(()=>gate).then(async()=>{const record=await this.json('overrides.json')??{};if(Object.prototype.hasOwnProperty.call(record,mediaId)){delete record[mediaId];await this.io.write('overrides.json',JSON.stringify(record));}});this.overrideWrites=operation;await operation;}
 async getCachedImagePath(url:string):Promise<string|undefined>{const file=this.path('images',url,'bin'),stamp=await this.json(this.path('images',url,'stamp.json'));return this.valid(stamp)&&await this.io.exists(file)?this.io.absolute(file):undefined;}
 async cacheImage(url:string,ttlMs:number):Promise<void>{let parsed:URL;try{parsed=new URL(url);if(!parsed.hostname||!['http:','https:'].includes(parsed.protocol))throw new Error();}catch{throw new Error('图片地址无效');}const ttl=this.ttl(ttlMs),generation=this.generation,version=this.maintenanceVersion,gate=this.maintenance;await gate;if(generation!==this.generation||version!==this.maintenanceVersion)return;if(await this.getCachedImagePath(url))return;if(generation!==this.generation||version!==this.maintenanceVersion)return;const existing=this.inFlight.get(url);if(existing)return existing;const task=(async()=>{const file=this.path('images',url,'bin'),stamp=this.path('images',url,'stamp.json');await this.io.download(url,file);const now=this.clock();await this.io.write(stamp,JSON.stringify({cachedAt:now,expiresAt:now+ttl}));})();this.inFlight.set(url,task);try{await task;}finally{this.inFlight.delete(url);}}
 async stats():Promise<{totalBytes:number;metadataCount:number;imageCount:number;overrideCount:number}>{const files=await this.io.list(),overrides=await this.json('overrides.json')??{};return {totalBytes:files.reduce((sum,file)=>sum+file.size,0),metadataCount:files.filter(file=>/^metadata\/[a-f0-9]{64}\.json$/.test(file.path)).length,imageCount:files.filter(file=>/^images\/[a-f0-9]{64}\.bin$/.test(file.path)).length,overrideCount:Object.keys(overrides).length};}
 async clearExpired(maxAgeMs?:number):Promise<number>{if(maxAgeMs!==undefined)this.ttl(maxAgeMs);return this.runMaintenance(async()=>{const files=await this.io.list(),paths=new Set(files.map(item=>item.path));let removed=0;for(const file of files){const metadata=/^metadata\/[a-f0-9]{64}\.json$/.test(file.path),stamp=/^images\/[a-f0-9]{64}\.stamp\.json$/.test(file.path);if(!metadata&&!stamp)continue;if(this.valid(await this.json(file.path),maxAgeMs))continue;if(stamp){const image=file.path.replace(/\.stamp\.json$/,'.bin');if(paths.has(image)){await this.io.remove(image);removed++;}}await this.io.remove(file.path);removed++;}return removed;},false);}
 async clearAll(includeOverrides=false):Promise<void>{await this.runMaintenance(async()=>{for(const item of await this.io.list()){if(/^(metadata|images)\/[a-f0-9]{64}\.(json|bin|stamp\.json)$/.test(item.path)||(includeOverrides&&item.path==='overrides.json'))await this.io.remove(item.path);}},true);}
}
