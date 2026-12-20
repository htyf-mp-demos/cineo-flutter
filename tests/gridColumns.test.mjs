import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gridColumns} from '../src/ui/gridColumns.ts';

test('Flutter 标准最大宽度网格在列数边界不多加间距',()=>{
 // 收藏页：可用宽度在 356–368 点时仍为两列。
 for(const width of [356,360,368])assert.equal(gridColumns(width,172,12,false),2);
 assert.equal(gridColumns(368.1,172,12,false),3);
 // 普通分类页：414 点屏幕扣除 40 点边距，仍为两列。
 assert.equal(gridColumns(374,176,12,false),2);
 assert.equal(gridColumns(376.1,176,12,false),3);
});

test('自定义图片比例网格保留原版自定义布局计算',()=>{
 assert.equal(gridColumns(374,176,12,true),3);
 assert.equal(gridColumns(364,176,12,true),2);
 assert.equal(gridColumns(0,176,12,true),1);
 assert.equal(gridColumns(100000,176,12,true),100);
});
