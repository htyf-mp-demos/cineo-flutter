import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMedia } from '../src/core/macCms.ts';
import { posterType, retainStatus } from '../src/core/poster.ts';
import {
  matchResumeHistory,
  sourceEpisodeNumber,
  playbackSpeed,
} from '../src/core/resume.ts';
import { MediaStore } from '../src/core/mediaStore.ts';
const src = { id: 's', baseUrl: 'https://TV.test/api/', name: 'TV' };
const parse = extra =>
  parseMedia(
    { vod_id: 'r', vod_name: 'show', type_name: '电视剧', ...extra },
    src,
  );
const op = { id: 's:r:0:3', quality: '线路:甲', sourceId: 's' };
const show = { ...parse({}), playbackOptions: [op] };
test('海报完结集数、手动状态及未知类型', () => {
  const known = parse({ vod_remarks: '已完結', vod_total: 40, vod_serial: 10 });
  assert.equal(known.coverStatus, '40集 · 已完结');
  assert.equal(parse({ vod_serial: 4 }).coverStatus, '更新至4集');
  assert.equal(
    parse({ vod_remarks: '24集', vod_isend: 1 }).coverStatus,
    '24集 · 完结',
  );
  assert.equal(retainStatus(show, known).coverStatus, known.coverStatus);
  assert.equal(retainStatus(parse({ vod_remarks: '' }), known).coverStatus, '');
  assert.equal(retainStatus({ ...show, id: 'other' }, known).coverStatus, '');
  for (const [category, label] of [
    ['喜劇片', '喜劇片'],
    ['微短剧', '短剧'],
    ['anime', '动漫'],
    ['综艺', '综艺'],
    ['未知', undefined],
  ])
    assert.equal(posterType({ ...show, category })?.[0], label);
});
test('收藏按来源地址和远端 ID 去重，资料优先，未知来源独立', () => {
  const values = new Map(),
    store = new MediaStore(
      { getString: k => values.get(k), set: (k, v) => values.set(k, v) },
      () => [src, { ...src, id: 'copy', baseUrl: 'https://tv.test/api' }],
    );
  const copy = { ...show, id: 'copy:r', sourceId: 'copy', title: 'Hub 媒体' };
  store.setFavorite(show, true, 1);
  store.setFavorite(copy, true, 2);
  store.setFavorite({ ...copy, id: 'other', sourceId: 'unknown' }, true, 3);
  assert.deepEqual(
    store.favorites().map(m => m.id),
    ['other', show.id],
  );
  assert.equal(store.isFavorite(copy.id), true);
  store.setFavorite(copy, false);
  assert.deepEqual(
    store.favorites().map(m => m.id),
    ['other'],
  );
});
test('Hub 线路索引、同源别名、重复组和缺号', () => {
  const original = { ...show, id: 'hub:source:r' };
  const row = {
    mediaId: original.id,
    episodeId: 'hub0:' + encodeURIComponent(op.quality) + ':3',
    lineName: op.quality,
    episodeNumber: 4,
    updatedAt: 3,
  };
  assert.equal(sourceEpisodeNumber(show, op), 4);
  assert.deepEqual(matchResumeHistory(show, [row], original), [
    { ...row, episodeId: op.id, mediaId: show.id },
  ]);
  assert.deepEqual(
    matchResumeHistory(show, [row], { ...original, sourceId: 'other' }),
    [],
  );
  assert.deepEqual(
    matchResumeHistory(show, [{ ...row, episodeNumber: 3 }], original),
    [],
  );
  assert.deepEqual(
    matchResumeHistory(
      { ...show, playbackOptions: [op, { ...op, id: 's:r:1:3' }] },
      [row],
      original,
    ),
    [],
  );
  assert.deepEqual(
    matchResumeHistory(show, [{ ...row, episodeId: 'hub0:%zz:3' }], original),
    [],
  );
  assert.equal(playbackSpeed(1.5001), 1.5);
  assert.equal(playbackSpeed(1.4), 1);
});

