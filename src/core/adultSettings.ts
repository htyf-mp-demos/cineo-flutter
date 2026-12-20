import type {KeyValueStore} from './sourceStore';
import type {AppLockState} from './appLockController';
export interface AdultSettings {showAdultSources:boolean;hideAdultHistory:boolean}
const KEY='cineo.adult_sources.settings.v1';
const defaults=():AdultSettings=>({showAdultSources:false,hideAdultHistory:true});
/** 仅保存可见性偏好；PIN 和验证数据不得写入普通存储。 */
export class AdultSettingsStore {
 private listeners=new Set<()=>void>();
 constructor(private readonly storage:KeyValueStore){}
 read():AdultSettings {try{const raw=this.storage.getString(KEY);if(raw===undefined)return defaults();const data:unknown=JSON.parse(raw);if(!data||typeof data!=='object')return defaults();const value=data as Partial<AdultSettings>;if(typeof value.showAdultSources!=='boolean'||typeof value.hideAdultHistory!=='boolean')return defaults();return {showAdultSources:value.showAdultSources,hideAdultHistory:value.hideAdultHistory};}catch{return defaults();}}
 subscribe(listener:()=>void):()=>void{this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 private save(value:AdultSettings):void{this.storage.set(KEY,JSON.stringify(value));this.listeners.forEach(listener=>listener());}
 setVisible(value:boolean):void{this.save({...this.read(),showAdultSources:value});}
 setHideHistory(value:boolean):void{this.save({...this.read(),hideAdultHistory:value});}
}
/** 必须拥有可用 PIN；应用锁启用后还需要当前会话已解锁。 */
export function adultAccessAllowed(settings:AdultSettings,lock:AppLockState|null):boolean{return settings.showAdultSources&&!!lock&&lock.initialized&&lock.hasPin&&!lock.unavailable&&(!lock.enabled||!lock.locked||lock.transitioning);}
/** 开启开关需要在当前前台会话中完成一次 PIN 验证。 */
export function canConfirmAdultAccess(lock:AppLockState|null):boolean{return !!lock&&lock.initialized&&lock.hasPin&&!lock.unavailable&&!lock.transitioning&&(!lock.enabled||!lock.locked);}
