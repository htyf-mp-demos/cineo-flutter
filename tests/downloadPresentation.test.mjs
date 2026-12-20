import {test} from 'node:test';
import assert from 'node:assert/strict';
import {downloadFailure,downloadPickerFailure,downloadProgress,formatDownloadBytes,formatDownloadSizeProgress,groupDownloads} from '../src/core/downloadPresentation.ts';
const task=(id,mediaId,changes={})=>({id,taskKey:id,mediaId,sourceUrl:'https://example.test/a.m3u8',status:'queued',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0,...changes});
test('按影片分组、排序，计算各集状态和平均进度',()=>{const groups=groupDownloads([task('2','show',{title:'剧集',episodeNumber:2,seasonNumber:1,totalSegments:4,completedSegments:2}),task('film','movie',{status:'completed',downloadedBytes:200,totalBytes:200}),task('1','show',{episodeNumber:1,status:'failed',totalBytes:100,downloadedBytes:25})]);assert.equal(groups.length,2);assert.deepEqual(groups[0].tasks.map(item=>item.id),['1','2']);assert.equal(groups[0].failed,1);assert.equal(groups[0].progress,.375);assert.equal(groups[0].seasonNumber,1);assert.equal(groups[1].cachedBytes,200);});
test('大小、边界进度和常见下载错误显示可读信息',()=>{assert.equal(formatDownloadBytes(1024),'1.0 KB');assert.equal(formatDownloadBytes(1024**3),'1.00 GB');assert.equal(downloadProgress(task('a','m',{totalBytes:10,downloadedBytes:20})),1);assert.equal(formatDownloadSizeProgress(task('a','m')),'已下载 0 B / 大小计算中');assert.match(downloadFailure('片段 HTTP 403'),/服务器拒绝/);assert.match(downloadFailure('片段为空或下载不完整'),/不完整/);assert.match(downloadFailure('播放列表请求超时'),/清单请求超时/);});
test('下载面板与缓存详情按各自源页面展示错误',()=>{
 const cases=[[undefined,'下载失败','下载失败，请重试'],['HTTP 403','服务器拒绝了片段请求，请重试或更换线路','服务器拒绝请求，请重试或更换线路'],['Empty HLS segment','服务器返回了空片段','服务器返回了空片段，请重试'],['Segment response truncated','片段传输不完整，请重试或更换线路','片段传输不完整，请重试'],['Live or incomplete playlists are unsupported','当前视频是直播或不完整清单，暂不支持缓存','直播或不完整清单暂不支持缓存']];
 for(const [error,picker,detail] of cases){assert.equal(downloadPickerFailure(error),picker);assert.equal(downloadFailure(error),detail);}
 assert.equal(downloadPickerFailure('unknown'),'下载失败，请重试或更换线路');assert.equal(downloadPickerFailure('片段为空或下载不完整'),'片段传输不完整，请重试或更换线路');
});
