import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HomeRailCache} from '../src/core/homeRailCache.ts';
import {demoMedia} from '../src/core/demo.ts';

test('首页快照按来源及分组版本隔离，损坏数据安全忽略',()=>{
 const data=new Map(),store={getString:key=>data.get(key),set:(key,value)=>data.set(key,value)},cache=new HomeRailCache(store);
 const rails=[{title:'电影',type:'movie',categoryIds:['1'],items:[{...demoMedia[0],id:'m',sourceId:'s'},{...demoMedia[0],id:'other',sourceId:'other'},{id:'broken',title:'损坏',sourceId:'s'}]}];
 cache.save('s','v1',rails);
 assert.deepEqual(cache.read('s','v1')[0].items.map(item=>item.id),['m']);
 assert.deepEqual(cache.read('other','v1'),[]);
 assert.deepEqual(cache.read('s','v2'),[]);
 data.set('home.rails.v1','{broken');assert.deepEqual(cache.read('s','v1'),[]);
});
