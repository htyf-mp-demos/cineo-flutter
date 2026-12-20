import {test} from 'node:test'; import assert from 'node:assert/strict'; import {MediaStore} from '../src/core/mediaStore.ts';
test('收藏、分集进度与历史跨实例恢复且按时间排序',()=>{const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)};let s=new MediaStore(kv);s.setFavorite({id:'a'},true,1);s.setFavorite({id:'b'},true,2);s.addSearch(' 星 ',1);s.addSearch('星',2);const p={mediaId:'a',positionMs:20,durationMs:100,updatedAt:1,isHidden:false};s.saveProgress({...p,episodeId:'1'},{id:'a'});s.saveProgress({...p,episodeId:'2',updatedAt:2},{id:'a'});s=new MediaStore(kv);assert.deepEqual(s.favorites().map(x=>x.id),['b','a']);assert.deepEqual(s.searches(),['星']);assert.deepEqual(s.history().map(x=>x.value.episodeId),['2','1']);s.removeHistory('a');assert.equal(s.history().length,0);});
test('跨来源合并同名分集进度并保留最新记录',()=>{const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},s=new MediaStore(kv);const a={id:'a',title:'剧',kind:'series',playbackOptions:[]},b={id:'b',title:'剧',kind:'series',playbackOptions:[{id:'b1',label:'线路 B · 第1集'}]};const p={mediaId:'a',episodeId:'a1',episodeLabel:'第1集',episodeNumber:1,positionMs:2500,durationMs:10000,updatedAt:2,isHidden:false};s.saveProgress(p,a);s.saveProgress({...p,mediaId:'b',episodeId:'b1',updatedAt:1,positionMs:100},b);s.mergeHistory(b);const h=s.history();assert.equal(h.length,1);assert.equal(h[0].value.episodeId,'b1');assert.equal(h[0].value.positionMs,2500);assert.equal(h[0].media.id,'b');});
test('首页继续观看选择最近未看完的记录，卡片进度按原版媒体映射取最早记录',()=>{
 const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},s=new MediaStore(kv),media={id:'a',sourceId:'public',title:'剧',kind:'series'};
 s.saveProgress({mediaId:'a',episodeId:'old',positionMs:10000,durationMs:10000,updatedAt:1,isHidden:false},media);
 s.saveProgress({mediaId:'a',episodeId:'new',positionMs:2500,durationMs:10000,updatedAt:2,isHidden:false},media);
 const [item]=s.continueWatching();assert.equal(item.value.episodeId,'new');assert.equal(item.railProgress,1);
 s.saveProgress({mediaId:'a',episodeId:'oldest',positionMs:4000,durationMs:0,updatedAt:0,isHidden:false},media);
 const [withUnknownDuration]=s.continueWatching();assert.equal(withUnknownDuration.value.episodeId,'new');assert.equal(withUnknownDuration.railProgress,0);
});
test('继续观看按影片去重、跳过完成和隐藏记录并排除受保护来源',()=>{const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},s=new MediaStore(kv);const media=(id,title,sourceId='public')=>({id,title,sourceId,kind:'series'});const progress=(item,episodeId,positionMs,updatedAt,isHidden=false)=>s.saveProgress({mediaId:item.id,episodeId,positionMs,durationMs:100,updatedAt,isHidden},item);const a=media('a','同一影片'),b=media('b','同一影片'),hidden=media('h','隐藏'),adult=media('x','受保护','adult'),unknown=media('z','未知时长');progress(a,'one',40,10);progress(a,'two',95,11);progress(b,'one',20,9);progress(hidden,'one',30,12,true);progress(adult,'one',10,13);s.saveProgress({mediaId:unknown.id,positionMs:0,durationMs:0,updatedAt:14,isHidden:false},unknown);assert.deepEqual(s.continueWatching(new Set(['adult'])).map(x=>[x.media.id,x.value.episodeId]),[['z',undefined],['a','one']]);});
test('继续观看按最新记录的隐藏状态筛选，但进度条沿用较早记录',()=>{
 const m=new Map(),s=new MediaStore({getString:k=>m.get(k),set:(k,v)=>m.set(k,v)}),a={id:'a',title:'第一部',sourceId:'s',kind:'series'},b={id:'b',title:'第二部',sourceId:'s',kind:'series'};
 const save=(media,episodeId,positionMs,updatedAt,isHidden)=>s.saveProgress({mediaId:media.id,episodeId,positionMs,durationMs:100,updatedAt,isHidden},media);
 save(a,'unfinished',25,1,false);save(a,'finished',100,4,true);save(b,'older',70,2,true);save(b,'current',20,3,false);
 assert.deepEqual(s.continueWatching().map(({media,value,railProgress})=>[media.id,value.episodeId,railProgress]),[['b','current',.7]]);
});
test('搜索历史去除首尾空格、重复搜索排到最前并持久化',()=>{const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)};let s=new MediaStore(kv);s.addSearch('  星球  ',1);s.addSearch('银河',2);s.addSearch('星球',3);s.addSearch('  ',4);s=new MediaStore(kv);assert.deepEqual(s.searches(),['星球','银河']);});
test('影片详情快照在收藏和各集历史间共享，无快照更新时保留原资料',()=>{
 const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},s=new MediaStore(kv),old={id:'a',title:'旧标题',kind:'series'},details={...old,title:'新标题',posterUrl:'poster'};
 const p={mediaId:'a',episodeId:'one',positionMs:5,durationMs:20,updatedAt:1,isHidden:false};s.setFavorite(old,true,1);s.saveProgress(p,old);s.saveProgress({...p,episodeId:'two',updatedAt:2},details);
 assert.equal(s.favorites()[0].title,'新标题');assert.deepEqual(s.history().map(x=>x.media.title),['新标题','新标题']);
 s.saveProgress({...p,episodeId:'three',updatedAt:3});assert.equal(s.history()[0].media.title,'新标题');
 assert.throws(()=>s.saveProgress(p,{...details,id:'other'}),/不匹配/);
});
test('异步补全只更新剧集元数据，保留新的进度、隐藏状态和影片资料',()=>{
 const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},s=new MediaStore(kv),old={id:'a',title:'旧标题',kind:'series'},fresh={...old,title:'新标题'},staleDetails={...old,title:'远端旧结果'};
 const before={mediaId:'a',episodeId:'one',positionMs:1,durationMs:20,updatedAt:1,isHidden:false},resolved={...before,episodeLabel:'第1集',episodeNumber:1,episodeCount:2};
 s.saveProgress(before,old);s.saveProgress({...before,positionMs:17,updatedAt:2,isHidden:true},fresh);s.enrichProgress(before,resolved,old,staleDetails);
 const entry=s.history()[0];assert.equal(entry.value.positionMs,17);assert.equal(entry.value.updatedAt,2);assert.equal(entry.value.isHidden,true);assert.equal(entry.value.episodeNumber,1);assert.equal(entry.media.title,'新标题');
 s.removeHistory('a');s.enrichProgress(before,resolved,old,staleDetails);assert.equal(s.history().length,0);
});
test('收藏和历史移除后影片快照仍可供无媒体参数的进度保存使用',()=>{
 const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},s=new MediaStore(kv),media={id:'a',title:'影片',kind:'movie'};
 const progress={mediaId:'a',positionMs:1,durationMs:10,updatedAt:1,isHidden:false};s.setFavorite(media,true,1);s.saveProgress(progress,media);s.setFavorite(media,false);s.removeHistory(media.id);s.saveProgress({...progress,positionMs:4,updatedAt:2});
 assert.equal(new MediaStore(kv).history()[0].media.title,'影片');
});
test('旧格式的嵌入式快照可读取并迁移',()=>{
 const m=new Map(),kv={getString:k=>m.get(k),set:(k,v)=>m.set(k,v)},old={id:'a',title:'旧',kind:'movie'},newer={...old,title:'新'},progress={mediaId:'a',positionMs:1,durationMs:10,updatedAt:2,isHidden:false};
 m.set('media.v1',JSON.stringify({favorites:[{media:old,createdAt:1}],progress:[{media:newer,value:progress}],searches:[]}));const s=new MediaStore(kv);assert.equal(s.favorites()[0].title,'新');s.removeHistory('a');s.setFavorite(old,false);s.saveProgress({...progress,updatedAt:3});assert.equal(s.history()[0].media.title,'新');
});

