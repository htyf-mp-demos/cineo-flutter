const mockReadDir=jest.fn(),mockReadPlaylist=jest.fn();
const mockFiles=new Map<string,number>();
let mockExpected=0,mockActual=0;
const mockStop=jest.fn();
const mockDownload=jest.fn((options:{toFile:string;begin:(value:{contentLength:number})=>void;progress?:()=>void})=>{
 options.begin({contentLength:mockExpected});mockFiles.set(options.toFile,mockActual);
 return {jobId:1,promise:Promise.resolve({statusCode:200})};
});
jest.mock('@dr.pogodin/react-native-fs',()=>({
 readDir:()=>mockReadDir(),readFile:()=>mockReadPlaylist(),
 DocumentDirectoryPath:'/documents',downloadFile:(...args:unknown[])=>mockDownload(...args as [never]),stopDownload:(id:number)=>mockStop(id),
 exists:async(path:string)=>mockFiles.has(path),stat:async(path:string)=>({size:mockFiles.get(path),isFile:()=>true}),
 unlink:async(path:string)=>{mockFiles.delete(path);},moveFile:async(from:string,to:string)=>{mockFiles.set(to,mockFiles.get(from)!);mockFiles.delete(from);},
}));
jest.mock('react-native-quick-crypto',()=>({__esModule:true,default:{}}));
import {createDownloadIO,localPlaybackUrl} from '../src/platform/downloadIO';
import {DownloadManager} from '../src/core/downloadManager';
import type {DownloadTask} from '../src/core/downloadManager';
import {AppState} from 'react-native';