import { createHash } from 'node:crypto';
import { watchPlan } from '../src/core/hubWatch.ts';
import { HubOutboxStore, HubOutboxSender } from '../src/core/hubOutbox.ts';
import { HubPullEngine, HubRemoteStore } from '../src/core/hubPull.ts';
import { HubLocalMaterializer } from '../src/core/hubMaterializer.ts';
import { HubApiError } from '../src/core/hubApi.ts';
import { SourceStore } from '../src/core/sourceStore.ts';
const sha = s => createHash('sha256').update(s).digest('hex');
const value = {
  mediaId: show.id,
  episodeId: op.id,
  lineName: op.quality,
  episodeNumber: 4,
  positionMs: 900,
  durationMs: 1200,
  updatedAt: 100,
  isHidden: false,
};
function setup() {
  const values = new Map(),
    storage = {
      getString: k => values.get(k),
      set: (k, v) => values.set(k, v),
    },
    sources = new SourceStore(storage);
  sources.save({ ...src, type: 'macCmsApi', enabled: true });
  const media = new MediaStore(storage, () => sources.list());
  const data = { sources: [src], progress: [{ media: show, value }] };
  const rows = watchPlan(data, sha).items;
  return {
    media,
    data,
    storage,
    sources,
    rows,
    progress: rows.find(r => r.entity === 'progress'),
  };
}
test('Hub 进度与历史重复到达，只落一次，真实播放后合并占位集并保护本机记录', () => {
  const { media, rows, progress } = setup();
  assert.equal(rows.length, 2);
  assert.equal(progress.payload.episode_index, 3);
  media.applyHubMedia([...rows, ...rows], [src], sha);
  assert.equal(media.history().length, 1);
  assert.equal(
    matchResumeHistory(show, [media.history()[0].value])[0].episodeId,
    op.id,
  );
  media.saveProgress({ ...value, updatedAt: 110 }, show);
  assert.equal(media.history().length, 1);
  media.applyHubMedia(
    [{ ...progress, deleted: true, payload: null, updatedAt: 111 }],
    [src],
    sha,
  );
  assert.equal(media.history()[0].value.episodeId, op.id);
});
test('Hub 无负载删除只能移除对应线路上较旧的云端占位集', () => {
  const { media, rows, progress } = setup();
  media.applyHubMedia(rows, [src], sha);
  const deleted = { ...progress, payload: null, deleted: true };
  media.applyHubMedia([{ ...deleted, updatedAt: 99 }], [src], sha);
  assert.equal(media.history().length, 1);
  media.applyHubMedia([deleted, ...rows], [src], sha);
  assert.equal(media.history().length, 0);
});
test('相同线路集号冲突时停止该片推送，清理冲突保留后来写入的版本', () => {
  const { data, storage, progress } = setup();
  assert.equal(
    watchPlan({ ...data, progress: [...data.progress, ...data.progress] }, sha)
      .items.length,
    0,
  );
  const legacy = { ...progress, payload: { ...progress.payload } };
  delete legacy.payload.cineo_index_base;
  const plan = watchPlan(data, sha, [legacy]);
  assert.equal(plan.items.length, 0);
  const queue = new HubOutboxStore(storage);
  queue.enqueue(legacy);
  const ids = queue.snapshot().pending.map(p => p.revision);
  queue.enqueue({ ...progress, updatedAt: 120 });
  assert.equal(queue.removeConflicts(ids, plan.conflict), 0);
  assert.equal(queue.snapshot().pending[0].item.updatedAt, 120);
});
test('部分确认只移除已确认项，重建快照达到确认序号后才允许清理匹配记录', async () => {
  const { media, storage, sources, rows, progress } = setup();
  media.saveProgress(value, show);
  const queue = new HubOutboxStore(storage);
  rows.forEach(row => queue.enqueue(row));
  const sender = new HubOutboxSender(
    queue,
    {
      push: async () => ({
        accepted: [{ entity: 'progress', key: progress.key, seq: 4 }],
        ignored: [],
      }),
    },
    async () => true,
  );
  assert.equal((await sender.push()).failed, 1);
  assert.equal(queue.snapshot().pending[0].item.entity, 'history');
  const version = queue.snapshot().pending[0].revision;
  queue.removeConflicts([version], () => true);
  let seq = 3;
  const engine = new HubPullEngine(
    new HubRemoteStore(storage),
    queue,
    {
      pull: async () => {
        throw new HubApiError(40900, 'rebuild');
      },
      rebuild: async () => ({
        items: [],
        generation: 1,
        next_seq: seq,
        snapshot_seq: seq,
      }),
      settings: async () => ({}),
    },
    async () => true,
    new HubLocalMaterializer(sources, media, sha),
    async () => {},
  );
  await engine.pull();
  assert.equal(media.history().length, 1);
  seq = 4;
  await engine.pull();
  assert.equal(media.history().length, 0);
});
test('短剧按季删除后不会因同步旧分集而重现，较新分集可重新入库', () => {
  const { media } = setup(),
    dramaBase = 'https://drama.test';
  const drama = { ...show, sourceId: 'huangguo', id: 'huangguo:r' };
  const [row] = watchPlan(
    {
      sources: [],
      dramaBase,
      progress: [
        {
          media: drama,
          value: { ...value, mediaId: drama.id, episodeId: 'real' },
        },
      ],
    },
    sha,
  ).items;
  media.applyHubMedia([row], [], sha, dramaBase);
  assert.equal(media.history()[0].value.episodeId, 'real');
  media.removeSeason(drama.id, 101);
  media.applyHubMedia([row], [], sha, dramaBase);
  assert.equal(media.history().length, 0);
  media.applyHubMedia([{ ...row, updatedAt: 102 }], [], sha, dramaBase);
  assert.equal(media.history().length, 1);
});
