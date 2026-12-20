import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
import {HubSession} from '../src/core/hubSession.ts';import {HubSecureCredentials} from '../src/core/hubCredentials.ts';import {SourceStore} from '../src/core/sourceStore.ts';import {MediaStore} from '../src/core/mediaStore.ts';
const sha=value=>createHash('sha256').update(value).digest('hex');
const deferred=()=>{let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no;});return {promise,resolve,reject};};
const fixture=()=>{const regular=new Map(),secrets=new Map(),storage={getString:key=>regular.get(key),set:(key,value)=>regular.set(key,value)},secure={get:async key=>secrets.get(key)??null,set:async(key,value)=>{secrets.set(key,value);},remove:async key=>{secrets.delete(key);}},sources=new SourceStore(storage),media=new MediaStore(storage);return {regular,secrets,storage,secure,sources,media};};
const source={id:'s',name:'资源站',baseUrl:'https://source.example/api',type:'macCmsApi',enabled:true};
const media={id:'s:42',sourceId:'s',remoteId:'42',title:'影片',category:'剧集',kind:'series',playbackOptions:[]};
const ok=data=>new Response(JSON.stringify({code:200,data}),{status:200});
function timers(){const entries=[];return {entries,now:()=>0,once:(delay,callback)=>{const entry={delay,callback,cancelled:false};entries.push(entry);return entry;},periodic:(delay,callback)=>{const entry={delay,callback,cancelled:false};entries.push(entry);return entry;},cancel:entry=>{entry.cancelled=true;}};}
function retryTimers(){const entries=[];return {entries,schedule:(delay,callback)=>{const entry={delay,callback,cancelled:false};entries.push(entry);return entry;},cancel:entry=>{entry.cancelled=true;}};}
test('绑定、按事件单条推送和解绑只通过安全存储保存凭据',async()=>{
 const ctx=fixture(),events=timers(),calls=[];ctx.sources.save(source);ctx.media.setFavorite(media,true,5);
 const fetcher=async(url,options)=>{calls.push({url,options});if(url.endsWith('/device/bind'))return ok({device_id:'dev',device_token:'binding-secret'});if(url.includes('/device/sync/pull'))return ok({items:[],next_seq:0,generation:1});if(url.endsWith('/device/settings'))return ok({tmdb_key:'cloud-secret',preferences:{tmdb_language:'zh-CN',include_adult:false}});if(url.endsWith('/device/sync/push'))return ok({accepted:1,ignored:0});throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher,()=>100,undefined,events);await session.bind('https://hub.example','12345678');assert.equal((await session.status()).bound,true);
 await assert.rejects(session.bind('https://hub.example','12345678'),/现有绑定/);ctx.media.setFavorite(media,false);session.favoriteChanged(media,false);events.entries.find(entry=>entry.delay===2000).callback();await session.status();
 const push=calls.find(call=>call.url.endsWith('/device/sync/push'));assert.equal(push.options.headers['X-Sync-Trigger'],'auto_favorite');const payload=JSON.parse(push.options.body).items;assert.equal(payload.length,1);assert.equal(payload[0].entity,'favorite');assert.equal(payload[0].deleted,true);
 assert.doesNotMatch([...ctx.regular.values()].join(''),/binding-secret|cloud-secret|12345678/);assert.match([...ctx.secrets.values()].join(''),/binding-secret/);await session.unbind();assert.equal((await session.status()).bound,false);assert.equal(await new HubSecureCredentials(ctx.secure).hubUrl(),'https://hub.example');assert.doesNotMatch([...ctx.secrets.values()].join(''),/binding-secret|cloud-secret/);
});
test('解绑等待进行中的拉取，过期响应不会写入站点或云端凭据',async()=>{
 const ctx=fixture(),waiting=deferred(),started=deferred();let pulls=0,settings=0;const fetcher=async(url)=>{if(url.endsWith('/device/bind'))return ok({device_id:'dev',device_token:'old-secret'});if(url.includes('/device/sync/pull')){if(++pulls===1)return ok({items:[],next_seq:0,generation:1});started.resolve();return waiting.promise;}if(url.endsWith('/device/settings')){settings++;return ok({tmdb_key:'cloud-secret'});}throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher);await session.bind('https://hub.example','12345678');const pull=session.pullNow();await started.promise;const unbind=session.unbind();waiting.resolve(ok({items:[{entity:'site',key:'late',updated_at:1,deleted:false,payload:{name:'迟到',api:'https://late.example'}}],next_seq:1,generation:1}));await assert.rejects(pull,/状态已变化/);await unbind;
 assert.equal(ctx.sources.list().length,0);assert.equal(settings,1);assert.doesNotMatch([...ctx.secrets.values()].join(''),/old-secret|cloud-secret/);assert.equal((await session.status()).bound,false);
});
test('解绑发生在绑定响应之前时，不保存过期设备令牌',async()=>{
 const ctx=fixture(),waiting=deferred(),started=deferred();const fetcher=async url=>{if(url.endsWith('/device/bind')){started.resolve();return waiting.promise;}throw new Error('unexpected');};const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher);
 const bind=session.bind('https://hub.example','12345678');await started.promise;const unbind=session.unbind();waiting.resolve(ok({device_id:'old',device_token:'stale-secret'}));await assert.rejects(bind,/状态已变化/);await unbind;assert.equal((await session.status()).bound,false);assert.doesNotMatch([...ctx.secrets.values()].join(''),/stale-secret/);
});
test('解绑与正在写入的云设置串行，完成后不残留旧令牌',async()=>{
 const ctx=fixture(),waiting=deferred(),started=deferred(),originalSet=ctx.secure.set;let delayCloud=false;ctx.secure.set=async(key,value)=>{if(delayCloud&&key==='cineo.hub.cloud_settings.v1'){started.resolve();await waiting.promise;}await originalSet(key,value);};
 let pulls=0;const fetcher=async url=>{if(url.endsWith('/device/bind'))return ok({device_id:'dev',device_token:'device-secret'});if(url.includes('/device/sync/pull')){pulls++;return ok({items:[],next_seq:0,generation:1});}if(url.endsWith('/device/settings'))return ok({tmdb_key:'cloud-secret'});throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher);await session.bind('https://hub.example','12345678');delayCloud=true;const pull=session.pullNow();await started.promise;const unbind=session.unbind();waiting.resolve();await assert.rejects(pull,/状态已变化/);await unbind;assert.equal(pulls,2);assert.doesNotMatch([...ctx.secrets.values()].join(''),/device-secret|cloud-secret/);
});
test('解绑后旧重试回调和收藏防抖不会向新会话发送',async()=>{
 const ctx=fixture(),events=timers(),retry=retryTimers();ctx.sources.save(source);let pushes=0;const fetcher=async url=>{if(url.endsWith('/device/bind'))return ok({device_id:'dev',device_token:'secret'});if(url.includes('/device/sync/pull'))return ok({items:[],next_seq:0,generation:1});if(url.endsWith('/device/settings'))return ok({});if(url.endsWith('/device/sync/push')){pushes++;return new Response(JSON.stringify({code:42900}),{status:429,headers:{'retry-after':'5'}});}throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher,()=>100,retry,events);await session.bind('https://hub.example','12345678');session.favoriteChanged(media,true);events.entries.find(entry=>entry.delay===2000).callback();await session.status();assert.equal(pushes,1);assert.equal(retry.entries[0].delay,5000);session.favoriteChanged(media,false);const oldTimer=events.entries.at(-1);await session.unbind();retry.entries[0].callback();oldTimer.callback();await session.status();assert.equal(pushes,1);assert.equal((await session.status()).bound,false);
});
test('系统安全存储异常时不回退写入普通存储',async()=>{
 const ctx=fixture();ctx.secure.set=async()=>{throw new Error('secure unavailable');};const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,async()=>ok({device_id:'d',device_token:'secret'}));await assert.rejects(session.bind('https://hub.example','12345678'),/secure unavailable/);assert.equal(ctx.regular.size,0);assert.doesNotMatch([...ctx.regular.values()].join(''),/secret|12345678/);
});
test('播放进度按源协议发送，重复位置不会重复推送',async()=>{
 const ctx=fixture(),calls=[];ctx.sources.save(source);const fetcher=async(url,options)=>{calls.push({url,options});if(url.endsWith('/device/bind'))return ok({device_id:'d',device_token:'secret'});if(url.includes('/device/sync/pull'))return ok({items:[],next_seq:0,generation:1});if(url.endsWith('/device/settings'))return ok({});if(url.endsWith('/device/sync/push'))return ok({accepted:1,ignored:0});throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher,()=>100),progress={mediaId:media.id,episodeId:'ep1',episodeLabel:'第1集',lineName:'A',episodeNumber:1,positionMs:7000,durationMs:20000,updatedAt:20,isHidden:false};await session.bind('https://hub.example','12345678');ctx.media.saveProgress(progress,media);await session.flushProgress(media,progress);await session.flushProgress(media,progress);
 const requests=calls.filter(call=>call.url.endsWith('/device/sync/push'));assert.equal(requests.length,1);assert.equal(requests[0].options.headers['X-Sync-Trigger'],'auto_progress');const item=JSON.parse(requests[0].options.body).items[0];assert.equal(item.entity,'progress');assert.equal(item.payload.position_ms,7000);assert.equal(item.payload.episode_index,0);assert.ok(item.key.endsWith(':A:0'));await session.shutdown();
});
test('关闭时取消重试，未发送的收藏写入持久队列',async()=>{
 const ctx=fixture(),events=timers();ctx.sources.save(source);let pushes=0;const fetcher=async url=>{if(url.endsWith('/device/bind'))return ok({device_id:'d',device_token:'secret'});if(url.includes('/device/sync/pull'))return ok({items:[],next_seq:0,generation:1});if(url.endsWith('/device/settings'))return ok({});if(url.endsWith('/device/sync/push')){pushes++;return ok({accepted:1,ignored:0});}throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher,()=>100,undefined,events);await session.bind('https://hub.example','12345678');session.favoriteChanged(media,true);await session.shutdown();assert.equal(pushes,0);const state=JSON.parse(ctx.regular.get('hub.outbox.v1'));assert.ok(state.pending.some(row=>row.item.entity==='favorite'));assert.equal(events.entries.find(entry=>entry.delay===2000).cancelled,true);
});
test('关闭与重新挂载交错时按顺序恢复同步会话',async()=>{
 const ctx=fixture(),events=timers();ctx.sources.save(source);let pulls=0,pushes=0;const fetcher=async url=>{if(url.endsWith('/device/bind'))return ok({device_id:'d',device_token:'secret'});if(url.includes('/device/sync/pull')){pulls++;return ok({items:[],next_seq:0,generation:1});}if(url.endsWith('/device/settings'))return ok({});if(url.endsWith('/device/sync/push')){pushes++;return ok({accepted:1,ignored:0});}throw new Error('unexpected');};
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher,()=>100,undefined,events);await session.bind('https://hub.example','12345678');const closing=session.shutdown(),reopening=session.start();await Promise.all([closing,reopening]);assert.equal(pulls,2);session.favoriteChanged(media,true);events.entries.filter(entry=>entry.delay===2000&&!entry.cancelled).at(-1).callback();await session.status();assert.equal(pushes,1);await session.shutdown();
});

test('启动通知在媒体入库之后发送，后续设置请求失败仍刷新本地页面，注销后停止通知',async()=>{
 const ctx=fixture();
 ctx.sources.save(source);
 const credentials=new HubSecureCredentials(ctx.secure);
 await credentials.save({hubUrl:'https://hub.example',deviceId:'d',token:'demo'});
 const key=sha('https://source.example/api')+':42';
 const fetcher=async url=>{
  if(url.includes('/device/sync/pull'))return ok({items:[{entity:'favorite',key,updated_at:30,deleted:false,payload:{title:'同步收藏'}}],next_seq:1,generation:1});
  throw Error('settings offline');
 };
 const session=new HubSession(ctx.secure,ctx.storage,ctx.sources,ctx.media,sha,fetcher,()=>100,undefined,timers());
 const results=[],off=session.onLaunchPull(()=>results.push(ctx.media.favorites()[0]?.title));
 try{
  await assert.rejects(session.start());
  assert.deepEqual(results,['同步收藏']);
  off();await assert.rejects(session.start());assert.equal(results.length,1);
 }finally{off();await session.shutdown();}
});