const initialAppState=AppState.currentState;
beforeEach(()=>{mockFiles.clear();mockDownload.mockClear();mockStop.mockClear();AppState.currentState='active';jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));});
afterEach(()=>{AppState.currentState=initialAppState;jest.restoreAllMocks();jest.useRealTimers();});
test('完整分片请求原始字节并禁用共享缓存，再提交到正式文件',async()=>{
 mockExpected=100;mockActual=100;const id='a'.repeat(32),io=createDownloadIO(()=>false);
 await expect(io.downloadPart(id,0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8?token=abc')).resolves.toBe(100);
 expect(mockDownload).toHaveBeenCalledWith(expect.objectContaining({cacheable:false,headers:expect.objectContaining({'Accept-Encoding':'identity',Referer:'https://cdn.test/list.m3u8?token=abc',Origin:'https://cdn.test'})}));
 expect(mockFiles.get(`/documents/__htyf_cineo_cache__/${id}/segment_000000.ts`)).toBe(100);expect([...mockFiles.keys()].some(path=>path.includes('.tmp'))).toBe(false);
});
test('声明长度不符的分片清理临时文件，不覆盖已有分片',async()=>{
 mockExpected=100;mockActual=50;const id='a'.repeat(32),path=`/documents/__htyf_cineo_cache__/${id}/segment_000000.ts`,io=createDownloadIO(()=>false);mockFiles.set(path,75);
 await expect(io.downloadPart(id,0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8')).rejects.toThrow('片段为空或下载不完整');
 expect(mockFiles.get(path)).toBe(75);expect([...mockFiles.keys()].some(value=>value.includes('.tmp'))).toBe(false);
});
test('文件大小无法确认时拒绝提交或复用分片',async()=>{
 const id='a'.repeat(32),path=`/documents/__htyf_cineo_cache__/${id}/segment_000000.ts`,io=createDownloadIO(()=>false);mockExpected=0;mockActual=NaN;mockFiles.set(path,75);
 await expect(io.downloadPart(id,0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8')).rejects.toThrow('片段为空或下载不完整');expect(mockFiles.get(path)).toBe(75);expect([...mockFiles.keys()].some(value=>value.includes('.tmp'))).toBe(false);
 mockFiles.set(path,Infinity);await expect(io.partSize(id,0)).rejects.toThrow('无法读取分片大小');
});
test('原生请求无响应时释放任务，迟到结果不能覆盖重试分片',async()=>{
 jest.useFakeTimers();mockExpected=100;mockActual=100;let late!:()=>void,oldTmp='';
 mockDownload.mockImplementationOnce(options=>{oldTmp=options.toFile;options.begin({contentLength:100});return {jobId:17,promise:new Promise(resolve=>{late=()=>{mockFiles.set(oldTmp,42);resolve({statusCode:200});};})};});
 const id='a'.repeat(32),io=createDownloadIO(()=>false),first=io.downloadPart(id,0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8');
 const failure=expect(first).rejects.toThrow('片段下载超时');await jest.advanceTimersByTimeAsync(45000);await failure;expect(mockStop).toHaveBeenCalledWith(17);
 await expect(io.downloadPart(id,0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8')).resolves.toBe(100);
 expect(mockDownload.mock.calls[1][0].toFile).not.toBe(oldTmp);late();await Promise.resolve();await Promise.resolve();await Promise.resolve();
 expect(mockFiles.get(`/documents/__htyf_cineo_cache__/${id}/segment_000000.ts`)).toBe(100);expect(mockFiles.has(oldTmp)).toBe(false);jest.useRealTimers();
});
test('持续收到分片进度时不会因总耗时超过空闲限制而中断',async()=>{
 jest.useFakeTimers();let finish!:()=>void,progress!:()=>void;
 mockDownload.mockImplementationOnce(options=>{progress=options.progress!;options.begin({contentLength:20});return {jobId:18,promise:new Promise(resolve=>{finish=()=>{mockFiles.set(options.toFile,20);resolve({statusCode:200});};})};});
 const io=createDownloadIO(()=>false),result=io.downloadPart('a'.repeat(32),0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8');
 await jest.advanceTimersByTimeAsync(40000);progress();await jest.advanceTimersByTimeAsync(40000);finish();await expect(result).resolves.toBe(20);expect(mockStop).not.toHaveBeenCalled();jest.useRealTimers();
});
test('后台暂停 JS 计时，恢复前台后给原生请求完整的空闲时限',async()=>{
 jest.useFakeTimers();let lifecycle!:(state:string)=>void,finish!:()=>void;const remove=jest.fn();
 const subscription=jest.spyOn(AppState,'addEventListener').mockImplementation((_event,listener)=>{lifecycle=listener as (state:string)=>void;return {remove};});
 const original=AppState.currentState;AppState.currentState='active';
 mockDownload.mockImplementationOnce(options=>{options.begin({contentLength:20});return {jobId:19,promise:new Promise(resolve=>{finish=()=>{mockFiles.set(options.toFile,20);resolve({statusCode:200});};})};});
 const result=createDownloadIO(()=>true).downloadPart('a'.repeat(32),0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8');
 await jest.advanceTimersByTimeAsync(40000);lifecycle('background');await jest.advanceTimersByTimeAsync(120000);expect(mockStop).not.toHaveBeenCalled();
 lifecycle('active');await jest.advanceTimersByTimeAsync(44000);expect(mockStop).not.toHaveBeenCalled();finish();await expect(result).resolves.toBe(20);expect(remove).toHaveBeenCalledTimes(1);
 AppState.currentState=original;subscription.mockRestore();jest.useRealTimers();
});
test('恢复前台后若原生请求仍无响应，超时并移除生命周期监听',async()=>{
 jest.useFakeTimers();let lifecycle!:(state:string)=>void;const remove=jest.fn(),subscription=jest.spyOn(AppState,'addEventListener').mockImplementation((_event,listener)=>{lifecycle=listener as (state:string)=>void;return {remove};});
 const original=AppState.currentState;AppState.currentState='active';mockDownload.mockImplementationOnce(options=>{options.begin({contentLength:20});return {jobId:20,promise:new Promise(()=>{})};});
 const result=createDownloadIO(()=>true).downloadPart('a'.repeat(32),0,'https://cdn.test/one.ts','https://cdn.test/list.m3u8'),failure=expect(result).rejects.toThrow('片段下载超时');
 lifecycle('background');await jest.advanceTimersByTimeAsync(90000);expect(mockStop).not.toHaveBeenCalled();lifecycle('active');await jest.advanceTimersByTimeAsync(45000);await failure;expect(mockStop).toHaveBeenCalledWith(20);expect(remove).toHaveBeenCalledTimes(1);
 AppState.currentState=original;subscription.mockRestore();jest.useRealTimers();
});
test('卡住的分片重试耗尽后失败，队列中其他任务仍能完成',async()=>{
 jest.useFakeTimers();mockExpected=20;mockActual=20;
 for(let i=0;i<3;i++)mockDownload.mockImplementationOnce(options=>{options.begin({contentLength:20});return {jobId:100+i,promise:new Promise(()=>{})};});
 const io=createDownloadIO(()=>false);io.idFor=key=>key.includes('bad.m3u8')?'a'.repeat(32):'b'.repeat(32);
 io.fetchPlaylist=async()=> '#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:5,\npart.ts\n#EXT-X-ENDLIST\n';
 io.prepare=async()=>{};io.partSize=async()=>0;io.removeTask=async()=>{};io.writePlaylist=async id=>`/cache/${id}/index.m3u8`;
 const data=new Map<string,string>(),manager=new DownloadManager({getString:key=>data.get(key),set:(key,value)=>{data.set(key,value);}},io);
 manager.updateSettings({concurrency:1,allowBackground:false});manager.enqueue({mediaId:'bad',sourceUrl:'https://cdn.test/bad.m3u8'});manager.enqueue({mediaId:'good',sourceUrl:'https://cdn.test/good.m3u8'});
 await jest.advanceTimersByTimeAsync(0);for(let i=0;i<3;i++)await jest.advanceTimersByTimeAsync(45000);await manager.whenIdle();
 expect(manager.list()[1].errorMessage).toBeUndefined();expect(manager.list().map(task=>task.status)).toEqual(['failed','completed']);expect(manager.list()[0].errorMessage).toContain('片段下载超时');expect(mockStop).toHaveBeenCalledTimes(3);jest.useRealTimers();
});

test('Android 离线只接受任务目录中的完整清单，不加载远端 URI 或越界分片',async()=>{
 const {Platform}=require('react-native');jest.replaceProperty(Platform,'OS','android');
 const id='b'.repeat(32),outputPath='/documents/__htyf_cineo_cache__/'+id+'/index.m3u8';
 const task={id,outputPath,totalSegments:2,completedSegments:2,status:'completed'} as DownloadTask;
 const files=['segment_000000.ts','segment_000001.ts'].map(name=>({name,isFile:()=>true,size:123}));
 const valid=['#EXTM3U','#EXT-X-VERSION:3','#EXT-X-TARGETDURATION:6','#EXT-X-MEDIA-SEQUENCE:0','#EXTINF:6,',files[0].name,'#EXT-X-DISCONTINUITY','#EXTINF:5.5,',files[1].name,'#EXT-X-ENDLIST',''].join('\n');
 mockReadDir.mockResolvedValue(files);mockReadPlaylist.mockResolvedValue(valid);
 await expect(localPlaybackUrl(task)).resolves.toBe('file://'+outputPath);
 await expect(localPlaybackUrl({...task,outputPath:'/tmp/index.m3u8'})).rejects.toThrow();
 for(const replacement of ['https://video.test/chunk.ts','../chunk.ts','#EXT-X-KEY:METHOD=AES-128,URI="https://video.test/key"']){
  mockReadPlaylist.mockResolvedValueOnce(valid.replace(files[0].name,replacement));
  await expect(localPlaybackUrl(task)).rejects.toThrow();
 }
 mockReadDir.mockResolvedValueOnce(files.slice(0,1));await expect(localPlaybackUrl(task)).rejects.toThrow('不完整');
});
