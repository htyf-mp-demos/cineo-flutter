import type {SecureStorage} from './secureStorage';
import type {KeyValueStore} from './sourceStore';

export type GraceMinutes=0|5|15|30|60;
export type PinStatus='success'|'invalidPin'|'temporarilyLocked'|'notConfigured';
export interface PinResult {status:PinStatus;remainingLockoutMs:number;failedAttempts:number}
/** Implementations must use a CSPRNG, PBKDF2-HMAC-SHA256 and a timing-safe comparison. */
export interface PinCrypto {randomSalt():string;derive(pin:string,salt:string):Promise<string>;equals(a:string,b:string):boolean}
interface LockPreferences {enabled:boolean;graceMinutes:GraceMinutes;failedAttempts:number;lockoutUntilMs:number|null;verifiedAtMs:number|null}
interface Verifier {salt:string;verifier:string}
const CREDENTIAL_KEY='cineo.app_lock.verifier.v1',PREFERENCES_KEY='cineo.app_lock.preferences.v1';
const defaults=():LockPreferences=>({enabled:false,graceMinutes:30,failedAttempts:0,lockoutUntilMs:null,verifiedAtMs:null});
/** 安全桥不可用时，仅明确未启用的设置允许继续；损坏或读失败保持锁定。 */
export function appLockMayRequireProtection(preferences:KeyValueStore):boolean {
 try{const raw=preferences.getString(PREFERENCES_KEY);if(raw===undefined)return false;const value:unknown=JSON.parse(raw);return !value||typeof value!=='object'||(value as {enabled?:unknown}).enabled!==false;}catch{return true;}
}
const isGrace=(value:unknown):value is GraceMinutes=>value===0||value===5||value===15||value===30||value===60;
const validPin=(pin:string)=>/^\d{6}$/.test(pin);
const result=(status:PinStatus,remainingLockoutMs=0,failedAttempts=0):PinResult=>({status,remainingLockoutMs,failedAttempts});

