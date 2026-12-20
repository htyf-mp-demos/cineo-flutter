import * as RNFS from '@dr.pogodin/react-native-fs';
import QuickCrypto from 'react-native-quick-crypto';
import type {TmdbCacheIO} from '../core/tmdbCache';

const root=`${RNFS.DocumentDirectoryPath}/__htyf_cineo_tmdb_cache__`;
/** 只访问本小程序专用缓存根目录，绝不接受外部路径。 */
export function createTmdbCacheIO():TmdbCacheIO {
 let counter=0;const locks=new Map<string,Promise<void>>();
 const path=(relative:string)=>{if(relative!=='overrides.json'&&!/^(metadata|images)\/[a-f0-9]{64}\.(json|bin|stamp\.json)$/.test(relative))throw new Error('无效的 TMDB 缓存路径');return `${root}/${relative}`;};
 const prepare=async()=>{await RNFS.mkdir(`${root}/metadata`,{NSURLIsExcludedFromBackupKey:true});await RNFS.mkdir(`${root}/images`,{NSURLIsExcludedFromBackupKey:true});};
 const locked=async<T,>(key:string,action:()=>Promise<T>):Promise<T>=>{const previous=locks.get(key)??Promise.resolve();const next=previous.catch(()=>{}).then(action),barrier=next.then(()=>{},()=>{});locks.set(key,barrier);try{return await next;}finally{if(locks.get(key)===barrier)locks.delete(key);}};
 const recover=async(target:string)=>{const backup=`${target}.bak`;if(!await RNFS.exists(target)&&await RNFS.exists(backup))await RNFS.moveFile(backup,target);};
 const replace=async(tmp:string,target:string)=>{const backup=`${target}.bak`;await recover(target);if(await RNFS.exists(backup))await RNFS.unlink(backup);const hadOld=await RNFS.exists(target);if(hadOld)await RNFS.moveFile(target,backup);try{await RNFS.moveFile(tmp,target);}catch(error){if(hadOld)await recover(target);throw error;}if(hadOld&&await RNFS.exists(backup))await RNFS.unlink(backup);};
 return {
  hash:value=>QuickCrypto.createHash('sha256').update(value).digest('hex'),
  read:async relative=>{const target=path(relative);return locked(relative,async()=>{await recover(target);return await RNFS.exists(target)?RNFS.readFile(target,'utf8'):undefined;});},
  write:async(relative,contents)=>{const target=path(relative);await locked(relative,async()=>{await prepare();const tmp=`${target}.${Date.now()}-${counter++}.tmp`;try{await RNFS.writeFile(tmp,contents,'utf8');await replace(tmp,target);}finally{if(await RNFS.exists(tmp))await RNFS.unlink(tmp);}});},
  exists:relative=>locked(relative,async()=>{const target=path(relative);await recover(target);return RNFS.exists(target);}),
  download:async(url,relative)=>{const target=path(relative);await locked(relative,async()=>{await prepare();const tmp=`${target}.${Date.now()}-${counter++}.tmp`;try{const result=await RNFS.downloadFile({fromUrl:url,toFile:tmp}).promise;if(result.statusCode<200||result.statusCode>=300)throw new Error(`TMDB 图片下载失败 (HTTP ${result.statusCode})`);const info=await RNFS.stat(tmp);if(!info.isFile()||Number(info.size)<=0)throw new Error('TMDB 图片为空');await replace(tmp,target);}finally{if(await RNFS.exists(tmp))await RNFS.unlink(tmp);}});},
  list:async()=>{await prepare();const result:{path:string;size:number}[]=[];for(const directory of ['metadata','images']){const folder=`${root}/${directory}`;for(const item of await RNFS.readDir(folder)){if(!item.name.endsWith('.bak'))continue;const relative=`${directory}/${item.name.slice(0,-4)}`;if(!/^(metadata|images)\/[a-f0-9]{64}\.(json|bin|stamp\.json)$/.test(relative))continue;await locked(relative,()=>recover(path(relative)));}for(const item of await RNFS.readDir(folder))if(item.isFile())result.push({path:`${directory}/${item.name}`,size:Number(item.size)});}await locked('overrides.json',()=>recover(path('overrides.json')));const overrides=path('overrides.json');if(await RNFS.exists(overrides))result.push({path:'overrides.json',size:Number((await RNFS.stat(overrides)).size)});return result;},
  remove:async relative=>{const target=path(relative);await locked(relative,async()=>{if(await RNFS.exists(target))await RNFS.unlink(target);if(await RNFS.exists(`${target}.bak`))await RNFS.unlink(`${target}.bak`);});},
  absolute:path,
 };
}
