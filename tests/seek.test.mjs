import {test} from 'node:test';
import assert from 'node:assert/strict';
import {seekPositionBy} from '../src/core/seek.ts';

test('相对跳转限制在有效范围，未知时长仍可前进',()=>{
 assert.equal(seekPositionBy(4,-10,100),0);
 assert.equal(seekPositionBy(95,10,100),100);
 assert.equal(seekPositionBy(10,10,0),20);
 assert.equal(seekPositionBy(20,-10,100),10);
});
