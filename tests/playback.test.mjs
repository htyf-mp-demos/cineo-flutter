import {test} from 'node:test';import assert from 'node:assert/strict';
import {nextPlaybackAttempt} from '../src/core/playbackAttempt.ts';
test('代理三次失败后回退原地址，原地址失败后结束',()=>{const urls=['filter','original'];assert.deepEqual(nextPlaybackAttempt(urls,0,1),{index:0,attempt:2});assert.deepEqual(nextPlaybackAttempt(urls,0,2),{index:0,attempt:3});assert.deepEqual(nextPlaybackAttempt(urls,0,3),{index:1,attempt:1});assert.equal(nextPlaybackAttempt(urls,1,1),null);assert.equal(nextPlaybackAttempt(['original'],0,1),null);});
test('续播位置被新来源时长限制；缺失或重复线路仍保留可播放剧集',async()=>{
 const {clampResumePosition,playbackLineEpisodes}=await import('../src/core/playback.ts');
 assert.equal(clampResumePosition(30000,12),12);assert.equal(clampResumePosition(5000,12),5);assert.equal(clampResumePosition(5000,0),0);assert.equal(clampResumePosition(-1000,12),0);
 const first={id:'1',quality:'A'},duplicate={id:'1',quality:'A'},second={id:'2',quality:'B'},missing={id:'3',quality:'C'};
 assert.deepEqual(playbackLineEpisodes([first,duplicate,second],first),[first]);
 assert.deepEqual(playbackLineEpisodes([first,duplicate,second],missing),[first,second]);
 assert.deepEqual(playbackLineEpisodes([],missing),[missing]);
});
