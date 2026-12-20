import {test} from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {DownloadManager} from '../src/core/downloadManager.ts';
const manifest='#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:4,\na.ts\n#EXTINF:5,\nb.ts\n#EXT-X-ENDLIST\n';
function fixture(){const data=new Map(),parts=new Map();const io={idFor:key=>createHash('md5').update(key).digest('hex'),fetchPlaylist:async()=>manifest,prepare:async()=>{},partSize:async(id,i)=>parts.get(`${id}:${i}`)??0,downloadPart:async(id,i)=>{parts.set(`${id}:${i}`,100);return 100;},writePlaylist:async(id)=>`/${id}/index.m3u8`,removeTask:async(id)=>{for(const k of parts.keys())if(k.startsWith(`${id}:`))parts.delete(k);}};return {data,parts,io,store:{getString:k=>data.get(k),set:(k,v)=>data.set(k,v)}};}
test('队列数据损坏时保留原文和分片，不启动下载或覆盖记录',async()=>{
 const valid={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'downloading',createdAt:0,updatedAt:0,totalSegments:2,completedSegments:1,totalBytes:100,downloadedBytes:50};
 const invalid=['',JSON.stringify([null]),JSON.stringify([{...valid,id:''}]),JSON.stringify([{...valid,sourceUrl:'bad'}]),JSON.stringify([{...valid,status:'unknown'}]),JSON.stringify([{...valid,downloadedBytes:-1}]),JSON.stringify([{...valid,outputPath:42}]),JSON.stringify([valid,{...valid,taskKey:'other'}]),JSON.stringify([valid,{...valid,id:'other'}])];
 for(const raw of invalid){const f=fixture();f.data.set('download.tasks.v1',raw);f.parts.set('old:0',50);let fetches=0,removals=0,writes=0;f.io.fetchPlaylist=async()=>{fetches++;return manifest;};f.io.removeTask=async()=>{removals++;};const set=f.store.set;f.store.set=(key,value)=>{writes++;set(key,value);};const s=new DownloadManager(f.store,f.io);
  assert.throws(()=>s.initialize(),/下载任务数据损坏/);assert.throws(()=>s.list(),/下载任务数据损坏/);await s.whenIdle();assert.equal(f.data.get('download.tasks.v1'),raw);assert.equal(f.parts.get('old:0'),50);assert.equal(fetches,0);assert.equal(removals,0);assert.equal(writes,0);
 }
});
test('持久化记录恢复后，同一管理器可重新初始化并保留旧版完成任务',()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io),key='download.tasks.v1',old={id:'legacy',taskKey:'legacy',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'completed',createdAt:1,updatedAt:2,totalSegments:1,completedSegments:1,totalBytes:50,downloadedBytes:50,outputPath:'/legacy/index.m3u8'};
 f.data.set(key,'');assert.throws(()=>s.initialize(),/下载任务数据损坏/);f.data.set(key,JSON.stringify([old]));assert.deepEqual(s.list(),[old]);assert.equal(JSON.parse(f.data.get(key))[0].outputPath,old.outputPath);
});
test('新任务必须满足重启恢复规则，无效字段不能污染已有队列',()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);
 const valid={mediaId:'valid',sourceUrl:'https://example.test/a.m3u8'},existing=s.enqueue(valid),before=f.data.get('download.tasks.v1');
 for(const request of [{...valid,mediaId:'bad-number',episodeNumber:NaN},{...valid,mediaId:'bad-title',title:null},{...valid,mediaId:'bad-episode',episodeId:42},{...valid,mediaId:null},{...valid,sourceUrl:null}]){
  assert.throws(()=>s.enqueue(request),/下载任务数据无效|下载地址必须是有效/);assert.equal(f.data.get('download.tasks.v1'),before);assert.deepEqual(s.list(),[existing]);
 }
 const restarted=new DownloadManager(f.store,f.io);restarted.setBackgrounded(true);assert.deepEqual(restarted.list(),[existing]);
});
test('任务标识碰撞不覆盖原任务或启动新任务',()=>{
 const f=fixture();f.io.idFor=()=> 'same-id';const s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);
 const existing=s.enqueue({mediaId:'first',sourceUrl:'https://example.test/a.m3u8'}),before=f.data.get('download.tasks.v1');
 assert.throws(()=>s.enqueue({mediaId:'second',sourceUrl:'https://example.test/b.m3u8'}),/下载任务数据无效/);assert.equal(f.data.get('download.tasks.v1'),before);assert.deepEqual(s.list(),[existing]);assert.equal(f.parts.size,0);
});
test('已取消任务重新排队时保存失败不会出现未处理异常，恢复存储后仍可重试',async()=>{
 const f=fixture(),task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'cancelled',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0};f.data.set('download.tasks.v1',JSON.stringify([task]));f.parts.set('old:0',100);
 const s=new DownloadManager(f.store,f.io);s.initialize();const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1')throw Error('disk full');set(key,value);};
 s.retry('old');await new Promise(resolve=>setImmediate(resolve));assert.equal(s.list()[0].status,'cancelled');assert.equal(s.list()[0].errorMessage,'保存下载状态失败，请重试');assert.equal(f.parts.size,0);assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].status,'cancelled');
 fail=false;s.retry('old');await new Promise(resolve=>setImmediate(resolve));await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(s.list()[0].errorMessage,undefined);
});
test('删除任务最后一次保存失败时保留可重试任务，不复活已清理文件',async()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);const task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});f.parts.set(`${task.id}:0`,100);
 const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1'&&JSON.parse(value).length===0)throw Error('disk full');set(key,value);};
 await assert.rejects(s.delete(task.id),/disk full/);assert.equal(s.list()[0].status,'cancelled');assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].status,'cancelled');assert.equal(f.parts.size,0);
 fail=false;await s.delete(task.id);assert.deepEqual(s.list(),[]);assert.deepEqual(JSON.parse(f.data.get('download.tasks.v1')),[]);
});
test('暂停排队任务保存失败时不遗留暂停标记，恢复存储后正常运行',async()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);const task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});
 const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1')throw Error('disk full');set(key,value);};
 assert.throws(()=>s.pause(task.id),/disk full/);assert.equal(s.list()[0].status,'queued');fail=false;s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'completed');
});
test('下载中持久化持续失败时释放队列并标记失败，存储恢复后可以重试',async()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io);let release,started;const gate=new Promise(resolve=>release=resolve),start=new Promise(resolve=>started=resolve),download=f.io.downloadPart;
 f.io.downloadPart=async(...args)=>{started();await gate;return download(...args);};const task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await start;
 const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1')throw Error('disk full');set(key,value);};release();await s.whenIdle();
 assert.equal(s.list()[0].status,'failed');assert.equal(s.list()[0].errorMessage,'保存下载状态失败，请重试');fail=false;s.retry(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');
});
test('下载设置保存失败时保持原值和后台暂停状态，恢复后可重试',async()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});
 const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.settings.v1')throw Error('disk full');set(key,value);};
 assert.throws(()=>s.updateSettings({concurrency:2,allowBackground:true}),/disk full/);assert.deepEqual(s.getSettings(),{concurrency:5,allowBackground:false});
 await s.whenIdle();assert.equal(s.list()[0].status,'queued');assert.equal(f.data.has('download.settings.v1'),false);
 fail=false;s.updateSettings({concurrency:2,allowBackground:true});await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.deepEqual(new DownloadManager(f.store,f.io).getSettings(),{concurrency:2,allowBackground:true});
});
test('下载设置 JSON 损坏时使用默认设置，保留队列并可重新保存',async()=>{
 const f=fixture(),task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'queued',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0},raw='{broken';f.data.set('download.tasks.v1',JSON.stringify([task]));f.data.set('download.settings.v1',raw);const s=new DownloadManager(f.store,f.io);
 s.setBackgrounded(true);assert.deepEqual(s.getSettings(),{concurrency:5,allowBackground:false});assert.deepEqual(s.list(),[task]);assert.equal(f.data.get('download.settings.v1'),raw);await s.whenIdle();assert.equal(s.list()[0].status,'queued');
 s.updateSettings({concurrency:2,allowBackground:true});await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.deepEqual(new DownloadManager(f.store,f.io).getSettings(),{concurrency:2,allowBackground:true});
});
test('恢复队列的首次持久化失败后重新初始化，而不是使用未保存的内存状态',()=>{
 const f=fixture(),task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'downloading',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0};f.data.set('download.tasks.v1',JSON.stringify([task]));
 const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1')throw Error('disk full');set(key,value);};const s=new DownloadManager(f.store,f.io);
 assert.throws(()=>s.setBackgrounded(true),/disk full/);assert.throws(()=>s.list(),/disk full/);assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].status,'downloading');
 fail=false;assert.equal(s.list()[0].status,'queued');assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].status,'queued');
});
test('加入任务时持久化失败不会留下不可运行的幽灵任务，恢复后可以重新加入',async()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io),request={mediaId:'m',sourceUrl:'https://example.test/a.m3u8'};s.setBackgrounded(true);
 const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1')throw Error('disk full');set(key,value);};
 assert.throws(()=>s.enqueue(request),/disk full/);assert.equal(s.list().length,0);assert.deepEqual(JSON.parse(f.data.get('download.tasks.v1')),[]);
 fail=false;s.enqueue(request);assert.equal(s.list().length,1);s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'completed');
});
test('旧版 TS 缓存重新下载时保留任务并先清理旧文件',async()=>{
 const f=fixture(),old={id:'legacy',taskKey:'legacy',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'completed',createdAt:1,updatedAt:1,totalSegments:2,completedSegments:2,totalBytes:200,downloadedBytes:200,outputPath:'/legacy/final.ts'};f.data.set('download.tasks.v1',JSON.stringify([old]));f.parts.set('legacy:0',999);
 let release,started;const gate=new Promise(resolve=>release=resolve),start=new Promise(resolve=>started=resolve),remove=f.io.removeTask;f.io.removeTask=async id=>{started();await gate;await remove(id);};
 const s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);const pending=s.redownload('legacy');await start;assert.equal(s.list()[0].status,'cancelled');assert.equal(s.list()[0].outputPath,undefined);release();await pending;
 assert.equal(s.list()[0].id,'legacy');assert.equal(s.list()[0].status,'queued');assert.equal(s.list()[0].outputPath,undefined);assert.equal(f.parts.size,0);
 s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(s.list()[0].outputPath,'/legacy/index.m3u8');
});
test('任务去重、分片写入、完成状态和跨实例恢复',async()=>{const f=fixture(),s=new DownloadManager(f.store,f.io),req={mediaId:'m',sourceUrl:'https://example.test/index.m3u8'};const first=s.enqueue(req);assert.equal(s.enqueue(req).id,first.id);await s.whenIdle();const task=s.list()[0];assert.equal(task.status,'completed');assert.equal(task.completedSegments,2);assert.equal(task.downloadedBytes,200);assert.equal(task.outputPath,`/${first.id}/index.m3u8`);assert.equal(new DownloadManager(f.store,f.io).list()[0].status,'completed');});
test('下载任务将编码后的绝对分片地址交给文件下载器',async()=>{
 const f=fixture(),urls=[];f.io.fetchPlaylist=async()=> '#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:5,\nhttps://cdn.example/剧集/第 1 集.ts?token=a%2Fb\n#EXT-X-ENDLIST\n';const download=f.io.downloadPart;f.io.downloadPart=async(id,index,url,referer)=>{urls.push({url,referer});return download(id,index,url,referer);};
 const s=new DownloadManager(f.store,f.io);s.enqueue({mediaId:'m',sourceUrl:'https://example.test/index.m3u8?other=1'});await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.deepEqual(urls,[{url:'https://cdn.example/%E5%89%A7%E9%9B%86/%E7%AC%AC%201%20%E9%9B%86.ts?token=a%2Fb',referer:'https://example.test/index.m3u8?other=1'}]);
});
test('后台启动时先应用后台状态，再恢复未完成的下载任务',async()=>{
 const f=fixture(),task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'downloading',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0};f.data.set('download.tasks.v1',JSON.stringify([task]));let calls=0;const fetch=f.io.fetchPlaylist;f.io.fetchPlaylist=async(...args)=>{calls++;return fetch(...args);};
 const s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);await s.whenIdle();assert.equal(calls,0);assert.equal(s.list()[0].status,'queued');
 s.setBackgrounded(false);await s.whenIdle();assert.equal(calls,1);assert.equal(s.list()[0].status,'completed');
});
test('后台启动时已允许后台下载则正常恢复任务',async()=>{
 const f=fixture(),task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'queued',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0};f.data.set('download.tasks.v1',JSON.stringify([task]));f.data.set('download.settings.v1',JSON.stringify({concurrency:1,allowBackground:true}));let calls=0;const fetch=f.io.fetchPlaylist;f.io.fetchPlaylist=async(...args)=>{calls++;return fetch(...args);};
 const s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);await s.whenIdle();assert.equal(calls,1);assert.equal(s.list()[0].status,'completed');
});
test('暂停进行中的任务，再恢复已写入分片',async()=>{const f=fixture();let release,started;const startedPromise=new Promise(r=>started=r),gate=new Promise(r=>release=r);let calls=0;f.io.downloadPart=async(id,i)=>{calls++;if(i===0){started();await gate;}f.parts.set(`${id}:${i}`,42);return 42;};const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await startedPromise;s.pause(task.id);release();await s.whenIdle();assert.equal(s.list()[0].status,'paused');s.resume(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(calls,2);});
test('主清单或子清单请求期间暂停、取消或进入后台后，不继续请求下一层并可恢复',async()=>{
 const master=next=>`#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\n${next}\n`;
 for(const stop of ['pause','cancel','background'])for(const blockedCall of [1,2]){
  const f=fixture(),calls=[];let release,started;const gate=new Promise(resolve=>release=resolve),start=new Promise(resolve=>started=resolve);let blocked=true;
  f.io.fetchPlaylist=async url=>{calls.push(url);if(blocked&&calls.length===blockedCall){started();await gate;blocked=false;}return url.endsWith('/index.m3u8')?master('child.m3u8'):url.endsWith('/child.m3u8')?master('last.m3u8'):manifest;};
  const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/index.m3u8'});await start;
  if(stop==='pause')s.pause(task.id);else if(stop==='cancel')s.cancel(task.id);else s.setBackgrounded(true);
  release();await s.whenIdle();assert.equal(calls.length,blockedCall,`${stop} at ${blockedCall}`);assert.equal(s.list()[0].status,stop==='cancel'?'cancelled':'paused');assert.equal(f.parts.size,0);
  if(stop==='background')s.setBackgrounded(false);else s.resume(task.id);
  if(stop==='cancel')await new Promise(resolve=>setImmediate(resolve));
  await s.whenIdle();assert.equal(s.list()[0].status,'completed',`${stop} at ${blockedCall}`);assert.equal(f.parts.size,2);
 }
});
test('错误保留失败状态，重试成功；加密媒体不得伪装完成',async()=>{const f=fixture();let broken=true;f.io.downloadPart=async()=>{if(broken)throw Error('offline');return 5;};const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await s.whenIdle();assert.equal(s.list()[0].status,'failed');broken=false;s.retry(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');const g=fixture();g.io.fetchPlaylist=async()=>manifest.replace('#EXT-X-ENDLIST','#EXT-X-KEY:METHOD=AES-128\n#EXT-X-ENDLIST');const other=new DownloadManager(g.store,g.io);other.enqueue({mediaId:'m',sourceUrl:'https://example.test/b.m3u8'});await other.whenIdle();assert.equal(other.list()[0].status,'failed');});
test('无效分片大小不会生成完成清单，恢复正常后可重试',async()=>{
 for(const invalid of [-1,NaN,Infinity,1.5]){const f=fixture();let calls=0,writes=0,broken=true;const download=f.io.downloadPart,write=f.io.writePlaylist;f.io.downloadPart=async(...args)=>{calls++;return broken?invalid:download(...args);};f.io.writePlaylist=async(...args)=>{writes++;return write(...args);};const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await s.whenIdle();assert.equal(calls,3);assert.equal(s.list()[0].status,'failed');assert.equal(s.list()[0].completedSegments,0);assert.equal(writes,0);broken=false;s.retry(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(writes,1);}
});
test('已保存分片大小无法确认时不复用文件',async()=>{
 const f=fixture();f.io.partSize=async()=>Infinity;let writes=0;f.io.writePlaylist=async()=>{writes++;return '/bad';};const s=new DownloadManager(f.store,f.io);s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await s.whenIdle();assert.equal(s.list()[0].status,'failed');assert.match(s.list()[0].errorMessage,/分片大小/);assert.equal(writes,0);
});
test('删除下载中的任务等待当前写入结束并移除文件',async()=>{const f=fixture();let release,started;const start=new Promise(r=>started=r),gate=new Promise(r=>release=r);f.io.downloadPart=async(id,i)=>{started();await gate;f.parts.set(`${id}:${i}`,42);return 42;};const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await start;const deletion=s.delete(task.id);release();await deletion;assert.equal(s.list().length,0);assert.equal(f.parts.size,0);});
test('后台自动暂停后手动暂停，回前台不会撤销手动暂停',async()=>{const f=fixture();let release,started;const start=new Promise(r=>started=r),gate=new Promise(r=>release=r);f.io.downloadPart=async(id,i)=>{started();await gate;f.parts.set(`${id}:${i}`,42);return 42;};const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await start;s.setBackgrounded(true);release();await s.whenIdle();assert.equal(s.list()[0].status,'paused');s.pause(task.id);s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'paused');s.resume(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');});
test('后台暂停后允许后台下载可恢复任务',async()=>{const f=fixture();let release,started;const start=new Promise(r=>started=r),gate=new Promise(r=>release=r);f.io.downloadPart=async(id,i)=>{started();await gate;f.parts.set(`${id}:${i}`,42);return 42;};const s=new DownloadManager(f.store,f.io);s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await start;s.setBackgrounded(true);release();await s.whenIdle();assert.equal(s.list()[0].status,'paused');s.updateSettings({concurrency:5,allowBackground:true});await s.whenIdle();assert.equal(s.list()[0].status,'completed');});
test('取消后立即重试必须等旧分片清理完，不能删除新任务的数据',async()=>{
 const f=fixture();let releasePart,partStarted,releaseCleanup,cleanupStarted;
 const partGate=new Promise(r=>releasePart=r),partStart=new Promise(r=>partStarted=r),cleanupGate=new Promise(r=>releaseCleanup=r),cleanupStart=new Promise(r=>cleanupStarted=r);let calls=0,cleanups=0;
 f.io.downloadPart=async(id,i)=>{calls++;if(calls===1){partStarted();await partGate;}f.parts.set(`${id}:${i}`,42);return 42;};
 const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await partStart;const original=f.io.removeTask;f.io.removeTask=async id=>{cleanups++;if(cleanups===1){cleanupStarted();await cleanupGate;}await original(id);};s.cancel(task.id);s.retry(task.id);releasePart();await cleanupStart;assert.equal(calls,1);assert.equal(s.list()[0].status,'cancelled');
 const completed=new Promise(resolve=>{const unsubscribe=s.subscribe(()=>{if(s.list().some(item=>item.status==='completed')){unsubscribe();resolve();}});});releaseCleanup();await completed;assert.equal(s.list()[0].completedSegments,2);assert.equal(f.parts.size,2);
});
test('恢复时清单变化会丢弃旧分片，避免不同版本的视频混合',async()=>{const f=fixture();let playlist=manifest,fail=true;const requested=[];f.io.fetchPlaylist=async()=>playlist;f.io.downloadPart=async(id,index,url)=>{requested.push(url);if(index===1&&fail)throw Error('offline');f.parts.set(`${id}:${index}`,url.includes('new')?222:111);return f.parts.get(`${id}:${index}`);};const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/list.m3u8'});await s.whenIdle();assert.equal(s.list()[0].status,'failed');assert.equal(f.parts.get(`${task.id}:0`),111);playlist=manifest.replace('a.ts','new-a.ts').replace('b.ts','new-b.ts');fail=false;requested.length=0;s.retry(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(f.parts.get(`${task.id}:0`),222);assert.equal(f.parts.get(`${task.id}:1`),222);assert.deepEqual(requested.map(url=>new URL(url).pathname),['/new-a.ts','/new-b.ts']);});
test('新清单清理旧缓存时暂停，持久化进度清零且重启后重新清理',async()=>{
 const f=fixture(),old={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/list.m3u8',status:'paused',createdAt:0,updatedAt:0,totalSegments:2,completedSegments:1,totalBytes:200,downloadedBytes:100,playlistFingerprint:'old-fingerprint',outputPath:'/old/index.m3u8'};
 f.data.set('download.tasks.v1',JSON.stringify([old]));f.parts.set('old:0',999);
 let release,started;const gate=new Promise(resolve=>release=resolve),start=new Promise(resolve=>started=resolve),remove=f.io.removeTask;let cleanups=0;
 f.io.removeTask=async id=>{if(++cleanups===1){started();await gate;}await remove(id);};
 const s=new DownloadManager(f.store,f.io);s.resume('old');await start;
 const persisted=JSON.parse(f.data.get('download.tasks.v1'))[0];assert.equal(persisted.completedSegments,0);assert.equal(persisted.downloadedBytes,0);assert.equal(persisted.playlistFingerprint,undefined);assert.equal(persisted.outputPath,undefined);
 s.pause('old');release();await s.whenIdle();assert.equal(s.list()[0].status,'paused');assert.equal(s.list()[0].completedSegments,0);
 // 模拟旧清理未完成时进程退出留下的文件，恢复不能信任它。
 f.parts.set('old:0',999);const restarted=new DownloadManager(f.store,f.io);restarted.resume('old');await restarted.whenIdle();assert.equal(restarted.list()[0].status,'completed');assert.equal(f.parts.get('old:0'),100);assert.equal(cleanups,2);
});
test('新清单旧缓存清理失败时不显示旧进度，重试后完成',async()=>{
 const f=fixture(),old={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/list.m3u8',status:'paused',createdAt:0,updatedAt:0,totalSegments:2,completedSegments:1,totalBytes:200,downloadedBytes:100,playlistFingerprint:'old-fingerprint'};
 f.data.set('download.tasks.v1',JSON.stringify([old]));f.parts.set('old:0',999);const remove=f.io.removeTask;let fail=true;f.io.removeTask=async id=>{if(fail)throw Error('disk busy');await remove(id);};
 const s=new DownloadManager(f.store,f.io);s.resume('old');await s.whenIdle();assert.equal(s.list()[0].status,'failed');assert.equal(s.list()[0].completedSegments,0);assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].playlistFingerprint,undefined);
 fail=false;s.retry('old');await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(f.parts.get('old:0'),100);
});
test('新清单的进度无法保存时不删除旧缓存，恢复存储后可重试',async()=>{
 const f=fixture(),old={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/list.m3u8',status:'paused',createdAt:0,updatedAt:0,totalSegments:2,completedSegments:1,totalBytes:200,downloadedBytes:100,playlistFingerprint:'old-fingerprint'};
 f.data.set('download.tasks.v1',JSON.stringify([old]));f.parts.set('old:0',999);const s=new DownloadManager(f.store,f.io);s.initialize();const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1'&&JSON.parse(value)[0]?.playlistFingerprint===undefined)throw Error('disk full');set(key,value);};
 s.resume('old');await s.whenIdle();assert.equal(s.list()[0].status,'failed');assert.equal(f.parts.get('old:0'),999);assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].playlistFingerprint,'old-fingerprint');
 fail=false;s.retry('old');await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(f.parts.get('old:0'),100);
});
test('旧版未记录清单指纹的未完成任务重新下载，完成任务不受影响',async()=>{const f=fixture(),key='download.tasks.v1',old={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'paused',createdAt:0,updatedAt:0,totalSegments:2,completedSegments:1,totalBytes:200,downloadedBytes:100};f.data.set(key,JSON.stringify([old,{...old,id:'completed',taskKey:'completed',status:'completed',outputPath:'/cache/index.m3u8'}]));f.parts.set('old:0',987);const s=new DownloadManager(f.store,f.io);s.resume('old');await s.whenIdle();assert.equal(f.parts.get('old:0'),100);assert.equal(s.list().find(item=>item.id==='completed').outputPath,'/cache/index.m3u8');assert.equal(s.list().find(item=>item.id==='completed').status,'completed');});
test('重启后重试已取消任务必须先清理残留分片',async()=>{
 const f=fixture();const {parseMediaPlaylist}=await import('../src/core/hlsPlaylist.ts');const url='https://example.test/list.m3u8',playlist=parseMediaPlaylist(manifest,url);
 const fingerprint=f.io.idFor(JSON.stringify([playlist.uri,playlist.targetDurationMs,playlist.segments.map(segment=>[segment.uri,segment.durationUs])]));
 const task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:url,status:'cancelled',createdAt:0,updatedAt:0,totalSegments:2,completedSegments:1,totalBytes:100,downloadedBytes:100,playlistFingerprint:fingerprint};
 f.data.set('download.tasks.v1',JSON.stringify([task]));f.parts.set('old:0',999);
 let release,started;const gate=new Promise(resolve=>release=resolve),start=new Promise(resolve=>started=resolve),remove=f.io.removeTask;let downloads=0;
 f.io.removeTask=async id=>{started();await gate;await remove(id);};const download=f.io.downloadPart;f.io.downloadPart=async(...args)=>{downloads++;return download(...args);};
 const s=new DownloadManager(f.store,f.io);s.retry('old');await start;assert.equal(downloads,0);assert.equal(s.list()[0].status,'cancelled');assert.equal(f.parts.get('old:0'),999);
 const completed=new Promise(resolve=>{const unsubscribe=s.subscribe(()=>{if(s.list()[0]?.status==='completed'){unsubscribe();resolve();}});});release();await completed;
 assert.equal(downloads,2);assert.equal(f.parts.get('old:0'),100);assert.equal(s.list()[0].status,'completed');
});
test('重启后取消任务的清理失败时不启动新下载，再次重试可恢复',async()=>{
 const f=fixture();const task={id:'old',taskKey:'old',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'cancelled',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0};f.data.set('download.tasks.v1',JSON.stringify([task]));let cleanups=0;const remove=f.io.removeTask;f.io.removeTask=async id=>{if(++cleanups===1)throw Error('disk busy');await remove(id);};
 const s=new DownloadManager(f.store,f.io);s.retry('old');await new Promise(resolve=>setImmediate(resolve));assert.equal(s.list()[0].status,'cancelled');assert.match(s.list()[0].errorMessage,/清理缓存失败/);assert.equal(f.parts.size,0);
 const completed=new Promise(resolve=>{const unsubscribe=s.subscribe(()=>{if(s.list()[0]?.status==='completed'){unsubscribe();resolve();}});});s.retry('old');await completed;assert.equal(s.list()[0].status,'completed');assert.ok(cleanups>=2);
});
test('暂停清单请求期间遇到网络错误时保留暂停状态',async()=>{
 const f=fixture();let started,reject;const start=new Promise(resolve=>started=resolve),pending=new Promise((_resolve,fail)=>reject=fail);f.io.fetchPlaylist=()=>{started();return pending;};
 const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await start;s.pause(task.id);reject(Error('offline'));await s.whenIdle();assert.equal(s.list()[0].status,'paused');
 f.io.fetchPlaylist=async()=>manifest;s.resume(task.id);await s.whenIdle();assert.equal(s.list()[0].status,'completed');
});
test('后台暂停时最后一次分片请求失败仍可回前台继续',async()=>{
 const f=fixture();let started,reject,calls=0;const start=new Promise(resolve=>started=resolve),pending=new Promise((_resolve,fail)=>reject=fail),download=f.io.downloadPart;
 f.io.downloadPart=async(...args)=>{if(++calls<3)throw Error('offline');if(calls===3){started();return pending;}return download(...args);};
 const s=new DownloadManager(f.store,f.io),task=s.enqueue({mediaId:'m',sourceUrl:'https://example.test/a.m3u8'});await start;s.setBackgrounded(true);reject(Error('offline'));await s.whenIdle();assert.equal(s.list()[0].status,'paused');
 s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'completed');
});
test('删除手动暂停的任务后重新加入同一集，不继承旧暂停请求',async()=>{
 const f=fixture(),s=new DownloadManager(f.store,f.io),request={mediaId:'m',sourceUrl:'https://example.test/a.m3u8'};
 s.setBackgrounded(true);const old=s.enqueue(request);s.pause(old.id);assert.equal(s.list()[0].status,'paused');
 await s.delete(old.id);assert.equal(s.list().length,0);const next=s.enqueue(request);assert.equal(next.id,old.id);assert.equal(s.list()[0].status,'queued');
 s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(s.list()[0].completedSegments,2);
});
test('删除后台暂停中的任务后重新加入，恢复前台时正常下载',async()=>{
 const f=fixture();let started,release;const start=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve),download=f.io.downloadPart;let calls=0;
 f.io.downloadPart=async(...args)=>{if(++calls===1){started();await gate;}return download(...args);};
 const s=new DownloadManager(f.store,f.io),request={mediaId:'m',sourceUrl:'https://example.test/a.m3u8'},old=s.enqueue(request);await start;
 s.setBackgrounded(true);const deletion=s.delete(old.id);release();await deletion;assert.equal(s.list().length,0);const next=s.enqueue(request);assert.equal(next.id,old.id);
 s.setBackgrounded(false);await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(f.parts.size,2);
});

test('旧缓存重下前无法保存状态时保留文件和完成状态',async()=>{
 const f=fixture(),old={id:'legacy',taskKey:'legacy',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'completed',createdAt:1,updatedAt:1,totalSegments:2,completedSegments:2,totalBytes:200,downloadedBytes:200,outputPath:'/legacy/final.ts'};f.data.set('download.tasks.v1',JSON.stringify([old]));f.parts.set('legacy:0',999);
 const s=new DownloadManager(f.store,f.io);s.initialize();const set=f.store.set;f.store.set=(key,value)=>{if(key==='download.tasks.v1')throw Error('disk full');set(key,value);};
 await assert.rejects(s.redownload('legacy'),/disk full/);assert.equal(f.parts.get('legacy:0'),999);assert.equal(s.list()[0].status,'completed');assert.equal(s.list()[0].outputPath,'/legacy/final.ts');assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].status,'completed');
});

test('旧缓存清理后排队保存失败，重启后保留可重试状态',async()=>{
 const f=fixture(),old={id:'legacy',taskKey:'legacy',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'completed',createdAt:1,updatedAt:1,totalSegments:2,completedSegments:2,totalBytes:200,downloadedBytes:200,outputPath:'/legacy/final.ts'};f.data.set('download.tasks.v1',JSON.stringify([old]));f.parts.set('legacy:0',999);
 const s=new DownloadManager(f.store,f.io);s.setBackgrounded(true);const set=f.store.set;let fail=true;f.store.set=(key,value)=>{if(fail&&key==='download.tasks.v1'&&JSON.parse(value)[0]?.status==='queued')throw Error('disk full');set(key,value);};
 await assert.rejects(s.redownload('legacy'),/disk full/);assert.equal(f.parts.size,0);assert.equal(s.list()[0].status,'cancelled');assert.equal(s.list()[0].outputPath,undefined);assert.equal(JSON.parse(f.data.get('download.tasks.v1'))[0].status,'cancelled');
 fail=false;const restarted=new DownloadManager(f.store,f.io);restarted.retry('legacy');await new Promise(resolve=>setImmediate(resolve));await restarted.whenIdle();assert.equal(restarted.list()[0].status,'completed');assert.equal(restarted.list()[0].outputPath,'/legacy/index.m3u8');
});

test('旧缓存清理失败时保留已取消任务，恢复后可重试',async()=>{
 const f=fixture(),old={id:'legacy',taskKey:'legacy',mediaId:'m',sourceUrl:'https://example.test/a.m3u8',status:'completed',createdAt:1,updatedAt:1,totalSegments:2,completedSegments:2,totalBytes:200,downloadedBytes:200,outputPath:'/legacy/final.ts'};f.data.set('download.tasks.v1',JSON.stringify([old]));let fail=true;const remove=f.io.removeTask;f.io.removeTask=async id=>{if(fail)throw Error('disk busy');await remove(id);};
 const s=new DownloadManager(f.store,f.io);s.initialize();await assert.rejects(s.redownload('legacy'),/清理下载缓存失败/);assert.equal(s.list()[0].status,'cancelled');assert.match(s.list()[0].errorMessage,/清理缓存失败/);
 fail=false;s.retry('legacy');await new Promise(resolve=>setImmediate(resolve));await s.whenIdle();assert.equal(s.list()[0].status,'completed');assert.equal(s.list()[0].outputPath,'/legacy/index.m3u8');
});