test('批量补全旧历史时保留并发更新与删除，且只提交一次',()=>{
 const values=new Map();let writes=0;const store=new MediaStore({getString:key=>values.get(key),set:(key,value)=>{writes++;values.set(key,value);}});
 const mediaA={id:'a',title:'A',kind:'series'},mediaB={id:'b',title:'B',kind:'series'},mediaC={id:'c',title:'C',kind:'series'};
 const beforeA={mediaId:'a',episodeId:'a1',positionMs:1,durationMs:100,updatedAt:1,isHidden:false},beforeB={mediaId:'b',episodeId:'b1',positionMs:2,durationMs:100,updatedAt:1,isHidden:false},beforeC={mediaId:'c',episodeId:'c1',positionMs:3,durationMs:100,updatedAt:1,isHidden:false};
 store.saveProgress(beforeA,mediaA);store.saveProgress(beforeB,mediaB);store.saveProgress(beforeC,mediaC);
 store.saveProgress({...beforeA,positionMs:80,updatedAt:5,isHidden:true},{...mediaA,title:'新 A'});store.removeHistory('c');writes=0;
 store.enrichProgressBatch([
  {observed:beforeA,resolved:{...beforeA,episodeNumber:1,episodeCount:10},original:mediaA,details:{...mediaA,title:'旧详情 A'}},
  {observed:beforeB,resolved:{...beforeB,episodeNumber:2,episodeCount:12},original:mediaB,details:{...mediaB,title:'详情 B'}},
  {observed:beforeC,resolved:{...beforeC,episodeNumber:3,episodeCount:8},original:mediaC,details:mediaC},
 ]);
 assert.equal(writes,1);const history=store.history();assert.equal(history.length,2);const a=history.find(item=>item.value.mediaId==='a'),b=history.find(item=>item.value.mediaId==='b');
 assert.deepEqual([a.value.positionMs,a.value.updatedAt,a.value.isHidden,a.value.episodeNumber,a.value.episodeCount,a.media.title],[80,5,true,1,10,'新 A']);
 assert.deepEqual([b.value.episodeNumber,b.value.episodeCount,b.media.title],[2,12,'详情 B']);
});

