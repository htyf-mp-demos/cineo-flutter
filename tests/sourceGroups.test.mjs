import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SourceGroupStore,allowedCategoryIds} from '../src/core/sourceGroups.ts';

test('刷新来源叶分类保留开关、删除过期项并隔离其他来源',()=>{
 const data=new Map(),kv={getString:key=>data.get(key),set:(key,value)=>data.set(key,value)};let store=new SourceGroupStore(kv);
 store.refresh('a',[{id:'root',name:'电影'},{id:'one',name:'动作',parentId:'root'},{id:'two',name:'喜剧',parentId:'root'}],1);
 store.refresh('b',[{id:'one',name:'独立分类'}],1);
 store.setEnabled('a',new Set(['one']),false,2);
 store.refresh('a',[{id:'root',name:'电影'},{id:'one',name:'动作片',parentId:'root'},{id:'three',name:'新分类',parentId:'root'}],3);
 store=new SourceGroupStore(kv);
 const a=store.list('a');assert.deepEqual(a.map(x=>x.categoryId).sort(),['one','three']);assert.equal(a.find(x=>x.categoryId==='one').enabled,false);assert.equal(a.find(x=>x.categoryId==='one').createdAt,1);assert.equal(store.list('b')[0].enabled,true);
 assert.deepEqual(store.refresh('a',[],4),a);
 store.removeSource('a');assert.equal(store.list('a').length,0);assert.equal(store.list('b').length,1);
});
test('原生分组保留无法映射统一分类的叶节点和循环分类',()=>{
 const data=new Map(),store=new SourceGroupStore({getString:key=>data.get(key),set:(key,value)=>data.set(key,value)});
 const groups=store.refresh('a',[{id:'1',name:'其他'},{id:'2',name:'未知',parentId:'3'},{id:'3',name:'未知二',parentId:'2'}]);
 assert.deepEqual(groups.map(x=>x.categoryId).sort(),['1','2','3']);
});
test('没有配置时不限制，配置后只请求启用的源站分类',()=>{
 assert.equal(allowedCategoryIds([],[]),null);
 const config=[{categoryId:'1',enabled:true},{categoryId:'2',enabled:false}];
 assert.deepEqual(allowedCategoryIds(config,[]),['1']);
 assert.deepEqual(allowedCategoryIds(config,['2']),[]);
 assert.deepEqual(allowedCategoryIds(config,['1','2']),['1']);
});
test('分类按源应用的固定顺序返回，全部分类请求保留该顺序',()=>{
 const data=new Map(),store=new SourceGroupStore({getString:key=>data.get(key),set:(key,value)=>data.set(key,value)});
 const names=['动作','爱情','z剧情','A电影','_其他','a电影','360影视'];store.refresh('a',names.map((name,index)=>({id:String(index),name})));
 const groups=store.list('a');assert.deepEqual(groups.map(item=>item.categoryName),['360影视','A电影','_其他','a电影','z剧情','动作','爱情']);
 store.setEnabled('a',new Set(['3']),false);assert.deepEqual(allowedCategoryIds(store.list('a'),[]),['6','4','5','2','0','1']);
});
