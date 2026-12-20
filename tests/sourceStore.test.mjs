import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SourceStore} from '../src/core/sourceStore.ts';
const source = (id, type='macCmsApi', enabled=true) => ({id,name:id,baseUrl:'https://a.test',type,enabled});
test('默认来源切换、禁用和跨实例持久化', () => {
 const data=new Map(); const storage={getString:k=>data.get(k),set:(k,v)=>data.set(k,v)};
 let store=new SourceStore(storage); store.save(source('a')); store.save(source('b')); store.setDefault('a'); store.setDefault('b');
 store=new SourceStore(storage); assert.equal(store.defaultSource().id,'b'); assert.equal(store.list().filter(s=>s.isDefault).length,1);
 store.save({...source('b'),enabled:false,isDefault:true}); assert.equal(store.defaultSource(),undefined);
 assert.throws(()=>store.setDefault('b'),/已启用/); store.save(source('direct','direct')); assert.throws(()=>store.setDefault('direct'),/API/); assert.throws(()=>store.setDefault('missing'),/未找到/);
 store.remove('b'); assert.deepEqual(store.list().map(s=>s.id),['a','direct']);
});
test('损坏的数据应显式报错，避免覆盖用户来源', () => {
 const store=new SourceStore({getString:()=>'{',set:()=>assert.fail('must not overwrite')}); assert.throws(()=>store.list(),/损坏/); assert.throws(()=>store.save(source('a')),/损坏/);
});
test('来源按 SQLite NOCASE 排序，不受系统语言影响且仅折叠 ASCII',()=>{
 const data=new Map(),storage={getString:key=>data.get(key),set:(key,value)=>data.set(key,value)},store=new SourceStore(storage);
 const names=['360资源','百度资源','如意资源','A站','a站','_备用','苹果资源','ä站','Ä站'];
 names.forEach((name,index)=>store.save({...source(String(index)),name}));
 assert.deepEqual(store.list().map(item=>item.name),['360资源','_备用','A站','a站','Ä站','ä站','如意资源','百度资源','苹果资源']);
});
test('缺少应用锁时成人源不能通过默认来源进入首页',()=>{
 const data=new Map(),storage={getString:k=>data.get(k),set:(k,v)=>data.set(k,v)},store=new SourceStore(storage);
 store.save({...source('adult'),isAdult:true,isDefault:true});
 assert.equal(store.defaultSource(),undefined);
 assert.throws(()=>store.setDefault('adult'),/可见/);
 assert.equal(store.list()[0].isAdult,true);
});
test('首次创建来源仓库时初始化 360，删除全部来源后重启保持为空',()=>{
 const data=new Map(),storage={getString:key=>data.get(key),set:(key,value)=>data.set(key,value)};let store=new SourceStore(storage);
 assert.equal(store.ensureBuiltInSource(),true);assert.deepEqual(store.defaultSource(),{id:'zy360',externalId:'zy360',name:'360资源',type:'macCmsApi',baseUrl:'https://360zy.com/api.php/provide/vod',enabled:true,isDefault:true,isAdult:false});
 store.remove('zy360');assert.deepEqual(store.list(),[]);store=new SourceStore(storage);assert.equal(store.ensureBuiltInSource(),false);assert.deepEqual(store.list(),[]);
 store.save({...source('mine'),enabled:false});const before=data.get('sources.v1');assert.equal(new SourceStore(storage).ensureBuiltInSource(),false);assert.equal(data.get('sources.v1'),before);assert.deepEqual(store.list().map(item=>item.id),['mine']);
});
test('首次初始化写入失败后可在下次启动重试',()=>{const data=new Map();let fail=true;const storage={getString:key=>data.get(key),set:(key,value)=>{if(fail)throw Error('写入失败');data.set(key,value);}};assert.throws(()=>new SourceStore(storage).ensureBuiltInSource(),/写入失败/);assert.equal(data.has('sources.v1'),false);fail=false;const store=new SourceStore(storage);assert.equal(store.ensureBuiltInSource(),true);assert.equal(store.defaultSource().id,'zy360');});
test('已有如意源和用户默认选择不会被启动时替换',()=>{
 const data=new Map(),storage={getString:key=>data.get(key),set:(key,value)=>data.set(key,value)},store=new SourceStore(storage);store.save({id:'built-in-ruyi',name:'如意视频源',baseUrl:'https://cj.rycjapi.com/api.php/provide/vod',type:'macCmsApi',enabled:true,isDefault:true});const before=data.get('sources.v1');
 assert.equal(new SourceStore(storage).ensureBuiltInSource(),false);assert.equal(data.get('sources.v1'),before);assert.equal(store.defaultSource().id,'built-in-ruyi');
});
test('默认源初始化遇到损坏仓库时拒绝覆盖',()=>{const values=new Map([['sources.v1','{']]),store=new SourceStore({getString:key=>values.get(key),set:(key,value)=>values.set(key,value)});assert.throws(()=>store.ensureBuiltInSource(),/损坏/);assert.equal(values.get('sources.v1'),'{');});
