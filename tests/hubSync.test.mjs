import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {canonicalHubSourceUrl, hubSourceKey, syncEncode, hubMediaKey, envelopeFromJson, envelopeToJson,
  normalizeProgressPushInterval, shouldPushProgress, coalesceFavoriteChanges, canPushOutbox,
  compareSyncEnvelope, coalesceOutbox, retryDelaySeconds} from '../src/core/hubSync.ts';

const sha256 = text => createHash('sha256').update(text).digest('hex');
test('source keys match the original cross-platform contract vectors including raw escapes', async () => {
  const vectors = JSON.parse(await readFile('../test/resources/site-sourcekey-vectors.json', 'utf8')).vectors;
  for (const vector of vectors) {
    if (vector.expected_source_key === null) {
      assert.throws(() => hubSourceKey(vector.input_url, sha256), undefined, vector.name);
    } else {
      assert.equal(canonicalHubSourceUrl(vector.input_url), vector.canonical, vector.name);
      assert.equal(hubSourceKey(vector.input_url, sha256), vector.expected_source_key, vector.name);
    }
  }
  assert.equal(hubSourceKey('https://example.test/a/../a%2Fb/?z=%2f&b=2&z=%2F#section', sha256),
    '9d3b50a8a7461790c7715907da7807c57b0b4255370a48745278ae3ad75252fa');
  for (const invalid of ['not-a-url', 'file:///tmp/file', 'https:///missing-host']) {
    assert.throws(() => hubSourceKey(invalid, sha256));
  }
});

test('media keys use Android compatible percent encoding', () => {
  assert.equal(syncEncode('a !*()~'), 'a%20%21*%28%29%7E');
  assert.equal(syncEncode('中文😀'), '%E4%B8%AD%E6%96%87%F0%9F%98%80');
  assert.equal(syncEncode('\udc00\udc00'), '%EF%BF%BD%EF%BF%BD');
  assert.equal(hubMediaKey('a', 'id:2', '线路 1', 3), 'a:id%3A2:%E7%BA%BF%E8%B7%AF%201:3');
  assert.equal(hubMediaKey('a', 'id', 'line'), 'a:id');
});

test('wire envelope reads device id but does not push it', () => {
  const item = envelopeFromJson({entity:'site', key:'k', updated_at:3.8, deleted:false, payload:{name:'x'}, device_id:'device'});
  assert.deepEqual(envelopeToJson(item), {entity:'site', key:'k', updated_at:3, deleted:false, payload:{name:'x'}});
  assert.equal(envelopeFromJson({entity:'site', key:'k', updated_at:1, deleted:true, payload:null}).deviceId, '');
  assert.throws(() => envelopeFromJson({entity:'site', key:'k', updated_at:1, deleted:'false', payload:null}));
});

test('progress throttling, favorite coalescing and rebuild barriers match Flutter', () => {
  for (const value of [null, 4, 11, 120]) assert.equal(normalizeProgressPushInterval(value), 10);
  for (const value of [5, 10, 15, 30, 60]) assert.equal(normalizeProgressPushInterval(value), value);
  assert.equal(shouldPushProgress(null, 101, 10000, 10), false);
  assert.equal(shouldPushProgress(100, 100, 30000, 10), false);
  assert.equal(shouldPushProgress(100, 101, 9999, 10), false);
  assert.equal(shouldPushProgress(100, 101, 10000, 10), true);
  assert.deepEqual([...coalesceFavoriteChanges([['a',true], ['b',true], ['a',false]])], [['a',false], ['b',true]]);
  assert.equal(canPushOutbox(true, false), false);
  assert.equal(canPushOutbox(false, true), false);
  assert.equal(canPushOutbox(false, false), true);
});

test('conflict ordering, outbox replacement and retry match Flutter', () => {
  const live = {entity:'site', key:'k', updatedAt:3, deleted:false, payload:{}, deviceId:'z'};
  const tombstone = {...live, deleted:true, payload:null, deviceId:'a'};
  assert.ok(compareSyncEnvelope(tombstone, live) > 0);
  assert.ok(compareSyncEnvelope(live, {...live, deviceId:'a'}) > 0);
  assert.ok(compareSyncEnvelope({...live, updatedAt:4}, tombstone) > 0);
  const another = {...live, key:'other'};
  assert.deepEqual(coalesceOutbox([live, another], tombstone), [another, tombstone]);
  assert.equal(retryDelaySeconds(-1), 1);
  assert.equal(retryDelaySeconds(12), 300);
  assert.equal(retryDelaySeconds(20, 420), 420);
  assert.equal(retryDelaySeconds(20, 999999), 86400);
});

test('site envelope excludes local-only fields and preserves unknown future types', async () => {
  const {siteEnvelope,decodeSitePayload} = await import('../src/core/hubSync.ts');
  const source={id:'local',name:'Site',type:'macCmsApi',baseUrl:'https://example.test/vod?key=secret',enabled:true,isFavorite:true,lastError:'private',lastLatencyMs:4};
  const item=siteEnvelope(source,7,sha256);
  assert.notEqual(item.key,'local');
  assert.deepEqual(item.payload,{name:'Site',api:source.baseUrl,detail_url:null,enabled:true,is_adult:false,is_default:false,site_type:'maccms',cover_mode:'portrait',cache_ttl_seconds:null});
  assert.equal(siteEnvelope({...source,type:'demo',baseUrl:'demo://'},1,sha256),null);
  const future=decodeSitePayload('k',{site_type:'future',extension:{x:1}});
  assert.equal(future.isKnownType,false);assert.deepEqual(future.rawPayload.extension,{x:1});assert.ok(Object.isFrozen(future.rawPayload));
});
