import {test} from 'node:test';import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {HubOutboxStore,HubOutboxSender} from '../src/core/hubOutbox.ts';
import {enqueueHubLocalChanges,rebuildHubLocalChanges} from '../src/core/hubLocalChanges.ts';
import {MediaStore} from '../src/core/mediaStore.ts';import {SourceStore} from '../src/core/sourceStore.ts';
const sha=value=>createHash('sha256').update(value).digest('hex');
const setup=()=>{const values=new Map(),kv={getString:key=>values.get(key),set:(key,value)=>values.set(key,value)};return {values,queue:new HubOutboxStore(kv),media:new MediaStore(kv),sources:new SourceStore(kv)};};
const source={id:'s',name:'资源站',baseUrl:'https://Example.test/api?z=1&a=2',type:'macCmsApi',enabled:true};
const media={id:'s:42',sourceId:'s',remoteId:'42',title:'片名',category:'剧集',kind:'series',playbackOptions:[]};
const progress={mediaId:media.id,episodeId:'ep1',episodeLabel:'第1集',lineName:'A',episodeNumber:1,positionMs:5000,durationMs:10000,updatedAt:100,isHidden:false};
const snapshot=ctx=>({sources:ctx.sources.list(),favorites:ctx.media.favoriteRecords(),progress:ctx.media.history()});
test('本地源、收藏和播放进度生成源协议记录；未变更不会重复入队',async()=>{
 const ctx=setup();ctx.sources.save(source);ctx.media.setFavorite(media,true,80);ctx.media.saveProgress(progress,media);
 const plan=enqueueHubLocalChanges(ctx.queue,snapshot(ctx),sha,200);assert.deepEqual(plan.items.map(item=>item.entity),['site','progress','history','favorite']);
 const record=plan.items.find(item=>item.entity==='progress');assert.equal(record.payload.position_ms,5000);assert.equal(record.payload.episode_index,0);assert.ok(record.key.endsWith(':42:A:0'));
 const api={push:async rows=>({accepted:rows.length,ignored:0})};await new HubOutboxSender(ctx.queue,api,async()=>true).push();assert.equal(ctx.queue.snapshot().pending.length,0);
 assert.equal(enqueueHubLocalChanges(ctx.queue,snapshot(ctx),sha,201).items.length,0);assert.equal(ctx.queue.snapshot().pending.length,0);
});
test('取消收藏产生墓碑，旧历史标记不产生删除；无效来源不会阻止其他记录',async()=>{
 const ctx=setup();ctx.sources.save(source);ctx.media.setFavorite(media,true,80);ctx.media.saveProgress(progress,media);enqueueHubLocalChanges(ctx.queue,snapshot(ctx),sha,200);
 await new HubOutboxSender(ctx.queue,{push:async rows=>({accepted:rows.length,ignored:0})},async()=>true).push();ctx.media.setFavorite(media,false);ctx.media.removeHistory(media.id);
 const plan=enqueueHubLocalChanges(ctx.queue,{...snapshot(ctx),sources:[...ctx.sources.list(),{...source,id:'bad',baseUrl:'not-a-url'}]},sha,300);
 assert.deepEqual(plan.items.map(item=>item.entity),['favorite']);assert.ok(plan.items.every(item=>item.deleted&&item.payload===null&&item.updatedAt===300));
});
test('重建需显式执行，并原子替换旧队列及本地标记',()=>{
 const ctx=setup();ctx.sources.save(source);ctx.media.setFavorite(media,true,80);enqueueHubLocalChanges(ctx.queue,snapshot(ctx),sha,200);assert.equal(rebuildHubLocalChanges(ctx.queue,snapshot(ctx),sha,201),false);
 ctx.queue.markRebuilt();ctx.media.setFavorite(media,false);assert.equal(rebuildHubLocalChanges(ctx.queue,snapshot(ctx),sha,202),true);const result=ctx.queue.snapshot();assert.equal(result.resyncPending,false);assert.deepEqual(result.pending.map(row=>row.item.entity),['site']);assert.ok(result.markers.every(marker=>marker.key.startsWith('local_site:')));
});
test('队列发生变化时旧计划不能覆盖新修改',()=>{
 const ctx=setup(),old=ctx.queue.snapshot();ctx.queue.enqueue({entity:'favorite',key:'other',updatedAt:1,deleted:true,payload:null,deviceId:''});assert.equal(ctx.queue.applyLocalPlan(old.serial,[],[]),false);assert.equal(ctx.queue.snapshot().pending.length,1);
});
