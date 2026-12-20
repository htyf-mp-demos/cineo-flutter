import {Buffer} from 'buffer';
import QuickCrypto from 'react-native-quick-crypto';
import type {PinCrypto} from '../core/appLock';

/** 与 Flutter 保持相同的 16 字节随机盐与 120000 次 PBKDF2-HMAC-SHA256。 */
export const appLockCrypto:PinCrypto={
 randomSalt:()=>QuickCrypto.randomBytes(16).toString('base64'),
 derive:(pin,salt)=>new Promise((resolve,reject)=>QuickCrypto.pbkdf2(pin,Buffer.from(salt,'base64'),120000,32,'sha256',(error,key)=>{if(error||!key){reject(error??new Error('PIN 校验计算失败'));return;}resolve(key.toString('base64'));})),
 equals:(left,right)=>{const a=Buffer.from(left,'base64'),b=Buffer.from(right,'base64');return a.length===b.length&&QuickCrypto.timingSafeEqual(a,b);},
};
