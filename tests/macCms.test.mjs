import { test } from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import { MacCmsClient, formatDescription, parseCategories, parsePage } from '../src/core/macCms.ts';
const source = { id: 'family', name: '家庭媒体库', baseUrl: 'https://media.example.test/api.php/provide/vod/?key=1' };
const response = value => new Response(JSON.stringify(value));
test('首页解析大量未闭合 HTML 时及时完成并保留无闭合标记的文本', () => {
 const script = `import {parsePage} from './src/core/macCms.ts'; const source={id:'s',name:'s',baseUrl:'https://example.test/'}; for(const [text,want] of [['<'.repeat(100000),100000],['<!--'.repeat(25000),100000],['<script>'.repeat(15000),0],['<'.repeat(100000)+'<script>x</script>',100000]]) { const result=parsePage({list:[{vod_id:1,vod_name:'test',vod_content:text}]},source); if(result.items.length!==1 || result.items[0].description.length!==want) process.exit(2); }`;
 const run=spawnSync(process.execPath,['--experimental-transform-types','--input-type=module','-e',script],{cwd:process.cwd(),timeout:3000,encoding:'utf8'});
 assert.equal(run.error?.code,undefined,`首页简介解析超时: ${run.error?.message}`);assert.equal(run.status,0,run.stderr);
});
test('简介清理保留换行和实体，并正确处理脚本、注释及未闭合标签',()=>{
 assert.equal(formatDescription('<p>第一行&nbsp;&amp;</p><!--注释--><script>忽略<style>内容</style></script><div>第二行<br />第三行</div>'),'第一行 &\n\n第二行\n第三行');
 assert.equal(formatDescription('前文 <未闭合'),'前文 <未闭合');
 assert.equal(formatDescription('甲<!--未闭合<br>乙'),'甲<!--未闭合\n乙');
 assert.equal(formatDescription('<script>未闭合<p>正文</p>'),'未闭合\n正文');
});
test('videolist 搜索请求保留查询、分页并解析源站数据', async () => {
  let uri,headers;
  const client = new MacCmsClient(async (url,options) => { uri = new URL(url);headers=options.headers; return response({ page:'2', pagecount:5, limit:'20', total:'91', list:[{vod_id:42,vod_name:'示例剧集',vod_pic:'/poster.jpg',vod_content:'<p>简介&nbsp;&amp; 内容</p><script>忽略</script>',vod_year:'2025',vod_score:'8.6',type_name:'电视剧'}] }); });
  const page = await client.listPage(source, { query:'示例 剧集', category:'12', page:2 });
  assert.equal(uri.searchParams.get('key'), '1'); assert.equal(uri.searchParams.get('ac'), 'videolist'); assert.equal(uri.searchParams.get('wd'), '示例 剧集'); assert.equal(uri.searchParams.get('t'), '12'); assert.ok(uri.searchParams.get('_'));
  assert.equal(headers['Accept-Encoding'],'identity'); assert.equal(page.pageCount, 5); assert.equal(page.hasMore, true); assert.equal(page.items[0].id, 'family:42'); assert.equal(page.items[0].description, '简介 & 内容'); assert.equal(page.items[0].posterUrl, 'https://media.example.test/poster.jpg');
});
test('播放线路、集数及相对地址与源规则一致', async () => {
  const client = new MacCmsClient(async () => response({list:[{vod_id:42,vod_name:'示例剧集',vod_play_from:'线路 A$$$线路 B',vod_play_url:'第1集$/1.m3u8#第2集$/2.mp4$$$正片$/movie.m3u8'}]}));
  const media = await client.detail(source, '42'); assert.equal(media.episodes.length, 3); assert.equal(media.playbackOptions[2].label, '线路 B · 正片'); assert.equal(media.playbackOptions[0].url, 'https://media.example.test/1.m3u8'); assert.equal(media.playbackOptions[1].isHls, false);
});
test('相对资源按源站目录和根路径解析，避免依赖 RN URL 的错误拼接', () => {
  const page = parsePage({list:[{vod_id:'1',vod_name:'相对路径',vod_pic:'../posters/a.jpg',vod_play_url:'正片$//cdn.example.test/stream.m3u8'}]}, source, 1, true);
  assert.equal(page.items[0].posterUrl, 'https://media.example.test/api.php/provide/posters/a.jpg');
  assert.equal(page.items[0].playbackOptions[0].url, 'https://cdn.example.test/stream.m3u8');
});
test('分页异常、图片别名及分类去重', () => {
  const page = parsePage({page:0,pagecount:0,limit:-1,total:-1,data:{list:[{vod_id:1,vod_name:'影片',vod_pic_thumb:'/thumb.jpg'}]}}, source, 0);
  assert.equal(page.page, 1); assert.equal(page.pageCount, 1); assert.equal(page.limit, 1); assert.equal(page.items[0].posterUrl, 'https://media.example.test/thumb.jpg');
  assert.deepEqual(parseCategories({class:[{type_id:1,type_name:'电影',type_pid:0},{type_id:2,type_name:'动作',type_pid:1},{type_id:1,type_name:'重复'}]}), [{id:'1',name:'电影'},{id:'2',name:'动作',parentId:'1'}]);
});
test('仅网络异常重试；HTTP 和 JSON 错误可见', async () => {
  let calls=0; const client = new MacCmsClient(async () => { calls++; if (calls===1) throw new TypeError('offline'); return response({list:[]}); },1000,0);
  await client.listPage(source); assert.equal(calls,2);
  calls=0; const http = new MacCmsClient(async () => {calls++; return new Response('',{status:500});},1000,0);
  await assert.rejects(http.listPage(source), /HTTP 500/); assert.equal(calls,1);
  const bad = new MacCmsClient(async () => new Response('bad')); await assert.rejects(bad.detail(source,'1'), /有效 JSON/);
});
test('分页字段按源规则截断数值并在无效外层字段时读取 data 内字段',()=>{
  const page=parsePage({page:'bad',pagecount:'bad',limit:'bad',total:'bad',data:{page:2.9,pagecount:4.8,limit:10.7,total:35.9,list:[{vod_id:1,vod_name:'影片'}]}},source,1);
  assert.equal(page.page,2);assert.equal(page.pageCount,4);assert.equal(page.limit,10);assert.equal(page.total,35);assert.equal(page.hasMore,true);
});
test('响应体未结束时在超时后重试并返回错误，不会一直加载',async()=>{
  let calls=0,aborted=0;
  const client=new MacCmsClient(async (_url,options)=>{calls++;options.signal.addEventListener('abort',()=>aborted++);return {ok:true,text:()=>new Promise(()=>{})};},5,0);
  await assert.rejects(client.listPage(source),/请求超时/);assert.equal(calls,2);assert.equal(aborted,2);
});
test('中止请求后仍保留清晰的超时错误',async()=>{
  let calls=0;const client=new MacCmsClient(async (_url,options)=>{calls++;return new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))));},5,0);
  await assert.rejects(client.listPage(source),/请求超时/);assert.equal(calls,2);
});
test('相对资源保留连续斜杠，并正确处理目录结尾的点段',async()=>{
 const {resolveUri}=await import('../src/core/uri.ts');
 const base='https://media.example.test/api/vod/list.php?token=1';
 for(const value of ['segments//001.ts','../a//b.m3u8','/root//a','folder/.','folder/..','../../..','?x=1','#part']){
  assert.equal(resolveUri(base,value),new URL(value,base).toString(),value);
 }
 const parsed=parsePage({list:[{vod_id:1,vod_name:'剧集',vod_pic:'images//cover.jpg',vod_play_url:'第1集$hls//video.m3u8'}]},source,1,true).items[0];
 assert.equal(parsed.posterUrl,'https://media.example.test/api.php/provide/vod/images//cover.jpg');
 assert.equal(parsed.playbackOptions[0].url,'https://media.example.test/api.php/provide/vod/hls//video.m3u8');
});
test('相对海报和播放地址编码中文及空格，同时保留已有转义和签名',async()=>{
 const {resolveUri}=await import('../src/core/uri.ts');
 const base='https://media.example.test/api/vod/list.php?token=a%2Fb%2B%25';
 for(const value of ['海报/封面 一.jpg','/电影/第 1 集.m3u8?名称=测试 值','folder/a%20b.jpg','folder/[封面].jpg','?a=中文 b','#中文 x','//cdn.example.test/封面.jpg'])assert.equal(resolveUri(base,value),new URL(value,base).toString(),value);
 const page=parsePage({list:[{vod_id:1,vod_name:'示例',vod_pic:'海报/封面 一.jpg',vod_play_url:'正片$视频/第 1 集.m3u8?token=a%2Fb%2B%25'}]},source,1,true).items[0];
 assert.match(page.posterUrl,/%E6%B5%B7%E6%8A%A5\/.*%20/);assert.match(page.playbackOptions[0].url,/token=a%2Fb%2B%25$/);
 assert.equal(resolveUri(base,'https://cdn.example.test/中文.mp4'),'https://cdn.example.test/中文.mp4');
});
