import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {TmdbFileCache} from '../src/core/tmdbCache.ts';

function fixture(){const files=new Map(),downloads=[];const io={hash:value=>createHash('sha256').update(value).digest('hex'),read:async path=>files.get(path),write:async(path,value)=>{files.set(path,value);},exists:async path=>files.has(path),download:async(url,path)=>{downloads.push(url);files.set(path,'image-data');},list:async()=>[...files].map(([path,value])=>({path,size:value.length})),remove:async path=>{files.delete(path);},absolute:path=>`/cache/${path}`};return {files,downloads,io};}
const match={id:1,mediaType:'movie',title:'影片',originalTitle:'',overview:'',posterUrl:'https://example.org/p.jpg',backdropUrl:'',rating:8};
const details={...match,seasons:[],cast:[],genres:[],releaseDate:'',level:'base'};
test('详情与图片按过期时间读取并清理，手动匹配默认保留',async()=>{
 const f=fixture();let now=1000;const cache=new TmdbFileCache(f.io,()=>now);await cache.putDetails('a',details,100);await cache.setOverride('a',match);await cache.cacheImage(match.posterUrl,100);assert.equal((await cache.getDetails('a')).title,'影片');assert.match(await cache.getCachedImagePath(match.posterUrl),/^\/cache\/images\//);assert.deepEqual(await cache.stats(),{totalBytes:[...f.files.values()].reduce((sum,item)=>sum+item.length,0),metadataCount:1,imageCount:1,overrideCount:1});now=1100;assert.equal(await cache.getDetails('a'),undefined);assert.equal(await cache.getCachedImagePath(match.posterUrl),undefined);assert.equal(await cache.clearExpired(),3);assert.equal((await cache.getOverride('a')).id,1);await cache.clearAll(true);assert.equal(f.files.size,0);
});
test('并行图片只下载一次，元数据剔除敏感键且不允许非法路径',async()=>{
 const f=fixture(),cache=new TmdbFileCache(f.io,()=>100);await Promise.all([cache.cacheImage(match.posterUrl,100),cache.cacheImage(match.posterUrl,100)]);assert.equal(f.downloads.length,1);await cache.putDetails('../../a',{...details,api_key:'secret',nested:{Authorization:'secret',safe:'ok'}},100);const raw=[...f.files.entries()].find(([path])=>path.startsWith('metadata/'))[1];assert.equal(raw.includes('secret'),false);assert.equal(raw.includes('../../a'),true);assert.equal([...f.files.keys()].some(path=>path.includes('../')),false);await assert.rejects(()=>cache.cacheImage('file:///secret',100));
});
test('并发保存手动匹配不会相互覆盖，清理保留其他文件',async()=>{
 const f=fixture(),cache=new TmdbFileCache(f.io);await Promise.all([cache.setOverride('a',match),cache.setOverride('b',{...match,id:2})]);assert.equal((await cache.getOverride('a')).id,1);assert.equal((await cache.getOverride('b')).id,2);f.files.set('other.txt','user');await cache.clearAll();assert.equal(f.files.get('other.txt'),'user');assert.equal((await cache.getOverride('a')).id,1);
});
test('损坏的结构不作为可用详情或手动匹配返回',async()=>{
 const f=fixture(),cache=new TmdbFileCache(f.io,()=>0),id='a',path=`metadata/${f.io.hash(id)}.json`;f.files.set(path,JSON.stringify({expiresAt:100,data:{id:1}}));f.files.set('overrides.json',JSON.stringify({a:{id:1}}));assert.equal(await cache.getDetails(id),undefined);assert.equal(await cache.getOverride(id),undefined);
});
test('清理等待进行中的图片下载，避免旧图片在清理后重新出现',async()=>{
 const f=fixture();let started,finish;const began=new Promise(resolve=>{started=resolve;}),release=new Promise(resolve=>{finish=resolve;});f.io.download=async(_url,path)=>{started();await release;f.files.set(path,'image');};const cache=new TmdbFileCache(f.io,()=>10);const downloading=cache.cacheImage(match.posterUrl,100);await began;const clearing=cache.clearAll();finish();await Promise.all([downloading,clearing]);assert.equal(f.files.size,0);
});
test('清空等待已开始的元数据写入，清空期间的新写入在清理后保留',async()=>{
 const f=fixture();let started,release;const began=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve),write=f.io.write;
 f.io.write=async(path,value)=>{if(path===`metadata/${f.io.hash('old')}.json`){started();await gate;}await write(path,value);};
 const cache=new TmdbFileCache(f.io,()=>10),old=cache.putDetails('old',details,100);await began;const clear=cache.clearAll();const fresh=cache.putDetails('new',{...details,id:2},100);
 release();await Promise.all([old,clear,fresh]);assert.equal(await cache.getDetails('old'),undefined);assert.equal((await cache.getDetails('new')).id,2);
});
test('清空全部匹配期间的新匹配等待清理完成，不被旧清理删除',async()=>{
 const f=fixture();let started,release;const began=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve),list=f.io.list;let delay=false;
 f.io.list=async()=>{if(delay){started();await gate;}return list();};const cache=new TmdbFileCache(f.io);await cache.setOverride('old',match);delay=true;
 const clear=cache.clearAll(true);await began;const fresh=cache.setOverride('new',{...match,id:2});release();await Promise.all([clear,fresh]);assert.equal(await cache.getOverride('old'),undefined);assert.equal((await cache.getOverride('new')).id,2);
});
test('清理期间的新图片请求在清理后执行并保留',async()=>{
 const f=fixture();let started,release;const began=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve),list=f.io.list;f.io.list=async()=>{started();await gate;return list();};
 const cache=new TmdbFileCache(f.io,()=>10),clear=cache.clearAll();await began;const image=cache.cacheImage(match.posterUrl,100);release();await Promise.all([clear,image]);assert.equal(f.downloads.length,1);assert.ok(await cache.getCachedImagePath(match.posterUrl));
});
test('清理过期缓存等待进行中的更新，并保留清理期间的新数据',async()=>{
 const f=fixture();let now=0,started,release;const began=new Promise(resolve=>started=resolve),gate=new Promise(resolve=>release=resolve),write=f.io.write;
 const cache=new TmdbFileCache(f.io,()=>now);await cache.putDetails('updated',details,5);now=10;
 f.io.write=async(path,value)=>{if(path===`metadata/${f.io.hash('updated')}.json`){started();await gate;}await write(path,value);};
 const update=cache.putDetails('updated',{...details,id:2},100);await began;const clear=cache.clearExpired();const fresh=cache.putDetails('new',{...details,id:3},100);release();await Promise.all([update,clear,fresh]);
 assert.equal((await cache.getDetails('updated')).id,2);assert.equal((await cache.getDetails('new')).id,3);
});
