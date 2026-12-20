/** 隔离的系统安全存储接口，承载 PIN 验证数据和 TMDB Token。 */
export interface SecureStorage {
  get(key:string):Promise<string | null>;
  set(key:string,value:string):Promise<void>;
  remove(key:string):Promise<void>;
}
/**
 * TODO(htyf-native): 宿主尚未提供允许的小程序隔离 Keychain/Keystore 桥；
 * 禁止退回普通 MMKV。接入及验收要求见 docs/htyf-migration-gaps.md。
 */
export function requireSecureStorage(): SecureStorage {
  throw new Error('系统安全存储不可用，应用锁和 TMDB Token 暂无法设置');
}
