import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DramaSettings,
  DramaClient,
  dramaConfig,
  chooseQuality,
  dramaMedia,
  dramaResume,
} from '../src/core/drama.ts';

const config = dramaConfig(' https://video.test/sub/api/v1/ ', ' test-key ');
test('短剧配置只接受有效服务，云端覆盖本地，换地址不能复用旧密钥', async () => {
  assert.deepEqual(config, {
    baseUrl: 'https://video.test/sub',
    apiKey: 'test-key',
  });
  for (const address of [
    'https://key@video.test',
    'file:///a',
    'https://a/?secret=x',
    'https://a#b',
  ])
    assert.throws(() => dramaConfig(address, 'x'));
  const values = new Map(),
    settings = new DramaSettings({
      get: async k => values.get(k),
      set: async (k, v) => values.set(k, v),
      remove: async k => values.delete(k),
    });
  await settings.saveLocal(config.baseUrl, config.apiKey);
  await assert.rejects(
    settings.saveLocal(config.baseUrl + '/api/v1', ''),
    /请填写/,
  );
  await assert.rejects(settings.saveLocal('https://new.test', ''), /请填写/);
  await settings.applyCloud({
    base_url: 'https://cloud.test',
    api_key: 'cloud-key',
  });
  assert.equal(settings.snapshot().baseUrl, 'https://cloud.test');
  await assert.rejects(settings.applyCloud({}));
  assert.equal(settings.snapshot().baseUrl, 'https://cloud.test');
  await settings.applyCloud(null);
  assert.equal(settings.snapshot().baseUrl, config.baseUrl);
  await settings.clearLocal();
  assert.equal(settings.snapshot(), undefined);
  assert.equal(values.size, 0);
});
test('分类、搜索和分季参数编码，隐藏锁定剧集，保留服务端集号', async () => {
  const replies = [
    [{ key: 'genre', options: [{ id: '1', name: '剧情' }, {}] }],
    { cursor: 'n', items: [{ id: 's', title: '剧', episodeCount: 4 }, {}] },
    { items: [] },
    [{ seriesId: '2', label: '第二季', upcoming: true }],
    [
      { videoId: '1', locked: true },
      { videoId: '2', index: 3, title: '重逢' },
    ],
  ];
  const requests = [];
  const client = new DramaClient(config, async (url, init) => {
    requests.push(url.split('/api/v1/')[1]);
    assert.equal(init.headers['X-API-Key'], config.apiKey);
    assert.equal(init.redirect, 'error');
    return { status: 200, json: async () => replies.shift() };
  });
  assert.deepEqual(await client.genres(), [{ id: '1', name: '剧情' }]);
  assert.equal((await client.page('', '1')).videos.length, 1);
  await client.page(' a+b ', '1', 'n&');
  assert.equal((await client.seasons('s/a'))[0].upcoming, true);
  assert.deepEqual(await client.episodes('s'), [
    { id: '2', index: 3, title: '重逢' },
  ]);
  assert.deepEqual(requests, [
    'category/selectors',
    'category?genre=1',
    'series/search?q=a%2Bb&cursor=n%26',
    'series/s%2Fa/seasons',
    'series/s/episodes',
  ]);
});
test('播放地址优先 H264，按季缓存并过期，清晰度降级且不写入快照', async t => {
  let calls = 0,
    now = 1;
  t.mock.method(Date, 'now', () => now);
  const client = new DramaClient(config, async () => {
    calls++;
    return {
      status: 200,
      json: async () => ({
        qualities: [
          { name: '4K', codec: 'h265', url: '/4k' },
          { name: '540p', codec: 'h264', url: '/sd' },
          { name: '1080p', codec: 'h264', url: '/hd.m3u8?temp=1' },
        ],
      }),
    };
  });
  const options = await client.qualities('s', 'e');
  assert.deepEqual(
    options.map(o => o.name),
    ['1080p', '540p'],
  );
  assert.equal(chooseQuality(options, '720p').name, '540p');
  assert.equal(chooseQuality(options, '360p').name, '540p');
  const media = dramaMedia({ title: '剧', cover: '' }, 's', [
    { id: 'e', index: 2 },
  ]);
  assert.equal(
    (await client.resolve('s', media.playbackOptions[0])).isHls,
    true,
  );
  assert.doesNotMatch(JSON.stringify(media), /test-key|temp=1/);
  assert.equal(calls, 1);
  await client.qualities('s2', 'e');
  now += 300000;
  await client.qualities('s', 'e');
  assert.equal(calls, 3);
});
test('短剧只读当前季，完播后跳过缺集并恢复下一集的位置', () => {
  const media = dramaMedia({ title: '剧', cover: '' }, 's', [
    { id: 'a', index: 1 },
    { id: 'c', index: 3 },
  ]);
  const state = dramaResume(media, [
    {
      mediaId: media.id,
      episodeNumber: 1,
      positionMs: 95,
      durationMs: 100,
      updatedAt: 3,
    },
    {
      mediaId: media.id,
      episodeId: 'c',
      positionMs: 5,
      durationMs: 100,
      updatedAt: 2,
    },
    { mediaId: 'huangguo:other', episodeNumber: 3, updatedAt: 4 },
  ]);
  assert.equal(state.index, 1);
  assert.equal(state.watched, 0);
  assert.equal(state.position('c'), 5);
  assert.equal(state.position('a'), 0);
});
