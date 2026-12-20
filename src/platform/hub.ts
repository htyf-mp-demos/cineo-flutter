import {dramaSettings} from './drama';
import {HubSession} from '../core/hubSession';
import {requireSecureStorage} from '../core/secureStorage';
import {mediaStore,sourceStore,storage} from '../core/storage';
/** 仅在宿主提供隔离安全存储时创建会话；不可用时不读取凭据、不联网。 */
export const hubSession:HubSession|null=(()=>{
 try{const secure=requireSecureStorage();const {platformHubSha256}=require('./hubCrypto') as typeof import('./hubCrypto');return new HubSession(secure,storage,sourceStore,mediaStore,platformHubSha256,fetch,Date.now,undefined,undefined,dramaSettings);}catch{return null;}
})();
