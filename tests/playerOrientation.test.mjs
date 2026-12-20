import test from 'node:test';
import assert from 'node:assert/strict';
import {PlayerOrientation} from '../src/platform/playerOrientation.ts';

function fixture(platform='ios'){
 const calls=[];let listener;
 const module={lockToAllOrientationsButUpsideDown:()=>calls.push('auto-ios'),unlockAllOrientations:()=>calls.push('auto-android'),lockToLandscapeLeft:()=>calls.push('landscape'),lockToPortrait:()=>calls.push('portrait'),addLockListener:value=>{calls.push('add');listener=value;},removeLockListener:value=>{assert.equal(value,listener);calls.push('remove');listener=undefined;}};
 return {calls,module,emit:value=>listener?.(value),controller:new PlayerOrientation(()=>module,platform)};
}
test('全屏启动允许设备自动旋转，退出时恢复竖屏',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.exit();controller.exit();
 assert.deepEqual(calls,['add','auto-ios','remove','portrait']);
});
test('手动横竖屏后暂停和恢复保留手动方向，退出恢复竖屏',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.toggle(false);emit('LANDSCAPE-LEFT');controller.suspend();controller.resume();emit('LANDSCAPE-LEFT');controller.toggle(true);emit('PORTRAIT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','landscape','remove','portrait','add','landscape','portrait','remove','portrait']);
});
test('退出小窗重新开始全屏时恢复自动旋转',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.toggle(false);emit('LANDSCAPE-LEFT');controller.exit();controller.start();emit('PORTRAIT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','landscape','remove','portrait','add','auto-ios','remove','portrait']);
});
test('其他调用方更改方向时停止覆盖其状态',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');emit('LANDSCAPE-RIGHT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','remove']);
});
test('Android 自动旋转使用原生解锁接口',()=>{
 const {calls,controller,emit}=fixture('android');controller.start();emit('UNKNOWN');controller.exit();
 assert.deepEqual(calls,['add','auto-android','remove','portrait']);
});
test('自动方向请求失败时清理监听并允许重试',()=>{
 const {calls,module,controller}=fixture();module.lockToAllOrientationsButUpsideDown=()=>{calls.push('failed');throw Error('unavailable');};assert.throws(()=>controller.start());
 module.lockToAllOrientationsButUpsideDown=()=>calls.push('auto-ios');controller.start();controller.exit();
 assert.deepEqual(calls,['add','failed','remove','add','auto-ios','remove','portrait']);
});

test('后台恢复时迟到的竖屏通知不能让手动横屏丢失退出恢复',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.toggle(false);emit('LANDSCAPE-LEFT');
 controller.suspend();controller.resume();emit('PORTRAIT');emit('LANDSCAPE-LEFT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','landscape','remove','portrait','add','landscape','remove','portrait']);
});

test('自动旋转恢复时旧竖屏通知与新通知均不会取消退出恢复',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.suspend();controller.resume();emit('PORTRAIT');emit('PORTRAIT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','remove','portrait','add','auto-ios','remove','portrait']);
});

test('旧竖屏通知未送达时，自动确认和后续横屏仍能正常退出',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.suspend();controller.resume();emit('PORTRAIT');controller.toggle(false);emit('LANDSCAPE-LEFT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','remove','portrait','add','auto-ios','landscape','remove','portrait']);
});

test('恢复期间其他调用方改为不同方向时仍不覆盖其状态',()=>{
 const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.toggle(false);emit('LANDSCAPE-LEFT');controller.suspend();controller.resume();emit('LANDSCAPE-RIGHT');controller.exit();
 assert.deepEqual(calls,['add','auto-ios','landscape','remove','portrait','add','landscape','remove']);
});

test('Android 自动旋转恢复时忽略迟到竖屏并识别解锁通知',()=>{
 const {calls,controller,emit}=fixture('android');controller.start();emit('UNKNOWN');controller.suspend();controller.resume();emit('PORTRAIT');emit('UNKNOWN');controller.exit();
 assert.deepEqual(calls,['add','auto-android','remove','portrait','add','auto-android','remove','portrait']);
});

test('短暂重复通知窗口结束后，其他竖屏锁定不会被误认作旧通知',()=>{
 const original=Date.now;let now=10000;Date.now=()=>now;
 try{const {calls,controller,emit}=fixture();controller.start();emit('PORTRAIT');controller.suspend();controller.resume();emit('PORTRAIT');now+=1001;emit('PORTRAIT');controller.exit();
  assert.deepEqual(calls,['add','auto-ios','remove','portrait','add','auto-ios','remove']);
 }finally{Date.now=original;}
});
