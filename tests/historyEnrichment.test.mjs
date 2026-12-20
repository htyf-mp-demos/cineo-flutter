import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveHistoryEntries} from '../src/core/historyEnrichment.ts';
const entry=id=>({media:{id:`s:${id}`,sourceId:'s',playbackOptions:[]},value:{mediaId:`s:${id}`,episodeId:`s:${id}`,positionMs:4,durationMs:100,updatedAt:id,isHidden:false}});

test('历史详情并发受限，乱序完成或单项失败仍按原次序返回',async()=>{
 const entries=Array.from({length:30},(_,i)=>entry(i)),pending=[],started=[],done=[];let active=0,peak=0;
 const run=resolveHistoryEntries(entries,(_media,index)=>new Promise((resolve,reject)=>{started.push(index);active++;peak=Math.max(peak,active);pending.push(()=>{active--;done.push(index);if(index===2)reject(Error('offline'));else resolve({...entries[index].media,title:`片${index}`,playbackOptions:[{id:`s:${index}`,label:`第${index+1}集`,quality:'A'}]});});}),()=>true,4);
 assert.deepEqual(started,[0,1,2,3]);
 while(pending.length){pending.pop()();await Promise.resolve();await Promise.resolve();}
 const result=await run;assert.equal(peak,4);assert.equal(done.length,30);assert.deepEqual(result.map(x=>x.media.id),entries.map(x=>x.media.id));assert.equal(result[2].media.title,undefined);assert.equal(result[2].value.episodeNumber,3);assert.equal(result[0].value.episodeCount,1);
});

test('离开或刷新页面后不启动排队请求，也不返回过期结果',async()=>{
 const entries=Array.from({length:12},(_,i)=>entry(i)),pending=[],started=[];let current=true;
 const run=resolveHistoryEntries(entries,(_media,index)=>new Promise(resolve=>{started.push(index);pending.push(()=>resolve(null));}),()=>current,3);
 assert.deepEqual(started,[0,1,2]);current=false;pending.forEach(finish=>finish());assert.equal(await run,undefined);assert.deepEqual(started,[0,1,2]);
});

test('元数据齐全的记录不请求详情',async()=>{
 const entries=[entry(0),{...entry(1),value:{...entry(1).value,episodeNumber:2,episodeCount:5}}, {...entry(2),value:{...entry(2).value,episodeId:undefined}}],calls=[];
 const resolved=await resolveHistoryEntries(entries,async(_media,index)=>{calls.push(index);return null;});assert.deepEqual(calls,[0]);assert.equal(resolved[1],entries[1]);assert.equal(resolved[2],entries[2]);
});

test('来源变化后丢弃本批中已返回但尚未提交的详情',async()=>{
 const entries=[entry(1),entry(2),entry(3)],pending=[],started=[];let valid=true;
 const run=resolveHistoryEntries(entries,(_media,index)=>new Promise(resolve=>{started.push(index);pending.push(()=>resolve({...entries[index].media,title:'过期详情',playbackOptions:[]}));}),()=>true,2,()=>valid);
 assert.deepEqual(started,[0,1]);pending[0]();await Promise.resolve();await Promise.resolve();assert.deepEqual(started,[0,1,2]);
 valid=false;pending[1]();pending[2]();const result=await run;
 assert.deepEqual(result,entries);assert.equal(result[0],entries[0]);
});

test('来源变化后不启动尚未开始的历史详情请求',async()=>{
 const entries=[entry(1),entry(2),entry(3)],pending=[],started=[];let valid=true;
 const run=resolveHistoryEntries(entries,(_media,index)=>new Promise(resolve=>{started.push(index);pending.push(()=>resolve(null));}),()=>true,1,()=>valid);
 valid=false;pending[0]();assert.deepEqual(await run,entries);assert.deepEqual(started,[0]);
});