test('批量补全同步收藏和其他分集的影片快照，无变化时不写入',()=>{
 const values=new Map();let writes=0;const store=new MediaStore({getString:key=>values.get(key),set:(key,value)=>{writes++;values.set(key,value);}});
 const media={id:'a',title:'旧信息',kind:'series'},details={...media,title:'补全详情'};
 const first={mediaId:'a',episodeId:'a1',positionMs:1,durationMs:10,updatedAt:1,isHidden:false},second={...first,episodeId:'a2',updatedAt:2};
 store.setFavorite(media,true);store.saveProgress(first,media);store.saveProgress(second,media);writes=0;
 const update={observed:first,resolved:{...first,episodeNumber:1},original:media,details};
 store.enrichProgressBatch([update]);assert.equal(writes,1);assert.equal(store.favorites()[0].title,'补全详情');assert.deepEqual(store.history().map(item=>item.media.title),['补全详情','补全详情']);
 writes=0;store.enrichProgressBatch([update]);assert.equal(writes,0);assert.equal(store.history().find(item=>item.value.episodeId==='a1').value.episodeNumber,1);
});

test('恢复缺失影片快照时保留最新进度、已有详情和已删除历史',()=>{
 const values=new Map(),store=new MediaStore({getString:key=>values.get(key),set:(key,value)=>values.set(key,value)});
 const old={mediaId:'s:1',episodeId:'one',positionMs:100,durationMs:1000,updatedAt:1,isHidden:false};
 store.saveProgress(old);store.saveProgress({...old,episodeId:'two',updatedAt:2});store.saveProgress({...old,mediaId:'s:2',episodeId:'one'});store.saveProgress({...old,mediaId:'s:3',episodeId:'one'});
 store.saveProgress({...old,positionMs:800,updatedAt:5,isHidden:true});store.removeHistory('s:2');store.saveProgress({...old,mediaId:'s:3',updatedAt:4},{id:'s:3',sourceId:'s',remoteId:'3',title:'新资料',kind:'series'});
 store.restoreMissingSnapshots([{id:'s:1',sourceId:'s',remoteId:'1',title:'恢复资料',kind:'series'},{id:'s:2',sourceId:'s',remoteId:'2',title:'已删除',kind:'series'},{id:'s:3',sourceId:'s',remoteId:'3',title:'过期资料',kind:'series'}]);
 const history=store.history();assert.equal(history.length,3);assert.equal(history.find(x=>x.value.mediaId==='s:1'&&x.value.episodeId==='one').value.positionMs,800);assert.equal(history.find(x=>x.value.mediaId==='s:1'&&x.value.episodeId==='one').value.isHidden,true);assert.equal(history.find(x=>x.value.mediaId==='s:1'&&x.value.episodeId==='two').media.title,'恢复资料');assert.equal(store.getMedia('s:2'),undefined);assert.equal(store.getMedia('s:3').title,'新资料');
});

