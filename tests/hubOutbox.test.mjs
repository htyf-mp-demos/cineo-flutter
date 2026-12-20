import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HubOutboxStore,HubOutboxSender,utf8Bytes} from '../src/core/hubOutbox.ts';
import {HubApiError} from '../src/core/hubApi.ts';
const memory=()=>{const values=new Map();return {values,getString:key=>values.get(key),set:(key,value)=>values.set(key,value)};};
const item=(key,time=1,title='影片')=>({entity:'favorite',key,updatedAt:time,deleted:false,payload:{title,category:'电影',added_at:time},deviceId:'local'});
function fakeScheduler(){const calls=[];return {calls,schedule:(delay,callback)=>{const entry={delay,callback,cancelled:false};calls.push(entry);return entry;},cancel:entry=>{entry.cancelled=true;}};}
test('队列持久化、合并同一记录，不存设备标识或凭据字段',()=>{
 const mem=memory(),queue=new HubOutboxStore(mem);queue.enqueue(item('a',1));queue.enqueue(item('b',2));queue.enqueue(item('a',3,'新'));const recovered=new HubOutboxStore(mem).snapshot();
 assert.deepEqual(recovered.pending.map(row=>[row.item.key,row.item.updatedAt,row.item.deviceId]),[['b',2,''],['a',3,'']]);
 assert.throws(()=>queue.enqueue({...item('c'),payload:{title:'x',device_token:'secret'}}),/记录无效/);assert.throws(()=>queue.enqueue({...item('c'),entity:'__proto__'}),/记录无效/);
 assert.doesNotMatch([...mem.values.values()][0],/device_token|secret|device_id/);
});
test('按 UTF-8 字节和 500 条上限分批，过大单条按源规则跳过',async()=>{
 const queue=new HubOutboxStore(memory());for(let i=0;i<1001;i++)queue.enqueue(item(String(i),i));queue.enqueue(item('huge',1002,'中'.repeat(350000)));const batches=[],progress=[];
 const sender=new HubOutboxSender(queue,{push:async(records,trigger)=>{batches.push([records,trigger]);return {accepted:records.length,ignored:0};}},async()=>true);
 const result=await sender.push('full_push',(done,total)=>progress.push([done,total]));assert.deepEqual(batches.map(([items])=>items.length),[500,500,1]);assert.ok(batches.every(([,trigger])=>trigger==='full_push'));assert.deepEqual(result,{sent:1001,accepted:1001,ignored:0,failed:1,blocked:null});assert.equal(queue.snapshot().pending.length,0);assert.equal(progress.at(-1)[0],1002);assert.equal(utf8Bytes('a中😀'),8);assert.equal(queue.snapshot().lastError,'单条记录超过 1 MB，已跳过');
});
test('发送中的新版本不能被旧请求确认删除',async()=>{
 const queue=new HubOutboxStore(memory());queue.enqueue(item('a',1,'旧'));let release;const api={push:()=>new Promise(resolve=>{release=resolve;})},sender=new HubOutboxSender(queue,api,async()=>true);
 const inFlight=sender.push();await Promise.resolve();queue.enqueue(item('a',2,'新'));release({accepted:1,ignored:0});await inFlight;assert.equal(queue.snapshot().pending[0].item.payload.title,'新');
});
test('重建期间冻结旧队列，过期确认不会删除待审记录',async()=>{
 const queue=new HubOutboxStore(memory());queue.enqueue(item('a'));let release;const sender=new HubOutboxSender(queue,{push:()=>new Promise(resolve=>{release=resolve;})},async()=>true);
 const inFlight=sender.push();await Promise.resolve();queue.markRebuilt();release({accepted:1,ignored:0});await inFlight;assert.equal(queue.snapshot().pending.length,1);assert.equal((await sender.push()).blocked,'resync');
 assert.equal(queue.replaceStaleWith([item('b',2)]),true);assert.deepEqual(queue.snapshot().pending.map(row=>row.item.key),['b']);assert.equal(queue.snapshot().resyncPending,false);
});
test('速率限制按 Retry-After 调度，成功后清理队列',async()=>{
 const queue=new HubOutboxStore(memory()),timer=fakeScheduler();queue.enqueue(item('a'));let calls=0,done;const finished=new Promise(resolve=>{done=resolve;});
 const sender=new HubOutboxSender(queue,{push:async(_items,trigger)=>{calls++;if(calls===1)throw new HubApiError(42900,'unsafe secret',9);assert.equal(trigger,'retry');done();return {accepted:1,ignored:0};}},async()=>true,timer);
 await assert.rejects(sender.push('auto_favorite'));assert.equal(timer.calls[0].delay,9000);assert.equal(queue.snapshot().lastError,'Hub 请求受限，请稍后重试');timer.calls[0].callback();await finished;await new Promise(resolve=>setImmediate(resolve));assert.equal(queue.snapshot().pending.length,0);assert.equal(queue.snapshot().lastError,'');
});
test('撤销、重同步和未绑定均阻止推送，重置可取消旧回调',async()=>{
 const queue=new HubOutboxStore(memory()),timer=fakeScheduler();queue.enqueue(item('a'));let calls=0;const api={push:async()=>{calls++;throw new HubApiError(40301,'revoked');}};
 const sender=new HubOutboxSender(queue,api,async()=>true,timer);await assert.rejects(sender.push());assert.equal(queue.snapshot().revoked,true);assert.equal((await sender.push()).blocked,'revoked');assert.equal(calls,1);
 queue.clear();queue.enqueue(item('b'));const resync=new HubOutboxSender(queue,{push:async()=>{throw new HubApiError(40900,'resync');}},async()=>true,timer);await assert.rejects(resync.push());assert.equal((await resync.push()).blocked,'resync');
 const unbound=new HubOutboxSender(queue,api,async()=>false,timer);assert.equal((await unbound.push()).blocked,'unbound');assert.equal(calls,1);
});
test('损坏的持久化队列拒绝覆盖，防止静默丢失',()=>{
 const mem=memory(),queue=new HubOutboxStore(mem);mem.values.set('hub.outbox.v1','{bad');assert.throws(()=>queue.enqueue(item('a')),/队列损坏/);assert.equal(mem.values.get('hub.outbox.v1'),'{bad');
});
