import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TmdbMetadataRepository} from '../src/core/tmdbRepository.ts';

function fixture(){const records=new Map(),overrides=new Map(),images=new Map(),cache={getDetails:async id=>records.get(id),putDetails:async(id,value)=>records.set(id,value),getOverride:async id=>overrides.get(id),setOverride:async(id,value)=>overrides.set(id,value),getCachedImagePath:async url=>images.get(url),cacheImage:async()=>{}};return {cache,records,overrides,images};}
const media={id:'media-1',title:'剧名',kind:'series',year:2024};
const match={id:42,mediaType:'tv',title:'剧名',originalTitle:'Series',overview:'简介',year:2024,posterUrl:'https://image.tmdb.org/p.jpg',backdropUrl:'',rating:8};
const details={...match,runtime:45,seasons:[{id:1,seasonNumber:1,name:'第一季',overview:'',posterUrl:'',episodes:[]}],cast:[],genres:['剧情'],releaseDate:'2024-01-01',level:'base'};
test('预览、详情与丰富信息逐级缓存且不写入本地图片路径',async()=>{
 const f=fixture();f.images.set(match.posterUrl,'/tmp/poster image.jpg');const calls=[],client={findBestMatch:async()=>{calls.push('match');return match;},getDetails:async value=>{calls.push(['details',value.posterUrl]);return details;},getEnrichedDetails:async value=>{calls.push(['enrich',value.posterUrl]);return {...value,level:'enriched'};},search:async()=>[]};const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client);
 assert.equal((await repo.loadPreviewForMedia(media)).level,'preview');assert.equal((await repo.loadDetailsForMedia(media)).level,'base');const final=await repo.loadEnrichmentForMedia(media);assert.equal(final.level,'enriched');assert.equal(final.posterUrl,'file:///tmp/poster%20image.jpg');assert.equal(f.records.get(media.id).posterUrl,match.posterUrl);assert.deepEqual(calls,['match',['details',match.posterUrl],['enrich',match.posterUrl]]);
});
test('无凭据时读取已有缓存，手动匹配只允许存在的季',async()=>{
 const f=fixture();f.records.set(media.id,details);let calls=0;const offline=new TmdbMetadataRepository(f.cache,async()=>null,()=>1000,()=>{calls++;throw new Error();});assert.equal((await offline.loadPreviewForMedia(media)).title,'剧名');assert.deepEqual(await offline.search('剧名'),[]);assert.equal(calls,0);
 const client={findBestMatch:async()=>match,getDetails:async()=>details,getEnrichedDetails:async value=>value,search:async()=>[]};const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client);
 assert.equal(await repo.selectForMedia(media,{...match,matchedSeason:3}),undefined);assert.equal(f.overrides.size,0);await repo.selectForMedia(media,{...match,matchedSeason:1});assert.equal(f.overrides.get(media.id).matchedSeason,1);
});

