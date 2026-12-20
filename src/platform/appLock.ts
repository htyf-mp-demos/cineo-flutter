import {AppLockService,appLockMayRequireProtection} from '../core/appLock';
import {AppLockController} from '../core/appLockController';
import {requireSecureStorage} from '../core/secureStorage';
import {storage} from '../core/storage';
/** 仅有隔离系统安全桥时建立控制器；其他情况绝不把 PIN 写入 MMKV。 */
export const appLockController:AppLockController|null=(()=>{try{const secure=requireSecureStorage();const {appLockCrypto}=require('./appLockCrypto') as typeof import('./appLockCrypto');return new AppLockController(new AppLockService(secure,storage,appLockCrypto));}catch{return null;}})();
export const appLockRequiredWithoutBridge=appLockController===null&&appLockMayRequireProtection(storage);
