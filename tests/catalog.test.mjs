import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Catalog} from '../src/core/catalog.ts';
import {demoMedia} from '../src/core/demo.ts';

test('演示媒体保留源项目目录、影片时长与播放信息',()=>{
 assert.deepEqual(demoMedia.map(item=>item.title),['余晖计划','雾城档案','纸翼飞行','蓝色时刻','潮汐线']);
 assert.deepEqual(demoMedia.map(item=>item.durationMs/60000),[118,46,102,51,110]);
 assert.equal(demoMedia[0].playbackOptions[0].url,'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8');
 assert.equal(demoMedia[1].episodes.length,3);
});

test('联合分类保留源站分页参数并按媒体 ID 去重',async()=>{
 const requests=[],client={listPage:async(_source,options)=>{requests.push(options);return {items:options.category==='a'?[{id:'1'},{id:'2'}]:[{id:'2'},{id:'3'}],page:2,pageCount:options.category==='a'?3:2,limit:20,total:40,hasMore:options.category==='a'};}};
 const result=await new Catalog(client).page({id:'source'},{query:'星',categoryIds:['a','b','a'],page:2});
 assert.deepEqual(requests.map(({query,category,page})=>[query,category,page]),[['星','a',2],['星','b',2]]);
 assert.deepEqual(result.items.map(item=>item.id),['1','2','3']);
 assert.deepEqual([result.page,result.pageCount,result.limit,result.total,result.hasMore],[2,3,40,80,true]);
});
