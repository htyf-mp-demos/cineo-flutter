import {test} from 'node:test';import assert from 'node:assert/strict';
import {HubRemoteStore,HubPullEngine} from '../src/core/hubPull.ts';import {HubOutboxStore} from '../src/core/hubOutbox.ts';import {HubApiError} from '../src/core/hubApi.ts';
const memory=()=>{const values=new Map();return {values,getString:key=>values.get(key),set:(key,value)=>values.set(key,value)};};
const rec=(entity,key,time=1,payload={title:'影片'},deleted=false)=>({entity,key,updated_at:time,deleted,payload,device_id:'device-a'});
const fixture=()=>{const storage=memory(),outbox=new HubOutboxStore(storage),remote=new HubRemoteStore(storage),applied=[],settings=[];return {storage,outbox,remote,applied,settings,materializer:{apply:async batch=>{applied.push(batch);}},saveSettings:async value=>{settings.push(value);}};};
const queued={entity:'favorite',key:'old',updatedAt:1,deleted:false,payload:{title:'待发送'},deviceId:''};
test('分页拉取只调用拉取与重建，远端日志和游标持久化，凭据只进入安全回调',async()=>{
 const ctx=fixture(),calls=[],api={pull:async(since,trigger)=>{calls.push(['pull',since,trigger]);return {items:[rec('site','s',1,{name:'站',api:'https://s.test',site_type:'maccms'})],next_seq:1,generation:7,has_more:true};},rebuild:async(gen,cursor)=>{calls.push(['rebuild',gen,cursor]);return {items:[rec('favorite','s:42')],next_seq:2,generation:7,has_more:false};},settings:async()=>({tmdb_key:'private-test-key',preferences:{tmdb_language:'zh-CN'}})};
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,ctx.materializer,ctx.saveSettings);const result=await engine.pull('launch_pull');
 assert.deepEqual(calls,[['pull',0,'launch_pull'],['rebuild',7,1]]);assert.equal(result.cursor,2);assert.equal(result.records,2);assert.equal(ctx.applied[0].mediaRecords.length,1);assert.equal(ctx.remote.snapshot().pending,null);assert.equal(new HubRemoteStore(ctx.storage).snapshot().generation,7);assert.equal(ctx.settings[0].tmdb_key,'private-test-key');assert.doesNotMatch([...ctx.storage.values.values()].join(''),/private-test-key/);
});
test('重建删除缺失远端记录并冻结旧出站队列，拉取本身不推送',async()=>{
 const ctx=fixture();let round=0;const api={pull:async()=>{if(round++===0)return {items:[rec('site','s',1,{name:'站',api:'https://s.test'}),rec('favorite','s:1')],next_seq:2,generation:1};throw new HubApiError(40900,'resync');},rebuild:async()=>({items:[rec('site','s',2,{name:'站',api:'https://s.test'})],next_seq:3,generation:2}),settings:async()=>({})};
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,ctx.materializer,ctx.saveSettings);await engine.pull();ctx.outbox.enqueue(queued);const result=await engine.pull();assert.equal(result.rebuilt,true);assert.equal(ctx.outbox.snapshot().resyncPending,true);assert.deepEqual(ctx.applied[1].missing.map(item=>item.entity),['favorite']);assert.deepEqual(ctx.remote.snapshot().records.map(item=>item.entity),['site']);
});
test('应用失败保留日志，下次调用先重放后再读取新页',async()=>{
 const ctx=fixture();let tries=0,pulls=0;const materializer={apply:async batch=>{tries++;if(tries===1)throw new Error('disk failure');ctx.applied.push(batch);}},api={pull:async cursor=>{pulls++;return {items:cursor?[]:[rec('favorite','s:1')],next_seq:1,generation:1};},rebuild:async()=>({}),settings:async()=>({})};
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,materializer,ctx.saveSettings);await assert.rejects(engine.pull(),/disk failure/);assert.equal(ctx.remote.snapshot().cursor,1);assert.ok(ctx.remote.snapshot().pending);await engine.pull();assert.equal(tries,3);assert.equal(pulls,2);assert.equal(ctx.remote.snapshot().pending,null);
});
test('非前进游标和含凭据的远端记录会中止且不提交',async()=>{
 for(const page of [{items:[],next_seq:0,has_more:true},{items:[rec('site','s',1,{name:'x',device_token:'do-not-store'})],next_seq:1}]){const ctx=fixture(),api={pull:async()=>page,rebuild:async()=>({}),settings:async()=>({})},engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,ctx.materializer,ctx.saveSettings);await assert.rejects(engine.pull());assert.equal(ctx.remote.snapshot().cursor,0);assert.doesNotMatch([...ctx.storage.values.values()].join(''),/do-not-store/);}
});
test('未绑定和撤销后不请求，过期请求不能撤销新绑定',async()=>{
 const ctx=fixture();let release,calls=0;const api={pull:()=>{calls++;return new Promise((_,reject)=>{release=reject;});},rebuild:async()=>({}),settings:async()=>({})};
 assert.equal((await new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>false,ctx.materializer,ctx.saveSettings).pull()).blocked,'unbound');assert.equal(calls,0);
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,ctx.materializer,ctx.saveSettings),request=engine.pull();await Promise.resolve();await Promise.resolve();ctx.outbox.clear();release(new HubApiError(40301,'old'));await assert.rejects(request);assert.equal(ctx.outbox.snapshot().revoked,false);
 ctx.outbox.markRevoked(ctx.outbox.snapshot().epoch);assert.equal((await engine.pull()).blocked,'revoked');assert.equal(calls,1);
});
test('重建应用期间冻结发送，期间新增的本地变更在完成后继续等待确认',async()=>{
 const ctx=fixture();let release,entered;const started=new Promise(resolve=>{entered=resolve;}),materializer={apply:async()=>{entered();await new Promise(resolve=>{release=resolve;});}},api={pull:async()=>{throw new HubApiError(40900,'resync');},rebuild:async()=>({items:[],next_seq:1,generation:2}),settings:async()=>({})};
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,materializer,ctx.saveSettings),request=engine.pull();await started;assert.equal(ctx.outbox.snapshot().rebuildInProgress,true);ctx.outbox.enqueue(queued);
 const sender=new (await import('../src/core/hubOutbox.ts')).HubOutboxSender(ctx.outbox,{push:async()=>{throw new Error('must not push');}},async()=>true);assert.equal((await sender.push()).blocked,'resync');release();await request;assert.equal(ctx.outbox.snapshot().rebuildInProgress,false);assert.equal(ctx.outbox.snapshot().resyncPending,true);
});
test('重建中断于日志写入之前时，下次启动主动恢复重建',async()=>{
 const ctx=fixture();ctx.outbox.beginRebuild();let pulls=0,rebuilds=0;const api={pull:async()=>{pulls++;return {};},rebuild:async()=>{rebuilds++;return {items:[],next_seq:1,generation:3};},settings:async()=>({})};
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,ctx.materializer,ctx.saveSettings);const result=await engine.pull();assert.equal(result.rebuilt,true);assert.equal(pulls,0);assert.equal(rebuilds,1);assert.equal(ctx.outbox.snapshot().rebuildInProgress,false);
});
test('重放已暂存重建后不再重复拉取重建',async()=>{
 const ctx=fixture();let fail=true,pulls=0,rebuilds=0;const materializer={apply:async()=>{if(fail){fail=false;throw new Error('interrupted');}}},api={pull:async()=>{pulls++;if(pulls===1)throw new HubApiError(40900,'resync');return {items:[],next_seq:2,generation:2};},rebuild:async()=>{rebuilds++;return {items:[],next_seq:1,generation:2};},settings:async()=>({})};
 const engine=new HubPullEngine(ctx.remote,ctx.outbox,api,async()=>true,materializer,ctx.saveSettings);await assert.rejects(engine.pull(),/interrupted/);assert.equal(ctx.outbox.snapshot().rebuildInProgress,true);await engine.pull();assert.equal(rebuilds,1);assert.equal(pulls,2);assert.equal(ctx.outbox.snapshot().rebuildInProgress,false);
});
