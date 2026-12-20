import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pbkdf2Sync,randomBytes,timingSafeEqual} from 'node:crypto';
import {AppLockService} from '../src/core/appLock.ts';

function setup(){
 const credentials=new Map(),values=new Map();let now=100000;
 const secure={get:async key=>credentials.get(key)??null,set:async(key,value)=>{credentials.set(key,value);},remove:async key=>{credentials.delete(key);}};
 const prefs={getString:key=>values.get(key),set:(key,value)=>values.set(key,value)};
 const crypto={randomSalt:()=>randomBytes(16).toString('base64'),derive:async(pin,salt)=>pbkdf2Sync(pin,Buffer.from(salt,'base64'),120000,32,'sha256').toString('base64'),equals:(a,b)=>{const x=Buffer.from(a,'base64'),y=Buffer.from(b,'base64');return x.length===y.length&&timingSafeEqual(x,y);}};
 const service=()=>new AppLockService(secure,prefs,crypto,()=>now);
 return {service,secure,prefs,credentials,values,advance:ms=>{now+=ms;}};
}
test('PIN 使用安全存储和源应用一致的 PBKDF2，不写入普通设置',async()=>{
 const ctx=setup(),lock=ctx.service();assert.equal(await lock.hasPin(),false);await assert.rejects(lock.setupPin('abc123'),/6 位数字/);await assert.rejects(lock.setEnabled(true),/先设置/);
 await lock.setupPin('123456');assert.equal(await lock.hasPin(),true);assert.equal(lock.isEnabled(),false);
 const saved=JSON.parse([...ctx.credentials.values()][0]);assert.equal(Buffer.from(saved.salt,'base64').length,16);assert.equal(Buffer.from(saved.verifier,'base64').length,32);
 assert.equal(saved.verifier,pbkdf2Sync('123456',Buffer.from(saved.salt,'base64'),120000,32,'sha256').toString('base64'));
 assert.doesNotMatch(JSON.stringify([...ctx.values.values()]),/123456|verifier|salt/);assert.doesNotMatch(JSON.stringify([...ctx.credentials.values()]),/123456/);
 await lock.setEnabled(true);await lock.lock();assert.equal(lock.isLocked,true);assert.equal((await lock.verifyPin('123456')).status,'success');assert.equal(lock.isLocked,false);
 await lock.clearPin();assert.equal(await lock.hasPin(),false);assert.equal(lock.isEnabled(),false);assert.equal((await lock.verifyPin('123456')).status,'notConfigured');
});
test('会话宽限、明确锁定、立即锁定及过期边界与源行为一致',async()=>{
 const ctx=setup(),lock=ctx.service();assert.equal(lock.getGracePeriod(),30);await lock.setupPin('123456');await lock.setEnabled(true);await lock.handleBackground();
 const restored=ctx.service();await restored.handleResume();assert.equal(restored.isLocked,false);ctx.advance(30*60000);await restored.handleResume();assert.equal(restored.isLocked,true);
 assert.equal((await restored.verifyPin('123456')).status,'success');await restored.lock();assert.equal(restored.isLocked,true);await ctx.service().restoreSession();
 for(const minutes of [5,15,30,60]){await lock.setGracePeriod(minutes);assert.equal(ctx.service().getGracePeriod(),minutes);}
 await lock.setGracePeriod(0);assert.equal(lock.isLocked,true);await lock.verifyPin('123456');assert.equal(lock.isLocked,false);await lock.handleBackground();assert.equal(lock.isLocked,true);const fresh=ctx.service();await fresh.restoreSession();assert.equal(fresh.isLocked,true);
});
test('错误 PIN 的等待持久化，连续提交不能并发绕过',async()=>{
 const ctx=setup(),lock=ctx.service();await lock.setupPin('123456');const [wrong,concurrent]=await Promise.all([lock.verifyPin('000000'),lock.verifyPin('123456')]);
 assert.equal(wrong.status,'invalidPin');assert.equal(wrong.remainingLockoutMs,2000);assert.equal(concurrent.status,'temporarilyLocked');assert.equal(concurrent.failedAttempts,1);
 ctx.advance(1999);assert.equal((await ctx.service().verifyPin('123456')).remainingLockoutMs,1);ctx.advance(1);assert.equal((await ctx.service().verifyPin('123456')).status,'success');
});
test('安全存储失败或损坏时不会把 PIN 写入普通设置',async()=>{
 const ctx=setup(),lock=ctx.service();ctx.secure.set=async()=>{throw new Error('unavailable');};await assert.rejects(lock.setupPin('123456'),/unavailable/);assert.equal(ctx.values.size,0);
 ctx.credentials.set('cineo.app_lock.verifier.v1','{bad');await assert.rejects(lock.hasPin(),/安全数据损坏/);
});
test('锁已启用时安全数据丢失或不可读会保持锁定',async()=>{
 const ctx=setup(),lock=ctx.service();await lock.setupPin('123456');await lock.setEnabled(true);
 ctx.credentials.clear();const missing=ctx.service();await assert.rejects(missing.restoreSession(),/安全数据缺失/);assert.equal(missing.isLocked,true);
 ctx.secure.get=async()=>{throw new Error('unavailable');};const unavailable=ctx.service();await assert.rejects(unavailable.restoreSession(),/unavailable/);assert.equal(unavailable.isLocked,true);
});
