import {test} from 'node:test';import assert from 'node:assert/strict';
import {adjustPlayerLevel,horizontalSeekDelta} from '../src/core/playerGestures.ts';
test('竖向手势限制亮度和音量范围，横向手势按秒跳转',()=>{
 assert.equal(adjustPlayerLevel(.5,-20,0),.7);assert.equal(adjustPlayerLevel(.2,50,.1),.1);assert.equal(adjustPlayerLevel(.9,-50,0),1);
 assert.equal(horizontalSeekDelta(15),2);assert.equal(horizontalSeekDelta(-15),-2);assert.equal(horizontalSeekDelta(4),0);
});
