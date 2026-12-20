jest.mock('@dr.pogodin/react-native-fs',()=>({DocumentDirectoryPath:'/documents'}));
jest.mock('react-native-quick-crypto',()=>({__esModule:true,default:{}}));
import {createDownloadIO} from '../src/platform/downloadIO';

afterEach(()=>{jest.restoreAllMocks();jest.useRealTimers();});
test('响应头未返回时清单请求超时并中止，宿主忽略中止也不占住队列',async()=>{
 jest.useFakeTimers();let signal:AbortSignal|undefined;
 jest.spyOn(globalThis,'fetch').mockImplementation(((_url:unknown,options:RequestInit)=>{signal=options.signal as AbortSignal;return new Promise(()=>{});}) as typeof fetch);
 const request=createDownloadIO(()=>false).fetchPlaylist('https://example.test/index.m3u8'),result=expect(request).rejects.toThrow('播放列表请求超时');
 await jest.advanceTimersByTimeAsync(30000);await result;expect(signal?.aborted).toBe(true);
});
test('响应体卡住时也会超时；正常返回清单并保留必要请求头',async()=>{
 jest.useFakeTimers();let signal:AbortSignal|undefined;
 const fetcher=jest.spyOn(globalThis,'fetch').mockImplementation(((_url:unknown,options:RequestInit)=>{signal=options.signal as AbortSignal;return Promise.resolve({ok:true,text:()=>new Promise(()=>{})} as Response);}) as typeof fetch);
 const request=createDownloadIO(()=>false).fetchPlaylist('https://example.test/index.m3u8'),result=expect(request).rejects.toThrow('播放列表请求超时');
 await jest.advanceTimersByTimeAsync(30000);await result;expect(signal?.aborted).toBe(true);
 fetcher.mockResolvedValueOnce({ok:true,text:async()=> '#EXTM3U'} as Response);
 await expect(createDownloadIO(()=>false).fetchPlaylist('https://example.test/ok.m3u8')).resolves.toBe('#EXTM3U');
 expect(fetcher).toHaveBeenLastCalledWith('https://example.test/ok.m3u8',expect.objectContaining({headers:expect.objectContaining({'Accept-Encoding':'identity',Referer:'https://example.test/ok.m3u8',Origin:'https://example.test'})}));
 expect(jest.getTimerCount()).toBe(0);
});
test('清单超时后任务标为失败并释放并发槽，让后续任务继续',async()=>{
 jest.useFakeTimers();
 const manifest='#EXTM3U\n#EXT-X-TARGETDURATION:10\n#EXTINF:5,\npart.ts\n#EXT-X-ENDLIST\n';
 jest.spyOn(globalThis,'fetch').mockImplementation(((url:string)=>url.includes('stalled')?new Promise(()=>{}):Promise.resolve({ok:true,text:async()=>manifest} as Response)) as typeof fetch);
 const {DownloadManager}=require('../src/core/downloadManager');const values=new Map<string,string>();
 const io=createDownloadIO(()=>false);io.idFor=key=>key;io.removeTask=async()=>{};io.prepare=async()=>{};io.partSize=async()=>0;io.downloadPart=async()=>10;io.writePlaylist=async()=>'/index.m3u8';
 const manager=new DownloadManager({getString:(key:string)=>values.get(key),set:(key:string,value:string)=>values.set(key,value)},io);
 manager.updateSettings({concurrency:1,allowBackground:false});manager.enqueue({mediaId:'one',sourceUrl:'https://example.test/stalled.m3u8'});manager.enqueue({mediaId:'two',sourceUrl:'https://example.test/next.m3u8'});
 const idle=manager.whenIdle();await jest.advanceTimersByTimeAsync(30000);await idle;
 const tasks=manager.list();expect(tasks.find((task:{mediaId:string})=>task.mediaId==='one')).toEqual(expect.objectContaining({status:'failed',errorMessage:'播放列表请求超时'}));expect(tasks.find((task:{mediaId:string})=>task.mediaId==='two')).toEqual(expect.objectContaining({status:'completed'}));
});
