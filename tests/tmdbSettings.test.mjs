import {test} from 'node:test';
import assert from 'node:assert/strict';
import {TmdbSettings} from '../src/core/tmdbSettings.ts';
import {HubSecureCredentials} from '../src/core/hubCredentials.ts';
import {TmdbMetadataRepository} from '../src/core/tmdbRepository.ts';

function fixture(){const values=new Map(),secure={get:async key=>values.get(key)??null,set:async(key,value)=>{values.set(key,value);},remove:async key=>{values.delete(key);}};return {values,secure,settings:new TmdbSettings(secure),hub:new HubSecureCredentials(secure)};}
test('本地 Token 只写安全存储，云端接管和解除后保持正确优先级',async()=>{
 const {values,settings,hub}=fixture();assert.deepEqual(await settings.status(),{configured:false,cloudManaged:false,language:'zh-CN',includeAdult:false});await assert.rejects(settings.saveToken('  '),/请输入/);await settings.saveToken(' local-secret ');assert.equal(values.get('cineo.tmdb.api_token'),'local-secret');assert.equal(JSON.stringify(await settings.status()).includes('secret'),false);
 await hub.applyCloudSettings({tmdb_key:null,preferences:{tmdb_language:'en-US',include_adult:true}});assert.deepEqual(await settings.status(),{configured:false,cloudManaged:true,language:'en-US',includeAdult:true});assert.equal(await settings.requestConfig(),null);await assert.rejects(settings.saveToken('another'),/云端管理/);await assert.rejects(settings.clearToken(),/云端管理/);assert.equal(values.get('cineo.tmdb.api_token'),'local-secret');
 await hub.clearCloudSettings();assert.deepEqual(await settings.requestConfig(),{token:'local-secret',language:'zh-CN',includeAdult:false});await settings.clearToken();assert.equal(await settings.requestConfig(),null);
});
test('云端语言和内容偏好进入 TMDB 实际请求，令牌只在授权头中',async()=>{
 const {settings,hub}=fixture();await hub.applyCloudSettings({tmdb_key:'cloud-secret',preferences:{tmdb_language:'ja-JP',include_adult:true}});const original=globalThis.fetch,requests=[];globalThis.fetch=async(url,options)=>{requests.push({url,authorization:options.headers.Authorization});return {ok:true,text:async()=>'{"results":[]}'};};try{const repo=new TmdbMetadataRepository({},()=>settings.requestConfig(),()=>1000);await repo.search('剧名','tv');assert.equal(requests.length,1);const url=new URL(requests[0].url);assert.equal(url.searchParams.get('language'),'ja-JP');assert.equal(url.searchParams.get('include_adult'),'true');assert.equal(url.toString().includes('cloud-secret'),false);assert.equal(requests[0].authorization,'Bearer cloud-secret');}finally{globalThis.fetch=original;}
});
test('旧版云端设置和损坏配置不降级到本地 Token',async()=>{
 const {settings,values}=fixture();await settings.saveToken('local');values.set('cineo.hub.cloud_settings_managed','true');values.set('cineo.hub.tmdb_language','fr-FR');values.set('cineo.hub.include_adult','true');assert.equal(await settings.requestConfig(),null);values.set('cineo.hub.cloud_tmdb_key','cloud');assert.deepEqual(await settings.requestConfig(),{token:'cloud',language:'fr-FR',includeAdult:true});values.set('cineo.hub.cloud_settings.v1','bad');await assert.rejects(settings.requestConfig(),/损坏/);await assert.rejects(settings.saveToken('replacement'),/损坏/);assert.equal(values.get('cineo.tmdb.api_token'),'local');
});
