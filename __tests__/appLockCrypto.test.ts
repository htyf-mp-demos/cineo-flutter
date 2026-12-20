import {Buffer} from 'buffer';
import {appLockCrypto} from '../src/platform/appLockCrypto';
const mockPbkdf2=jest.fn((pin:string,salt:Buffer,iterations:number,length:number,digest:string,callback:(error:null,key:Buffer)=>void)=>callback(null,Buffer.from('9KI7aNgepV3BZFCCW/98lxuOWvERpoaJvmi31/JuATc=','base64')));
jest.mock('react-native-quick-crypto',()=>{const {Buffer:LocalBuffer}=require('buffer');return {__esModule:true,default:{randomBytes:(length:number)=>LocalBuffer.alloc(length,7),pbkdf2:(...args:unknown[])=>mockPbkdf2(...args as Parameters<typeof mockPbkdf2>),timingSafeEqual:(a:Buffer,b:Buffer)=>a.equals(b)}};});
test('平台加密适配器使用指定的盐、算法、迭代次数和恒时比较',async()=>{
 const salt=appLockCrypto.randomSalt(),expected='9KI7aNgepV3BZFCCW/98lxuOWvERpoaJvmi31/JuATc=';
 expect(Buffer.from(salt,'base64')).toEqual(Buffer.alloc(16,7));expect(await appLockCrypto.derive('123456',salt)).toBe(expected);
 expect(mockPbkdf2).toHaveBeenCalledWith('123456',Buffer.alloc(16,7),120000,32,'sha256',expect.any(Function));
 expect(appLockCrypto.equals(expected,expected)).toBe(true);expect(appLockCrypto.equals(expected,'AA==')).toBe(false);
});
