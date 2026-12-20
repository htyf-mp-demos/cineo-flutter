import {test} from 'node:test';
import assert from 'node:assert/strict';
import {loadHomeRails} from '../src/core/homeRails.ts';

test('首页分栏按源站叶分类请求，跳过关闭项并隔离失败',async()=>{
 const source={id:'s',name:'站点',baseUrl:'https://example.test'},categories=[{id:'tv',name:'电视剧'},{id:'cn',parentId:'tv',name:'国产剧'},{id:'kr',parentId:'tv',name:'韩国剧'},{id:'m',name:'电影'},{id:'bad',parentId:'tv',name:'短剧'}],requests=[];
 const rails=await loadHomeRails(source,categories,['cn','kr','bad'],async(_source,id)=>{requests.push(id);if(id==='bad')throw Error('offline');return {items:[{id:'same'},{id}],page:1,pageCount:1,limit:2,total:2,hasMore:false};});
 // 源项目的“国剧”匹配也命中“韩国剧”，保留这一行为；栏内去重。
 assert.deepEqual(requests.sort(),['bad','cn','kr','kr']);
 assert.deepEqual(rails.find(item=>item.title==='国产剧').items.map(item=>item.id),['same','cn','kr']);
 assert.deepEqual(rails.find(item=>item.title==='电影').categoryIds,[]);
 assert.deepEqual(rails.find(item=>item.title==='短剧').items,[]);
});
test('受保护来源按源站分类展示，只预加载首个启用分类',async()=>{
 const source={id:'private',name:'受保护测试源',baseUrl:'https://example.test',isAdult:true},categories=[{id:'parent',name:'父级'},{id:'one',parentId:'parent',name:'第一组'},{id:'two',parentId:'parent',name:'第二组'},{id:'three',name:'第三组'}],requests=[];
 const rails=await loadHomeRails(source,categories,['two','three'],async(_source,id)=>{requests.push(id);return {items:[{id:`${id}-1`}],page:1,pageCount:1,limit:1,total:1,hasMore:false};});
 assert.deepEqual(requests,['two']);assert.deepEqual(rails.map(rail=>[rail.title,rail.categoryIds,rail.items.map(item=>item.id)]),[['第二组',['two'],['two-1']],['第三组',['three'],[]]]);
});
test('受保护来源无可用分类时保留空的兜底分栏',async()=>{
 const source={id:'private',name:'受保护测试源',baseUrl:'https://example.test',isAdult:true};let calls=0;
 const rails=await loadHomeRails(source,[{id:'one',name:'分类'}],[],async()=>{calls++;throw Error('不应请求');});
 assert.equal(calls,0);assert.deepEqual(rails,[{title:'成人资源',type:'adult',categoryIds:[],items:[]}]);
});

test('大量首页分类限制请求峰值，结果按原分类顺序合并并隔离失败',async()=>{
 const source={id:'s',name:'站点',baseUrl:'https://example.test'},categories=[{id:'movie',name:'电影'},...Array.from({length:30},(_,i)=>({id:String(i),parentId:'movie',name:`电影分类${i}`})),{id:'tv',name:'电视剧'},...Array.from({length:20},(_,i)=>({id:`tv${i}`,parentId:'tv',name:`国产剧${i}`}))];
 let active=0,peak=0;const visited=[];
 const rails=await loadHomeRails(source,categories,null,async(_source,id)=>{
  active++;peak=Math.max(peak,active);visited.push(id);await new Promise(resolve=>setTimeout(resolve,2));active--;
  if(id==='8')throw Error('offline');return {items:[{id}],page:1,pageCount:1,limit:1,total:1,hasMore:false};
 });
 assert.equal(peak<=12,true,`并发请求峰值 ${peak} 超过 12`);assert.equal(visited.length,50);
 assert.deepEqual(rails[0].items.map(item=>item.id),Array.from({length:30},(_,i)=>String(i)).filter(id=>id!=='8'));
});

test('页面离开后不再开始队列中的首页分类请求',async()=>{
 const source={id:'s',name:'站点',baseUrl:'https://example.test'},categories=[{id:'movie',name:'电影'},...Array.from({length:30},(_,i)=>({id:String(i),parentId:'movie',name:`分类${i}`}))];
 let current=true,calls=0;const pending=[];
 const work=loadHomeRails(source,categories,null,async()=>{calls++;return new Promise(resolve=>pending.push(resolve));},()=>current);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(calls,12);current=false;
 for(const resolve of pending)resolve({items:[],page:1,pageCount:1,limit:0,total:0,hasMore:false});
 await work;assert.equal(calls,12);
});
