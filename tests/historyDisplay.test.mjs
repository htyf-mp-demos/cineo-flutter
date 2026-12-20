import {test} from 'node:test';
import assert from 'node:assert/strict';
import {progressFraction, episodeSummary, formatWatchDuration, watchTimeSummary} from '../src/core/historyDisplay.ts';
test('history text and progress match the original movie, episode and duration states', () => {
  const base={mediaId:'m', positionMs:65000, durationMs:130000, updatedAt:1, isHidden:false};
  assert.equal(episodeSummary(base), '电影');
  assert.equal(episodeSummary({...base,episodeId:'1',episodeNumber:2,episodeCount:12}), '共 12 集 · 当前第 2 集');
  assert.equal(episodeSummary({...base,episodeId:'1',episodeLabel:'特别篇'}), '特别篇');
  assert.equal(watchTimeSummary(base), '已播 01:05 / 02:10 · 50%');
  assert.equal(formatWatchDuration(3600000), '01:00:00');
  assert.equal(progressFraction({...base,durationMs:0}), 0);
  assert.equal(progressFraction({...base,positionMs:999999}), 1);
});

test('legacy history fills episode metadata from the matching line and falls back offline', async () => {
  const {resolveHistoryMetadata} = await import('../src/core/historyDisplay.ts');
  const value={mediaId:'m',episodeId:'source:1',positionMs:1,durationMs:10,updatedAt:1,isHidden:false};
  const details={playbackOptions:[{id:'other:0',quality:'other',label:'第1集'}, {id:'source:0',quality:'main',label:'第1集'}, {id:'source:1',quality:'main',label:'线路 · 第02集'}]};
  assert.deepEqual(resolveHistoryMetadata(value,details), {...value,episodeNumber:2,episodeCount:2,episodeLabel:'第2集'});
  assert.deepEqual(resolveHistoryMetadata(value,null), {...value,episodeNumber:2,episodeCount:undefined,episodeLabel:undefined});
  const complete={...value,episodeNumber:2,episodeCount:2};assert.equal(resolveHistoryMetadata(complete,details), complete);
});
