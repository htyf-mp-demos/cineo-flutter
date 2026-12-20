import type {SecureStorage} from './secureStorage';
import {normalizeHubUrl,type HubCredentials} from './hubApi.ts';

interface Binding {hubUrl:string;deviceId:string;token:string}
interface CloudSettings {tmdbKey:string|null;language:string;includeAdult:boolean}
const URL_KEY='cineo.hub.url.v1',BINDING_KEY='cineo.hub.binding.v1',CLOUD_KEY='cineo.hub.cloud_settings.v1';
function object(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==='object'&&!Array.isArray(value);}
/** 全部凭据经注入的系统安全存储；设备 ID 与令牌作为单项原子更新。 */
export class HubSecureCredentials implements HubCredentials {
 constructor(private readonly secure:SecureStorage){}
 private async binding():Promise<Binding|null>{const raw=await this.secure.get(BINDING_KEY);if(raw===null)return null;try{const value:unknown=JSON.parse(raw);if(!object(value)||typeof value.hubUrl!=='string'||typeof value.deviceId!=='string'||!value.deviceId||typeof value.token!=='string'||!value.token)throw new Error();return {hubUrl:normalizeHubUrl(value.hubUrl),deviceId:value.deviceId,token:value.token};}catch{throw new Error('Hub 安全凭据损坏');}}
 async hubUrl():Promise<string|null>{return (await this.binding())?.hubUrl??await this.secure.get(URL_KEY);}
 async token():Promise<string|null>{return (await this.binding())?.token??null;}
 async deviceId():Promise<string|null>{return (await this.binding())?.deviceId??null;}
 async isBound():Promise<boolean>{return (await this.binding())!==null;}
 async saveHubUrl(url:string):Promise<void>{if(await this.isBound())throw new Error('请先解除绑定再修改 Hub 地址');await this.secure.set(URL_KEY,normalizeHubUrl(url));}
 async save(value:Binding):Promise<void>{const hubUrl=normalizeHubUrl(value.hubUrl);if(!value.deviceId||!value.token)throw new Error('Hub 安全凭据无效');await this.secure.set(URL_KEY,hubUrl);await this.secure.set(BINDING_KEY,JSON.stringify({hubUrl,deviceId:value.deviceId,token:value.token}));}
 async clear():Promise<void>{await this.secure.remove(BINDING_KEY);}
 async applyCloudSettings(data:Record<string,unknown>):Promise<void>{
  const key=data.tmdb_key;if(key!==undefined&&key!==null&&typeof key!=='string')throw new Error('Hub 云端设置格式错误');const prefs=data.preferences;if(prefs!==undefined&&prefs!==null&&!object(prefs))throw new Error('Hub 云端设置格式错误');
  const values=object(prefs)?prefs:{},language=values.tmdb_language??'zh-CN',adult=values.include_adult??false;if(typeof language!=='string'||typeof adult!=='boolean')throw new Error('Hub 云端设置格式错误');
  const value:CloudSettings={tmdbKey:typeof key==='string'&&key.trim()?key.trim():null,language,includeAdult:adult};await this.secure.set(CLOUD_KEY,JSON.stringify(value));
 }
 async cloudSettings():Promise<CloudSettings|null>{const raw=await this.secure.get(CLOUD_KEY);if(raw===null)return null;try{const value:unknown=JSON.parse(raw);if(!object(value)||!(value.tmdbKey===null||typeof value.tmdbKey==='string')||typeof value.language!=='string'||typeof value.includeAdult!=='boolean')throw new Error();return value as unknown as CloudSettings;}catch{throw new Error('Hub 云端设置损坏');}}
 async clearCloudSettings():Promise<void>{let firstError:unknown;for(const key of [CLOUD_KEY,'cineo.hub.cloud_tmdb_key','cineo.hub.cloud_settings_managed','cineo.hub.tmdb_language','cineo.hub.include_adult'])try{await this.secure.remove(key);}catch(error){firstError??=error;}if(firstError)throw firstError;}
}
