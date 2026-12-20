import {test} from 'node:test';import assert from 'node:assert/strict';import {parseMediaPlaylist,parsePlaylist} from '../src/core/hlsPlaylist.ts';
const base='https://cdn.example.test/video/index.m3u8?token=abc',content='#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:9.5,一\nsegments/one.ts\n#EXTINF:8,\n/parts/two.ts\n#EXT-X-ENDLIST\n';
test('解析 VOD 时长与地址，并给相对分片继承签名',()=>{const p=parseMediaPlaylist(content,base);assert.equal(p.targetDurationMs,10000);assert.equal(p.segments[0].durationUs,9500000);assert.equal(p.segments[0].uri,'https://cdn.example.test/video/segments/one.ts?token=abc');assert.equal(p.segments[1].uri,'https://cdn.example.test/parts/two.ts?token=abc');});
test('主列表选择最高码率并继承签名',async()=>{const p=await parsePlaylist('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\nlow.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=900\nhigh.m3u8',base,async url=>{assert.equal(url,'https://cdn.example.test/video/high.m3u8?token=abc');return content;});assert.equal(p.segments.length,2);});
test('主列表的非整数码率按原版回退为零，不抢占有效线路',async()=>{
 const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=9000kbps\ninvalid.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=500\nvalid.m3u8';
 const requested=[];
 await parsePlaylist(master,base,async url=>{requested.push(url);return content;});
 assert.deepEqual(requested,['https://cdn.example.test/video/valid.m3u8?token=abc']);
});
test('主列表的十六进制码率与原版一样参与排序',async()=>{
 const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=0x100\nhex.m3u8\n#EXT-X-STREAM-INF:BANDWIDTH=200\ndecimal.m3u8';
 const requested=[];
 await parsePlaylist(master,base,async url=>{requested.push(url);return content;});
 assert.deepEqual(requested,['https://cdn.example.test/video/hex.m3u8?token=abc']);
});
test('中文分片路径和继承的签名参数按 URI 编码且不重复编码',()=>{
 const playlist=parseMediaPlaylist('#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:5,\n分片/第一 段.ts\n#EXT-X-ENDLIST\n','https://cdn.example.test/v/index.m3u8?token=中 文%2B%2F');
 assert.equal(playlist.segments[0].uri,'https://cdn.example.test/v/%E5%88%86%E7%89%87/%E7%AC%AC%E4%B8%80%20%E6%AE%B5.ts?token=%E4%B8%AD%20%E6%96%87%2B%2F');
});
test('绝对分片和主列表地址编码中文空格并保留原签名，不继承清单签名',async()=>{
 const content='#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:5,\nhttps://other.example/分片/第 一段.ts?key=a%2Fb%2B&名称=测 试\n#EXT-X-ENDLIST\n';
 const expected='https://other.example/%E5%88%86%E7%89%87/%E7%AC%AC%20%E4%B8%80%E6%AE%B5.ts?key=a%2Fb%2B&%E5%90%8D%E7%A7%B0=%E6%B5%8B%20%E8%AF%95';
 assert.equal(parseMediaPlaylist(content,base).segments[0].uri,expected);
 const master='#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\nhttps://other.example/视频/高 清.m3u8?key=a%2Fb\n';
 await parsePlaylist(master,base,async url=>{assert.equal(url,'https://other.example/%E8%A7%86%E9%A2%91/%E9%AB%98%20%E6%B8%85.m3u8?key=a%2Fb');return content;});
});
test('拒绝加密、字节范围、缺少 ENDLIST 和格式错误',()=>{for(const tag of ['#EXT-X-KEY:METHOD=AES-128,URI="key"','#EXT-X-BYTERANGE:10@0','#EXT-X-MAP:URI="init"'])assert.throws(()=>parseMediaPlaylist(content.replace('#EXT-X-ENDLIST',tag+'\n#EXT-X-ENDLIST'),base));assert.throws(()=>parseMediaPlaylist(content.replace('#EXT-X-ENDLIST',''),base),/unsupported/);assert.throws(()=>parseMediaPlaylist('#EXTM3U\n#EXT-X-ENDLIST',base),/Malformed/);});
test('循环和过深的主列表会结束任务而不是无限请求',async()=>{const master=next=>`#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=100\n${next}\n`;let calls=0;await assert.rejects(parsePlaylist(master('index.m3u8'),base,async()=>{calls++;return master('index.m3u8');}),/循环/);assert.equal(calls,0);await assert.rejects(parsePlaylist(master('1.m3u8'),'https://cdn.example.test/0.m3u8',async url=>{calls++;const number=Number(/\/(\d+)\.m3u8$/.exec(url)[1]);return master(`${number+1}.m3u8`);}),/层级过深/);assert.equal(calls,11);});
test('拒绝无效的十六进制、二进制和八进制清单时长，同时支持十进制科学计数法',()=>{
 for(const invalid of ['0x10','0b10','0o10']){
  assert.throws(()=>parseMediaPlaylist(content.replace('#EXT-X-TARGETDURATION:10',`#EXT-X-TARGETDURATION:${invalid}`),base),/Invalid target duration/);
  assert.throws(()=>parseMediaPlaylist(content.replace('#EXTINF:9.5,',`#EXTINF:${invalid},`),base),/Invalid segment duration/);
 }
 const parsed=parseMediaPlaylist(content.replace('#EXT-X-TARGETDURATION:10','#EXT-X-TARGETDURATION:1e1').replace('#EXTINF:9.5,','#EXTINF:9.5e0,'),base);
 assert.equal(parsed.targetDurationMs,10000);assert.equal(parsed.segments[0].durationUs,9500000);
});
