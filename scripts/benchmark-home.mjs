import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {MediaStore} from '../src/core/mediaStore.ts';

// 合成数据，不读取或输出用户的真实播放记录。
const media=Array.from({length:1000},(_,i)=>({id:`s:${i}`,sourceId:i%10?'public':'adult',title:`影片 ${i}`,kind:'series',posterUrl:'https://example.test/poster.jpg',description:'影片介绍'.repeat(80),playbackOptions:[],genres:[]}));
const state={favorites:media.slice(0,400).map((item,i)=>({media:item,createdAt:i})),progress:Array.from({length:3000},(_,i)=>({media:media[i%media.length],value:{mediaId:media[i%media.length].id,episodeId:`ep${i}`,positionMs:25000,durationMs:100000,updatedAt:i,isHidden:false}})),searches:Array.from({length:30},(_,i)=>({query:`搜索 ${i}`,updatedAt:i})),snapshots:media};
const raw=JSON.stringify(state);let reads=0;
const store=new MediaStore({getString:()=>{reads++;return raw;},set:()=>{}});
const excluded=new Set(['adult']);
const old=()=>({searches:store.searches().slice(0,12),continued:store.continueWatching(excluded),favorites:store.favorites().filter(item=>!excluded.has(item.sourceId))});
const current=()=>store.homeSnapshot(excluded,excluded);
assert.deepEqual(current(),old());
for(const [name,run] of [['separate',old],['combined',current]]){
 const samples=[];let count=0;
 for(let i=0;i<25;i++){reads=0;const start=performance.now();run();const elapsed=performance.now()-start;count=reads;if(i>=5)samples.push(elapsed);}
 samples.sort((a,b)=>a-b);
 console.log(JSON.stringify({mode:name,serializedBytes:Buffer.byteLength(raw),storageReads:count,medianMs:+samples[10].toFixed(2),p95Ms:+samples[19].toFixed(2),samples:samples.length}));
}