test('缺失快照记录旁已有内嵌资料时，旧远端结果不能覆盖现有资料',()=>{
 const values=new Map(),store=new MediaStore({getString:key=>values.get(key),set:(key,value)=>values.set(key,value)}),value={mediaId:'s:1',episodeId:'one',positionMs:1,durationMs:10,updatedAt:1,isHidden:false},newMedia={id:'s:1',sourceId:'s',remoteId:'1',title:'现有资料',kind:'series'};
 values.set('media.v1',JSON.stringify({favorites:[],searches:[],snapshots:[],progress:[{value,media:newMedia},{value:{...value,episodeId:'two'}}]}));
 store.restoreMissingSnapshots([{...newMedia,title:'远端旧资料'}]);assert.equal(store.history().find(item=>item.value.episodeId==='one').media.title,'现有资料');
});

test('首页一次读取同时取得搜索、续播和收藏，分别遵守历史与收藏的来源过滤',()=>{
 const values=new Map();let reads=0;
 const store=new MediaStore({getString:key=>{reads++;return values.get(key);},set:(key,value)=>values.set(key,value)});
 const publicMedia={id:'public:1',title:'公开影片',sourceId:'public',kind:'series'},adultMedia={id:'adult:1',title:'成人影片',sourceId:'adult',kind:'series'};
 for(const [index,media] of [publicMedia,adultMedia].entries()){
  store.setFavorite(media,true,index+1);
  store.saveProgress({mediaId:media.id,episodeId:'ep1',positionMs:20,durationMs:100,updatedAt:index+1,isHidden:false},media);
 }
 store.addSearch('第一个',1);store.addSearch('第二个',2);
 const historyExcluded=new Set(['adult']),favoriteExcluded=new Set();
 const expected={searches:store.searches().slice(0,12),continued:store.continueWatching(historyExcluded),favorites:store.favorites().filter(item=>!favoriteExcluded.has(item.sourceId))};
 reads=0;assert.deepEqual(store.homeSnapshot(historyExcluded,favoriteExcluded),expected);assert.equal(reads,1);
 store.addSearch('最新',3);reads=0;assert.equal(store.homeSnapshot(historyExcluded,favoriteExcluded).searches[0],'最新');assert.equal(reads,1);
 values.set('media.v1','{broken');assert.throws(()=>store.homeSnapshot(historyExcluded,favoriteExcluded),/媒体库数据损坏/);
});
