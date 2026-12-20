import {test} from 'node:test';
import assert from 'node:assert/strict';
import {MediaStore} from '../src/core/mediaStore.ts';
const fixture=()=>{const values=new Map(),store=new MediaStore({getString:key=>values.get(key),set:(key,value)=>values.set(key,value)});return store;};
const progress=(mediaId,episodeId='1')=>({mediaId,episodeId,positionMs:5,durationMs:100,updatedAt:1,isHidden:false});
const source=(id,extra={})=>({id,name:id,baseUrl:`https://${id}.example.test/api`,type:'macCmsApi',enabled:true,...extra});
const detail=(source,id)=>({id:`${source.id}:${id}`,sourceId:source.id,remoteId:id,title:`影片${id}`,kind:'series'});

test('从启用的普通 API 来源恢复旧历史，去重请求并保留原有进度',async()=>{
 const {restoreLegacyHistory}=await import('../src/core/legacyHistoryRecovery.ts');const store=fixture();store.saveProgress(progress('a:7','one'));store.saveProgress({...progress('a:7','two'),positionMs:8});store.saveProgress(progress('b:9'));store.saveProgress(progress('private:3'));store.saveProgress(progress('off:4'));
 const sources=[source('a'),source('b'),source('private',{isAdult:true}),source('off',{enabled:false})],calls=[];
 const restored=await restoreLegacyHistory(store,()=>sources,async(site,id)=>{calls.push(`${site.id}:${id}`);if(site.id==='b')throw Error('offline');return detail(site,id);},false);
 assert.equal(restored,1);assert.deepEqual(calls.sort(),['a:7','b:9']);assert.equal(store.history().find(x=>x.value.episodeId==='two').media.title,'影片7');assert.equal(store.history().find(x=>x.value.episodeId==='two').value.positionMs,8);assert.equal(store.getMedia('b:9'),undefined);assert.equal(store.getMedia('private:3'),undefined);
});

test('等待详情期间删除历史或关闭来源，不会复活记录或写入失效来源',async()=>{
 const {restoreLegacyHistory}=await import('../src/core/legacyHistoryRecovery.ts');const store=fixture();store.saveProgress(progress('a:7'));store.saveProgress(progress('b:9'));let sources=[source('a'),source('b')];const waiting=[];
 const work=restoreLegacyHistory(store,()=>sources,(site,id)=>new Promise(resolve=>waiting.push(()=>resolve(detail(site,id)))),false);
 store.removeHistory('a:7');sources=[source('a'),source('b',{enabled:false})];for(const resolve of waiting)resolve();assert.equal(await work,0);assert.equal(store.history().length,1);assert.equal(store.getMedia('a:7'),undefined);assert.equal(store.getMedia('b:9'),undefined);
});

test('恢复期间退出页面或关闭成人历史后，过期结果不能写入',async()=>{
 const {restoreLegacyHistory}=await import('../src/core/legacyHistoryRecovery.ts');const store=fixture();store.saveProgress(progress('private:3'));let current=true;let finish;const work=restoreLegacyHistory(store,()=>[source('private',{isAdult:true})],(site,id)=>new Promise(resolve=>{finish=()=>resolve(detail(site,id));}),true,()=>current);
 current=false;finish();assert.equal(await work,0);assert.equal(store.getMedia('private:3'),undefined);
});

test('请求期间来源改为成人来源时不保存详情',async()=>{
 const {restoreLegacyHistory}=await import('../src/core/legacyHistoryRecovery.ts');const store=fixture();store.saveProgress(progress('a:7'));let sources=[source('a')],finish;
 const work=restoreLegacyHistory(store,()=>sources,(site,id)=>new Promise(resolve=>{finish=()=>resolve(detail(site,id));}),false);
 sources=[source('a',{isAdult:true})];finish();assert.equal(await work,0);assert.equal(store.getMedia('a:7'),undefined);
});

test('无媒体快照的演示目录历史可离线恢复，未知媒体不被凭空创建',async()=>{
 const {restoreLegacyHistory}=await import('../src/core/legacyHistoryRecovery.ts');
 const store=fixture();store.saveProgress(progress('afterglow'));store.saveProgress(progress('unknown'));
 let calls=0;const count=await restoreLegacyHistory(store,()=>[],async()=>{calls++;throw Error('offline');},false);
 assert.equal(count,1);assert.equal(calls,0);assert.equal(store.getMedia('afterglow')?.title,'余晖计划');
 assert.equal(store.continueWatching()[0].media.id,'afterglow');assert.equal(store.getMedia('unknown'),undefined);
});

test('等待详情时修改来源类型或地址，会丢弃旧结果；仅修改显示名称仍可恢复',async()=>{
 const {restoreLegacyHistory}=await import('../src/core/legacyHistoryRecovery.ts');
 const store=fixture();for(const id of ['type:1','url:2','name:3'])store.saveProgress(progress(id));
 let sources=[source('type'),source('url'),source('name')],pending=[];
 const work=restoreLegacyHistory(store,()=>sources,(site,id)=>new Promise(resolve=>pending.push(()=>resolve(detail(site,id)))),false);
 sources=[source('type',{type:'jsonApi'}),source('url',{baseUrl:'https://new.example.test/api'}),source('name',{name:'新名称'})];
 pending.forEach(finish=>finish());
 assert.equal(await work,1);
 assert.equal(store.getMedia('type:1'),undefined);
 assert.equal(store.getMedia('url:2'),undefined);
 assert.equal(store.getMedia('name:3')?.title,'影片3');
});
