import {test} from 'node:test'; import assert from 'node:assert/strict'; import {capsuleOffset} from '../src/ui/capsule.ts';
test('只避让二维相交控件；设备倍率不改变逻辑坐标', () => {
 const c={left:300,top:10,right:390,bottom:42};
 assert.equal(capsuleOffset({left:320,top:20,right:380,bottom:64},c),30);
 assert.equal(capsuleOffset({left:20,top:20,right:200,bottom:64},c),0);
 assert.equal(capsuleOffset({left:320,top:80,right:380,bottom:124},c),0);
 assert.equal(capsuleOffset({left:320,top:20,right:380,bottom:64},null),0);
 assert.equal(capsuleOffset({left:320,top:20,right:380,bottom:64},{...c,right:NaN}),0);
});
test('场景测量偏移先换算到宿主窗口坐标，保留系统安全区',async()=>{
 const {sceneMeasurementOffset,measuredRectInWindow}=await import('../src/ui/capsule.ts');
 const offset=sceneMeasurementOffset({x:402,y:62},{x:0,y:0},{left:0,top:62});
 assert.deepEqual(offset,{x:402,y:0});
 const control=measuredRectInWindow({x:732,y:82},{width:52,height:44},offset);
 assert.deepEqual(control,{left:330,top:82,right:382,bottom:126});
 assert.equal(capsuleOffset(control,{left:305,top:71,right:392,bottom:103}),29);
 assert.equal(capsuleOffset(measuredRectInWindow({x:422,y:130},{width:100,height:44},offset),{left:305,top:71,right:392,bottom:103}),0);
});

test('标题栏按钮优先移到胶囊左侧并保留品牌间距，空间不足才向下避让',async()=>{
 const {capsulePlacement}=await import('../src/ui/capsule.ts');
 const capsule={left:290,top:20,right:380,bottom:64};
 assert.deepEqual(capsulePlacement({left:330,top:20,right:378,bottom:68},capsule,160),{x:-96,y:0});
 assert.deepEqual(capsulePlacement({left:330,top:20,right:378,bottom:68},capsule,250),{x:0,y:52});
 assert.deepEqual(capsulePlacement({left:330,top:100,right:378,bottom:148},capsule,160),{x:0,y:0});
 assert.deepEqual(capsulePlacement({left:330,top:20,right:378,bottom:68},null,160),{x:0,y:0});
});

test('成组操作按钮保留间距并在空间不足时整组避让',async()=>{
 const {capsulePlacement}=await import('../src/ui/capsule.ts');
 const actions={left:294,top:20,right:382,bottom:64},capsule={left:290,top:20,right:390,bottom:64};
 assert.deepEqual(capsulePlacement(actions,capsule,150),{x:-100,y:0});
 assert.deepEqual(capsulePlacement(actions,capsule,195),{x:0,y:52});
});
