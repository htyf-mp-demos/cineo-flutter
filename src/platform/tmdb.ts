import {storage} from '../core/storage';
import {requireSecureStorage} from '../core/secureStorage';
import {TmdbSettings} from '../core/tmdbSettings';
import {TmdbFileCache} from '../core/tmdbCache';
import {TmdbMetadataRepository} from '../core/tmdbRepository';
import {createTmdbCacheIO} from './tmdbCacheIO';

const retentionKey='tmdb.cache.retentionDays';
export const tmdbCache=new TmdbFileCache(createTmdbCacheIO());
/** 与源项目一致，默认保留 30 天；这是非敏感配置。 */
export function tmdbRetentionDays():number {const days=storage.getNumber(retentionKey);return typeof days==='number'&&Number.isInteger(days)&&days>0?days:30;}
export function setTmdbRetentionDays(days:number):void {if(!Number.isInteger(days)||days<=0)throw new Error('缓存保留天数必须为正整数');storage.set(retentionKey,days);}
/** 密钥只从宿主安全存储按需读取；不可用时不发起远程请求。 */
export const tmdbSettings:TmdbSettings|null=(()=>{try{return new TmdbSettings(requireSecureStorage());}catch{return null;}})();
async function readConfig(){try{return await tmdbSettings?.requestConfig()??null;}catch{return null;}}
/** 只暴露是否可用，不向组件传递或持久化令牌。 */
export async function tmdbConfigured():Promise<boolean>{return (await readConfig())!==null;}
export const tmdbMetadata=new TmdbMetadataRepository(tmdbCache,readConfig,()=>tmdbRetentionDays()*24*60*60*1000);
