import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TmdbClient,TmdbError} from '../src/core/tmdb.ts';

test('按类型搜索并通过授权头传令牌，精确名称及年份优先',async()=>{
 const requests=[],fetcher=async(url,options)=>{requests.push({url,options});return new Response(JSON.stringify({results:[{id:1,title:'另一部',release_date:'2020-01-01',vote_average:9},{id:2,title:'星际',release_date:'2024-01-01',poster_path:'/p.jpg',vote_average:7}]}),{status:200});};
 const client=new TmdbClient('test-token',fetcher);const found=await client.findBestMatch(' 星际 ',{type:'movie',year:2024});
 assert.equal(found.id,2);assert.equal(found.posterUrl,'https://image.tmdb.org/t/p/w500/p.jpg');
 const request=requests[0],url=new URL(request.url);assert.equal(url.pathname,'/3/search/movie');assert.equal(url.searchParams.get('query'),'星际');assert.equal(url.searchParams.get('year'),'2024');assert.equal(request.options.headers.Authorization,'Bearer test-token');assert.equal(request.url.includes('test-token'),false);
});
test('剧集详情、分季和演职员按源数据格式转换',async()=>{
 const fetcher=async(url)=>{const path=new URL(url).pathname;const data=path.endsWith('/credits')?{cast:[{id:4,name:'演员',character:'角色',profile_path:'/a.png'}]}:path.endsWith('/season/1')?{id:10,season_number:1,episodes:[{id:20,episode_number:2,name:'第二集',still_path:'/e.jpg'}]}:{id:3,name:'剧',first_air_date:'2023-01-01',episode_run_time:[45],genres:[{name:'剧情'}],seasons:[{id:10,season_number:1}]};return new Response(JSON.stringify(data));};
 const client=new TmdbClient('t',fetcher),base=await client.getDetails({id:3,mediaType:'tv',title:'旧名',originalTitle:'',overview:'',posterUrl:'',backdropUrl:'',rating:0});assert.equal(base.runtime,45);assert.deepEqual(base.genres,['剧情']);const enriched=await client.getEnrichedDetails(base);assert.equal(enriched.level,'enriched');assert.equal(enriched.seasons[0].episodes[0].episodeNumber,2);assert.equal(enriched.cast[0].profileUrl,'https://image.tmdb.org/t/p/w185/a.png');
});
test('状态错误和网络异常安全返回，错误消息不泄漏令牌',async()=>{
 assert.throws(()=>new TmdbClient(''),error=>error instanceof TmdbError&&error.kind==='invalidConfiguration');
 const denied=new TmdbClient('secret',async()=>new Response('',{status:401}));await assert.rejects(()=>denied.search('a'),error=>error.kind==='unauthorized'&&!error.message.includes('secret'));
 const failure=new TmdbClient('secret',async()=>{throw new Error('secret internal detail');});await assert.rejects(()=>failure.search('a'),error=>error.kind==='network'&&!error.message.includes('secret'));
});
test('响应正文超时会中止请求并返回网络错误',async()=>{
 const fetcher=async(_url,options)=>({ok:true,status:200,text:()=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))))});
 const client=new TmdbClient('token',fetcher,5);await assert.rejects(()=>client.search('a'),error=>error.kind==='network'&&error.message==='TMDB 请求超时');
});
test('宿主未响应中止时，响应头或正文仍会按时超时',async()=>{
 for(const waitingFor of ['headers','body']){
  let signal;const fetcher=async(_url,options)=>{signal=options.signal;if(waitingFor==='headers')return new Promise(()=>{});return {ok:true,status:200,text:()=>new Promise(()=>{})};};
  const client=new TmdbClient('secret',fetcher,5);await assert.rejects(()=>client.search('影片'),error=>error.kind==='network'&&error.message==='TMDB 请求超时');assert.equal(signal.aborted,true);
 }
});
