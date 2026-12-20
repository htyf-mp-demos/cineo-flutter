import {tmdbConfigured} from '../src/platform/tmdb';
const mockValues=new Map<string,string>();
jest.mock('../src/core/secureStorage',()=>({requireSecureStorage:()=>({get:async(key:string)=>mockValues.get(key)??null,set:async(key:string,value:string)=>{mockValues.set(key,value);},remove:async(key:string)=>{mockValues.delete(key);}})}));
jest.mock('../src/core/storage',()=>({storage:{getNumber:()=>undefined,set:jest.fn()}}));
jest.mock('../src/platform/tmdbCacheIO',()=>({createTmdbCacheIO:()=>({})}));
test('云端托管优先于本地 Token，解绑后恢复本地配置',async()=>{
 mockValues.clear();mockValues.set('cineo.tmdb.api_token','local-token');expect(await tmdbConfigured()).toBe(true);
 mockValues.set('cineo.hub.cloud_settings.v1',JSON.stringify({tmdbKey:null,language:'zh-CN',includeAdult:false}));expect(await tmdbConfigured()).toBe(false);
 mockValues.set('cineo.hub.cloud_settings.v1',JSON.stringify({tmdbKey:'cloud-token',language:'zh-CN',includeAdult:false}));expect(await tmdbConfigured()).toBe(true);
 mockValues.delete('cineo.hub.cloud_settings.v1');expect(await tmdbConfigured()).toBe(true);
});
