import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HubTriggerCoordinator} from '../src/core/hubTriggerCoordinator.ts';
function fixture(){
 let now=0,id=0;const timers=new Map(),events=[];
 const scheduler={now:()=>now,once:(delay,callback)=>{const key=++id;timers.set(key,{at:now+delay,callback});return key;},periodic:(delay,callback)=>{const key=++id;timers.set(key,{at:now+delay,callback,period:delay});return key;},cancel:key=>timers.delete(key)};
 const advance=milliseconds=>{const target=now+milliseconds;while(true){let candidate;for(const [key,timer] of timers){if(timer.at<=target&&(!candidate||timer.at<candidate[1].at))candidate=[key,timer];}if(!candidate)break;const [key,timer]=candidate;now=timer.at;if(timer.period)timer.at+=timer.period;else timers.delete(key);timer.callback();}now=target;};
 const actions={pushFavorite:async(media,value)=>{events.push(['favorite',media.id,value]);},pushProgress:async(media,progress)=>{events.push(['progress',media.id,progress.positionMs]);},pushOutbox:async()=>{events.push(['outbox']);},intervalSeconds:()=>5};
 return {scheduler,events,advance,coordinator:new HubTriggerCoordinator(actions,scheduler)};
}
const media={id:'a'}, other={id:'b'};
const progress=(positionMs,episodeId='one')=>({mediaId:'a',episodeId,positionMs,durationMs:10000,updatedAt:1,isHidden:false});
test('favorites debounce per item and dispose flushes pending values',()=>{
 const {coordinator,events,advance}=fixture();coordinator.favoriteChanged(media,true);advance(1000);coordinator.favoriteChanged(media,false);coordinator.favoriteChanged(other,true);
 advance(1999);assert.deepEqual(events,[]);advance(1);assert.deepEqual(events,[['favorite','a',false],['favorite','b',true]]);
 coordinator.favoriteChanged(media,true);coordinator.dispose();coordinator.dispose();assert.deepEqual(events.at(-1),['favorite','a',true]);advance(5000);assert.equal(events.length,3);
});
test('progress sends only changed positions at interval, flushes immediately, and never pulls on resume',async()=>{
 const {coordinator,events,advance}=fixture();coordinator.trackProgress(media,progress(100));advance(4999);assert.deepEqual(events,[]);advance(1);assert.deepEqual(events,[['progress','a',100]]);
 advance(5000);assert.equal(events.length,1);coordinator.trackProgress(media,progress(200));advance(5000);assert.deepEqual(events.at(-1),['progress','a',200]);
 await coordinator.flushProgress(media,progress(200));assert.equal(events.length,2);await coordinator.flushProgress(media,progress(300));assert.deepEqual(events.at(-1),['progress','a',300]);
 coordinator.onLifecycleResumed();assert.equal(events.length,3);coordinator.trackProgress(media,progress(400));coordinator.onLifecycleBackgrounded();assert.deepEqual(events.at(-1),['progress','a',400]);
 coordinator.dispose();advance(10000);assert.equal(events.length,4);
});
test('interval changes normalize unsupported values and episode positions remain distinct',async()=>{
 const {coordinator,events,advance}=fixture();coordinator.updateInterval(6);coordinator.trackProgress(media,progress(100));advance(5000);assert.deepEqual(events,[]);advance(5000);assert.deepEqual(events,[['progress','a',100]]);
 await coordinator.flushProgress(media,progress(100,'two'));assert.equal(events.length,2);coordinator.dispose();
});
