let mockRaw:string|undefined;const mockCryptoLoaded=jest.fn();
jest.mock('../src/core/secureStorage',()=>({requireSecureStorage:()=>{throw Error('unavailable');}}));
jest.mock('../src/core/storage',()=>({storage:{getString:()=>mockRaw,set:jest.fn()}}));
jest.mock('../src/platform/appLockCrypto',()=>{mockCryptoLoaded();return {appLockCrypto:{}};});
test('缺少隔离安全桥时不加载加密模块，不创建应用锁控制器',()=>{mockRaw=undefined;let result:typeof import('../src/platform/appLock');jest.isolateModules(()=>{result=require('../src/platform/appLock');});expect(result!.appLockController).toBeNull();expect(result!.appLockRequiredWithoutBridge).toBe(false);expect(mockCryptoLoaded).not.toHaveBeenCalled();});
test('已有保护设置或损坏设置时缺少安全桥仍保持锁定',()=>{for(const value of ['{"enabled":true}','{bad']){mockRaw=value;let result:typeof import('../src/platform/appLock');jest.isolateModules(()=>{result=require('../src/platform/appLock');});expect(result!.appLockRequiredWithoutBridge).toBe(true);}expect(mockCryptoLoaded).not.toHaveBeenCalled();});
