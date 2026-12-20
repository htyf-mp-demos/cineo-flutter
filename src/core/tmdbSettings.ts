import type {SecureStorage} from './secureStorage';
import {HubSecureCredentials} from './hubCredentials.ts';

export interface TmdbRequestConfig {token:string;language:string;includeAdult:boolean}
export interface TmdbSettingsStatus {configured:boolean;cloudManaged:boolean;language:string;includeAdult:boolean}
const tokenKey='cineo.tmdb.api_token';

/** 令牌只在安全存储和请求内存中出现，状态不暴露令牌。 */
export class TmdbSettings {
 constructor(private readonly secure:SecureStorage){}
 private async resolve():Promise<{token:string|null;cloudManaged:boolean;language:string;includeAdult:boolean}>{
  const cloud=await new HubSecureCredentials(this.secure).cloudSettings();
  if(cloud)return {token:cloud.tmdbKey?.trim()||null,cloudManaged:true,language:cloud.language,includeAdult:cloud.includeAdult};
  const managed=await this.secure.get('cineo.hub.cloud_settings_managed')==='true';
  if(managed){const [token,language,adult]=await Promise.all([this.secure.get('cineo.hub.cloud_tmdb_key'),this.secure.get('cineo.hub.tmdb_language'),this.secure.get('cineo.hub.include_adult')]);return {token:token?.trim()||null,cloudManaged:true,language:language??'zh-CN',includeAdult:adult==='true'};}
  return {token:(await this.secure.get(tokenKey))?.trim()||null,cloudManaged:false,language:'zh-CN',includeAdult:false};
 }
 async status():Promise<TmdbSettingsStatus>{const {token,cloudManaged,language,includeAdult}=await this.resolve();return {configured:!!token,cloudManaged,language,includeAdult};}
 async requestConfig():Promise<TmdbRequestConfig|null>{const {token,language,includeAdult}=await this.resolve();return token?{token,language,includeAdult}:null;}
 async saveToken(value:string):Promise<void>{const token=value.trim();if(!token)throw new Error('请输入 TMDB API Token');if((await this.resolve()).cloudManaged)throw new Error('TMDB 设置由云端管理');await this.secure.set(tokenKey,token);}
 async clearToken():Promise<void>{if((await this.resolve()).cloudManaged)throw new Error('TMDB 设置由云端管理');await this.secure.remove(tokenKey);}
}
