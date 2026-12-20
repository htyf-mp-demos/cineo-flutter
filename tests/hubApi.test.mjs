import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HubApi, HubApiError, normalizeHubUrl} from '../src/core/hubApi.ts';
const credentials = () => ({hubUrl:async () => 'https://hub.example/', token:async () => 'test-token', save:async () => {}});
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), {status, headers});

test('Hub URL rejects user info, queries, fragments and missing host', () => {
  assert.equal(normalizeHubUrl(' https://EXAMPLE.com/api/v1/// '), 'https://example.com/api/v1');
  for (const value of ['file:///a', 'https:///a', 'https://a/?x=1', 'https://a/#x', 'https://user:pass@a/', 'relative']) {
    assert.throws(() => normalizeHubUrl(value));
  }
});

test('bind uses the original protocol and saves only through supplied credentials', async () => {
  let call, saved;
  const store = {...credentials(), save:async value => {saved = value;}};
  const api = new HubApi(store, async (url, options) => {call = {url, options}; return json({code:200, data:{device_id:'id', device_token:'secret'}});});
  await assert.rejects(api.bind('https://hub.example', '123', 'phone'), /8 位/);
  await api.bind('https://hub.example/', '12345678', '  Phone  ');
  assert.equal(call.url, 'https://hub.example/api/v1/device/bind');
  assert.equal(call.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(call.options.body), {pin:'12345678', device_name:'Phone', device_type:'flutter'});
  assert.deepEqual(saved, {hubUrl:'https://hub.example', deviceId:'id', token:'secret'});
});

test('push, pull, rebuild and settings use authenticated Hub endpoints', async () => {
  const calls = [];
  const api = new HubApi(credentials(), async (url, options) => {calls.push({url, options}); return json({code:200, data:{ok:true}});});
  await api.push([{entity:'site'}], 'foreground'); await api.pull(21, 'manual'); await api.rebuild(7, 5); await api.settings();
  assert.deepEqual(calls.map(x => x.url), ['https://hub.example/api/v1/device/sync/push', 'https://hub.example/api/v1/device/sync/pull?since=21&limit=500', 'https://hub.example/api/v1/device/sync/rebuild', 'https://hub.example/api/v1/device/settings']);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer test-token');
  assert.equal(calls[0].options.headers['X-Sync-Trigger'], 'foreground');
  assert.deepEqual(JSON.parse(calls[2].options.body), {known_generation:7, cursor:5, limit:500});
  const missing = new HubApi({...credentials(), token:async () => null}, async () => {throw Error('should not send');});
  await assert.rejects(missing.settings(), error => error instanceof HubApiError && error.code === 40100);
});

test('safe errors preserve Hub codes and retry hints without exposing server data', async () => {
  const api = new HubApi(credentials(), async () => json({code:42901, message:'private server text', data:{retry_after_seconds:120}}, 429, {'retry-after':'45'}));
  await assert.rejects(api.settings(), error => error instanceof HubApiError && error.code === 42901 && error.retryAfterSeconds === 45 && !error.message.includes('private'));
  const revoked = new HubApi(credentials(), async () => json({code:40301}, 403));
  await assert.rejects(revoked.settings(), error => error.revoked === true);
  const malformed = new HubApi(credentials(), async () => new Response('not json'));
  await assert.rejects(malformed.settings(), /响应格式错误/);
});

test('timeout covers a response body that never completes', async () => {
  const api = new HubApi(credentials(), async () => ({json:() => new Promise(() => {})}), 5);
  await assert.rejects(api.settings(), /请求超时/);
});
