import {test} from 'node:test';
import assert from 'node:assert/strict';
import {adaptCategories} from '../src/core/categories.ts';

test('保留树的最深叶子、父类推断、顺序与子分类路径',()=>{
 const result=adaptCategories([{id:'1',name:'电影'},{id:'2',name:'华语',parentId:'1'},{id:'3',name:'香港',parentId:'2'},{id:'4',name:'欧美',parentId:'2'},{id:'4',name:'欧美',parentId:'2'},{id:'5',name:'纪录片'}]);
 assert.deepEqual(result.map(item=>item.type),['all','movie']);
 assert.deepEqual(result[1].sourceCategoryIds,['3','4']);
 assert.deepEqual(result[1].subcategories.map(item=>item.matchText),['香港 华语 电影','欧美 华语 电影']);
});
test('孤儿分类及循环不会无限递归或丢失分类',()=>{
 const result=adaptCategories([{id:'30',name:'电影',parentId:'missing'},{id:'31',name:'综艺',parentId:'32'},{id:'32',name:'节目',parentId:'31'}]);
 assert.deepEqual(result.find(item=>item.type==='movie').sourceCategoryIds,['30']);
 assert.deepEqual(result.find(item=>item.type==='variety').sourceCategoryIds,['31','32']);
});
test('成人分类保留原站分组，空分类也有成人入口',()=>{
 assert.deepEqual(adaptCategories([{id:'1',name:'动漫'},{id:'2',name:'中文字幕'}],true).map(item=>item.type),['all','adult']);
 assert.deepEqual(adaptCategories([],true).map(item=>item.type),['all','adult']);
});