function deferred(){let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};}
test('清空缓存时图片路径读取迟到，不向页面返回已失效的缓存详情',async()=>{
 for(const method of ['loadCachedForMedia','loadPreviewForMedia','loadDetailsForMedia','loadEnrichmentForMedia']){
  const f=fixture(),started=deferred(),release=deferred();let epoch=0;f.cache.epoch=()=>epoch;
  f.records.set(media.id,{...details,level:method==='loadEnrichmentForMedia'?'enriched':'base'});
  f.cache.getCachedImagePath=async url=>{if(url===match.posterUrl){started.resolve();await release.promise;return '/cache/deleted.jpg';}};
  const repo=new TmdbMetadataRepository(f.cache,async()=>null,()=>1000),loading=repo[method](media);await started.promise;epoch++;f.records.clear();release.resolve();
  assert.equal(await loading,undefined,method);
 }
});
test('手动切换匹配时旧缓存图片读取迟到，不会返回旧匹配',async()=>{
 const f=fixture(),started=deferred(),release=deferred(),chosen={...match,id:99,title:'新匹配',posterUrl:''};f.records.set(media.id,details);
 f.cache.getCachedImagePath=async url=>{if(url===match.posterUrl){started.resolve();await release.promise;return '/cache/old.jpg';}};
 const client={findBestMatch:async()=>match,getDetails:async value=>({...details,...value,level:'base'}),getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client),old=repo.loadCachedForMedia(media);await started.promise;
 assert.equal((await repo.selectForMedia(media,chosen)).id,99);release.resolve();assert.equal(await old,undefined);assert.equal(f.records.get(media.id).id,99);
});
test('新匹配开始时已写入的自动匹配不能在图片读取结束后返回旧结果',async()=>{
 const f=fixture(),started=deferred(),release=deferred(),chosen={...match,id:99,title:'新匹配',posterUrl:''};
 f.cache.getCachedImagePath=async url=>{if(url===match.posterUrl){started.resolve();await release.promise;return '/cache/old.jpg';}};
 const client={findBestMatch:async()=>match,getDetails:async value=>({...details,...value,level:'base'}),getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client),old=repo.loadPreviewForMedia(media);await started.promise;
 const selected=repo.selectForMedia(media,chosen);release.resolve();assert.equal(await old,undefined);assert.equal((await selected).id,99);assert.equal(f.records.get(media.id).id,99);
});
test('手动匹配后迟到的自动匹配不能覆盖持久化结果',async()=>{
 const f=fixture(),pending=deferred(),started=deferred(),chosen={...match,id:99,title:'手动选择'};
 const client={findBestMatch:async()=>{started.resolve();return pending.promise;},getDetails:async value=>({...details,...value,level:'base'}),getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client);
 const old=repo.loadPreviewForMedia(media);await started.promise;
 const selected=await repo.selectForMedia(media,chosen);assert.equal(selected.id,99);
 pending.resolve(match);assert.equal(await old,undefined);
 assert.equal(f.records.get(media.id).id,99);assert.equal(f.overrides.get(media.id).id,99);
});
test('已开始的旧缓存写入结束后，手动选择仍是最终结果',async()=>{
 const f=fixture(),started=deferred(),release=deferred(),chosen={...match,id:99,title:'手动选择'};
 const put=f.cache.putDetails;f.cache.putDetails=async(id,value)=>{if(value.id===match.id){started.resolve();await release.promise;}await put(id,value);};
 const client={findBestMatch:async()=>match,getDetails:async value=>({...details,...value,level:'base'}),getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client);
 const old=repo.loadPreviewForMedia(media);await started.promise;
 const selected=repo.selectForMedia(media,chosen);release.resolve();await old;assert.equal((await selected).id,99);
 assert.equal(f.records.get(media.id).id,99);assert.equal(f.overrides.get(media.id).id,99);
});
test('后一次手动匹配优先于较晚返回的前一次请求',async()=>{
 const f=fixture(),pending=deferred(),started=deferred(),first={...match,id:10},second={...match,id:11};
 const client={findBestMatch:async()=>match,getDetails:async value=>{if(value.id===10){started.resolve();await pending.promise;}return {...details,...value,level:'base'};},getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client);
 const old=repo.selectForMedia(media,first);await started.promise;assert.equal((await repo.selectForMedia(media,second)).id,11);
 pending.resolve();assert.equal(await old,undefined);assert.equal(f.records.get(media.id).id,11);assert.equal(f.overrides.get(media.id).id,11);
});
test('写入手动匹配期间开始的新请求失败时，已开始的匹配和详情保持一致',async()=>{
 const f=fixture(),started=deferred(),release=deferred(),first={...match,id:10},second={...match,id:11};
 const set=f.cache.setOverride;f.cache.setOverride=async(id,value)=>{await set(id,value);if(value.id===10){started.resolve();await release.promise;}};
 const client={findBestMatch:async()=>match,getDetails:async value=>{if(value.id===11)throw Error('offline');return {...details,...value,level:'base'};},getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(f.cache,async()=>'token',()=>1000,()=>client);
 const old=repo.selectForMedia(media,first);await started.promise;await assert.rejects(repo.selectForMedia(media,second),/offline/);
 release.resolve();assert.equal(await old,undefined);assert.equal(f.records.get(media.id).id,10);assert.equal(f.overrides.get(media.id).id,10);
});
test('清空缓存期间迟到的自动匹配不会重新写入详情或图片，后续新请求可正常缓存',async()=>{
 const {TmdbFileCache}=await import('../src/core/tmdbCache.ts'),{createHash}=await import('node:crypto');const files=new Map(),io={hash:value=>createHash('sha256').update(value).digest('hex'),read:async path=>files.get(path),write:async(path,value)=>files.set(path,value),exists:async path=>files.has(path),download:async(_url,path)=>files.set(path,'image'),list:async()=>[...files].map(([path,value])=>({path,size:value.length})),remove:async path=>files.delete(path),absolute:path=>`/cache/${path}`};
 const cache=new TmdbFileCache(io,()=>10),pending=deferred(),started=deferred();let searches=0;
 const client={findBestMatch:async()=>{if(++searches===1){started.resolve();return pending.promise;}return match;},getDetails:async()=>details,getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(cache,async()=>'token',()=>1000,()=>client);await cache.setOverride('other',match);
 const old=repo.loadPreviewForMedia(media);await started.promise;await cache.clearAll();pending.resolve(match);assert.equal(await old,undefined);assert.equal(await cache.getDetails(media.id),undefined);assert.equal((await cache.getOverride('other')).id,match.id);assert.equal((await cache.stats()).imageCount,0);
 assert.equal((await repo.loadPreviewForMedia(media)).id,match.id);assert.equal((await cache.getDetails(media.id)).id,match.id);
});
test('仅清理过期缓存不会取消进行中的元数据请求',async()=>{
 const {TmdbFileCache}=await import('../src/core/tmdbCache.ts'),{createHash}=await import('node:crypto');const files=new Map(),io={hash:value=>createHash('sha256').update(value).digest('hex'),read:async path=>files.get(path),write:async(path,value)=>files.set(path,value),exists:async path=>files.has(path),download:async(_url,path)=>files.set(path,'image'),list:async()=>[...files].map(([path,value])=>({path,size:value.length})),remove:async path=>files.delete(path),absolute:path=>`/cache/${path}`};
 const cache=new TmdbFileCache(io,()=>10),pending=deferred(),started=deferred(),client={findBestMatch:async()=>{started.resolve();return pending.promise;},getDetails:async()=>details,getEnrichedDetails:async value=>value,search:async()=>[]};
 const repo=new TmdbMetadataRepository(cache,async()=>'token',()=>1000,()=>client),loading=repo.loadPreviewForMedia(media);await started.promise;await cache.clearExpired();pending.resolve(match);assert.equal((await loading).id,match.id);assert.equal((await cache.getDetails(media.id)).id,match.id);
});