/** PIN 和校验值仅写入注入的隔离安全存储；本服务不会降级为普通存储。 */
export class AppLockService {
 private locked=false;
 private verification:Promise<unknown>=Promise.resolve();
 constructor(private readonly secure:SecureStorage,private readonly preferences:KeyValueStore,private readonly crypto:PinCrypto,private readonly now:()=>number=Date.now){}
 get isLocked():boolean{return this.locked;}
 private readPreferences():LockPreferences {
  const raw=this.preferences.getString(PREFERENCES_KEY);if(raw===undefined)return defaults();
  try{const value=JSON.parse(raw) as Partial<LockPreferences>;if(!value||typeof value!=='object'||typeof value.enabled!=='boolean'||!isGrace(value.graceMinutes)||!Number.isSafeInteger(value.failedAttempts)||value.failedAttempts!<0||!(value.lockoutUntilMs===null||typeof value.lockoutUntilMs==='number'&&Number.isFinite(value.lockoutUntilMs))||!(value.verifiedAtMs===null||typeof value.verifiedAtMs==='number'&&Number.isFinite(value.verifiedAtMs)))throw new Error();return value as LockPreferences;}catch{throw new Error('应用锁配置损坏');}
 }
 private writePreferences(value:LockPreferences):void{this.preferences.set(PREFERENCES_KEY,JSON.stringify(value));}
 private async readVerifier():Promise<Verifier|null>{
  const raw=await this.secure.get(CREDENTIAL_KEY);if(raw===null)return null;
  try{const value=JSON.parse(raw) as Partial<Verifier>;if(!value||typeof value.salt!=='string'||!value.salt||typeof value.verifier!=='string'||!value.verifier)throw new Error();return value as Verifier;}catch{throw new Error('应用锁安全数据损坏');}
 }
 async hasPin():Promise<boolean>{return (await this.readVerifier())!==null;}
 isEnabled():boolean{return this.readPreferences().enabled;}
 getGracePeriod():GraceMinutes{return this.readPreferences().graceMinutes;}
 async setupPin(pin:string):Promise<void>{
  if(!validPin(pin))throw new Error('PIN 必须是 6 位数字');
  const salt=this.crypto.randomSalt(),verifier=await this.crypto.derive(pin,salt);
  await this.secure.set(CREDENTIAL_KEY,JSON.stringify({salt,verifier}));
  const state=this.readPreferences();state.failedAttempts=0;state.lockoutUntilMs=null;state.verifiedAtMs=state.graceMinutes===0?null:this.now();this.writePreferences(state);this.locked=false;
 }
 async setEnabled(enabled:boolean):Promise<void>{
  if(enabled&&!await this.hasPin())throw new Error('请先设置应用锁 PIN');
  const state=this.readPreferences();state.enabled=enabled;this.writePreferences(state);if(enabled)await this.restoreSession();else this.locked=false;
 }
 async setGracePeriod(minutes:GraceMinutes):Promise<void>{
  if(!isGrace(minutes))throw new Error('宽限时间无效');
  const state=this.readPreferences();state.graceMinutes=minutes;
  if(minutes===0&&state.enabled&&await this.hasPin()){state.verifiedAtMs=null;this.locked=true;}this.writePreferences(state);
 }
 async restoreSession():Promise<void>{
  try{
   const state=this.readPreferences(),configured=await this.hasPin();
   if(state.enabled&&!configured){this.locked=true;throw new Error('应用锁安全数据缺失');}
   if(!state.enabled){this.locked=false;return;}
   if(state.verifiedAtMs!==null&&this.now()<state.verifiedAtMs+state.graceMinutes*60000){this.locked=false;return;}
   if(state.verifiedAtMs!==null){state.verifiedAtMs=null;this.writePreferences(state);}this.locked=true;
  }catch(error){this.locked=true;throw error;}
 }
 async lock():Promise<void>{if(await this.hasPin()){const state=this.readPreferences();if(state.enabled){state.verifiedAtMs=null;this.writePreferences(state);this.locked=true;}}}
 async handleBackground():Promise<void>{if(await this.hasPin()){const state=this.readPreferences();if(state.enabled&&state.graceMinutes===0){state.verifiedAtMs=null;this.writePreferences(state);this.locked=true;}}}
 handleResume():Promise<void>{return this.restoreSession();}
 /** Serialize attempts to prevent concurrent submissions from bypassing the wait. */
 verifyPin(pin:string):Promise<PinResult>{const task=this.verification.then(()=>this.verify(pin));this.verification=task.catch(()=>{});return task;}
 private async verify(pin:string):Promise<PinResult>{
  const stored=await this.readVerifier();if(!stored)return result('notConfigured');
  const state=this.readPreferences(),remaining=state.lockoutUntilMs===null?0:state.lockoutUntilMs-this.now();
  if(remaining>0)return result('temporarilyLocked',remaining,state.failedAttempts);
  if(state.lockoutUntilMs!==null){state.lockoutUntilMs=null;state.failedAttempts=0;}
  if(validPin(pin)&&this.crypto.equals(await this.crypto.derive(pin,stored.salt),stored.verifier)){
   state.failedAttempts=0;state.lockoutUntilMs=null;state.verifiedAtMs=state.graceMinutes===0?null:this.now();this.writePreferences(state);this.locked=false;return result('success');
  }
  state.failedAttempts++;const delay=Math.min(300,2*2**Math.min(state.failedAttempts-1,8))*1000;state.lockoutUntilMs=this.now()+delay;this.writePreferences(state);return result('invalidPin',delay,state.failedAttempts);
 }
 async clearPin():Promise<void>{await this.secure.remove(CREDENTIAL_KEY);const state=this.readPreferences();state.enabled=false;state.failedAttempts=0;state.lockoutUntilMs=null;state.verifiedAtMs=null;this.writePreferences(state);this.locked=false;}
}
