import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Image,Switch,Text,View} from 'react-native';
import {DownloadGroupScreen,DownloadSettingsScreen,DownloadsScreen,downloadMenuLayout} from '../src/ui/Downloads';
import type {DownloadTask} from '../src/core/downloadManager';
import type {WatchProgress} from '../src/core/mediaStore';
import type {TmdbDetails} from '../src/core/tmdb';

const mockTasks:DownloadTask[]=[],mockListeners=new Set<()=>void>(),mockSettings={concurrency:5,allowBackground:false};
const mockGetSettings=jest.fn(()=>({...mockSettings})),mockUpdateSettings=jest.fn((value:typeof mockSettings)=>Object.assign(mockSettings,value));
const mockList=jest.fn(()=>[...mockTasks]),mockCacheStats=jest.fn(async()=>({totalBytes:3072,fileCount:3,taskCount:mockTasks.length}));
const mockHistory:WatchProgress[]=[],mockMediaLookup=jest.fn(),mockRedownload=jest.fn(async(_id:string)=>{}),mockCached=jest.fn(async(_media:{id:string}):Promise<TmdbDetails|undefined>=>undefined);
const mockDelete=jest.fn(async(id:string)=>{const i=mockTasks.findIndex(item=>item.id===id);if(i>=0)mockTasks.splice(i,1);mockListeners.forEach(listener=>listener());});
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>mockList(),subscribe:(listener:()=>void)=>{mockListeners.add(listener);return()=>mockListeners.delete(listener);},cacheStats:()=>mockCacheStats(),delete:(id:string)=>mockDelete(id),redownload:(id:string)=>mockRedownload(id),pause:jest.fn(),resume:jest.fn(),retry:jest.fn(),cancel:jest.fn(),getSettings:()=>mockGetSettings(),updateSettings:(value:typeof mockSettings)=>mockUpdateSettings(value)}}));
jest.mock('../src/core/storage',()=>({filterStore:{active:()=>null},mediaStore:{getMedia:(id:string)=>mockMediaLookup(id),history:()=>mockHistory.map(value=>({value}))}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadCachedForMedia:(media:{id:string})=>mockCached(media)}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const task=(id:string,mediaId:string,more:Partial<DownloadTask>={}):DownloadTask=>({id,taskKey:id,mediaId,sourceUrl:'https://example.test/video.m3u8',title:mediaId,status:'queued',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0,...more});
const tmdbFixture=(posterUrl=''):TmdbDetails=>({id:1,mediaType:'tv',title:'剧集',originalTitle:'',overview:'',posterUrl,backdropUrl:'',rating:0,seasons:[],cast:[],genres:[],releaseDate:'',level:'base'});
const value=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>child.props.children===label));
const navigation={navigate:jest.fn(),goBack:jest.fn()};
beforeEach(()=>{mockCacheStats.mockReset().mockImplementation(async()=>({totalBytes:3072,fileCount:3,taskCount:mockTasks.length}));mockList.mockReset().mockImplementation(()=>[...mockTasks]);jest.useFakeTimers();mockTasks.splice(0);mockHistory.splice(0);mockListeners.clear();mockDelete.mockClear();mockRedownload.mockClear();mockMediaLookup.mockReset();mockCached.mockReset().mockResolvedValue(undefined);mockGetSettings.mockReset().mockImplementation(()=>({...mockSettings}));mockUpdateSettings.mockReset().mockImplementation(value=>Object.assign(mockSettings,value));navigation.navigate.mockClear();mockSettings.concurrency=5;mockSettings.allowBackground=false;});
afterEach(()=>{jest.useRealTimers();});

test('下载管理按影片分组并打开对应集数，显示真实缓存统计',async()=>{mockTasks.push(task('1','剧集',{episodeNumber:1,status:'completed',totalBytes:100,downloadedBytes:100}),task('2','剧集',{episodeNumber:2,status:'failed'}),task('3','电影'));let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);jest.advanceTimersByTime(300);});await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(300);});expect(value(tree!)).toContain('3.0 KB');expect(value(tree!)).toContain('1 集失败');expect(button(tree!,'查看缓存 剧集')).toBeDefined();await ReactTestRenderer.act(async()=>{button(tree!,'查看缓存 剧集')!.props.onPress();});expect(navigation.navigate).toHaveBeenCalledWith('DownloadGroup',{mediaId:'剧集'});await ReactTestRenderer.act(async()=>tree!.unmount());});
test('缓存占用大于 1 GB 时仍按原应用显示 MB',async()=>{
 mockCacheStats.mockResolvedValue({totalBytes:1536*1024**2,fileCount:1,taskCount:1});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(300);});expect(value(tree)).toContain('1536.0 MB');
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('清空全部必须确认，保留操作不删除，确认后删除已列任务',async()=>{mockTasks.push(task('1','剧集'),task('2','电影'));let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'清空全部缓存')!.props.onPress();});expect(value(tree!)).toContain('清空全部缓存？');await ReactTestRenderer.act(async()=>{button(tree!,'取消')!.props.onPress();});expect(mockDelete).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{button(tree!,'清空全部缓存')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'确认清空')!.props.onPress();});expect(mockDelete.mock.calls.map(call=>call[0])).toEqual(['1','2']);expect(value(tree!)).toContain('还没有缓存任务');await ReactTestRenderer.act(async()=>tree!.unmount());});
test('清空中途失败会保留失败任务并提示，不影响其余任务',async()=>{mockTasks.push(task('1','剧集'),task('2','电影'));mockDelete.mockRejectedValueOnce(Error('disk error'));let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'清空全部缓存')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'确认清空')!.props.onPress();});expect(mockTasks.map(item=>item.id)).toEqual(['1']);expect(value(tree!)).toContain('1 个任务清理失败，请重试');await ReactTestRenderer.act(async()=>tree!.unmount());});
test('单集删除直接移除任务，失败状态显示友好错误',async()=>{mockTasks.push(task('1','剧集',{episodeNumber:1,status:'failed',errorMessage:'HTTP 403'}));let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadGroupScreen navigation={navigation as never} route={{key:'DownloadGroup',name:'DownloadGroup',params:{mediaId:'剧集'}}}/>);});expect(value(tree!)).toContain('服务器拒绝请求');await ReactTestRenderer.act(async()=>{button(tree!,'删除')!.props.onPress();});expect(mockDelete).toHaveBeenCalledWith('1');expect(value(tree!)).toContain('暂无下载任务');await ReactTestRenderer.act(async()=>tree!.unmount());});
test('取消任务恢复失败时展示原因并保留重试入口',async()=>{
 mockTasks.push(task('1','剧集',{status:'cancelled',errorMessage:'保存下载状态失败，请重试'}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadGroupScreen navigation={navigation as never} route={{key:'DownloadGroup',name:'DownloadGroup',params:{mediaId:'剧集'}}}/>);});
 expect(value(tree)).toContain('保存下载状态失败，请重试');expect(button(tree,'重试')).toBeDefined();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('下载设置弹层可取消或更新并发数，后台开关独立工作',async()=>{
 const measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,cb){if(typeof cb!=='function')return;if(this.props.testID==='download-settings-anchor')cb(300,180,60,44);else if(this.props.testID==='download-settings-root')cb(0,0,400,800);});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadSettingsScreen navigation={navigation as never} route={{key:'DownloadSettings',name:'DownloadSettings'}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'同时下载线程')!.props.onPress());expect(tree.root.findByProps({testID:'download-settings-menu'})).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree,'关闭线程选择')!.props.onPress());expect(mockUpdateSettings).not.toHaveBeenCalled();expect(tree.root.findAllByProps({testID:'download-settings-menu'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>button(tree,'同时下载线程')!.props.onPress());await ReactTestRenderer.act(async()=>{tree.root.findByProps({accessibilityRole:'radio',accessibilityLabel:'6 个任务'}).props.onPress();tree.root.findByType(Switch).props.onValueChange(true);});
 expect(mockSettings).toEqual({concurrency:6,allowBackground:true});expect(tree.root.findAllByProps({testID:'download-settings-menu'})).toHaveLength(0);await ReactTestRenderer.act(async()=>tree.unmount());measure.mockRestore();
});
test('线程选择菜单避开宿主胶囊并在小屏滚动至已选项',()=>{
 const layout=downloadMenuLayout({x:300,y:180,width:60,height:44},{width:400,height:350},10,{left:290,right:390,top:0,bottom:60});
 expect(layout.left).toBe(300);expect(layout.top).toBeGreaterThanOrEqual(68);expect(layout.top+layout.height).toBeLessThanOrEqual(342);expect(layout.scroll).toBeGreaterThan(0);
 const fallback=downloadMenuLayout({x:300,y:180,width:60,height:44},{width:400,height:800},5,null,72);expect(fallback.top).toBeGreaterThanOrEqual(72);expect(fallback.top+fallback.height).toBeLessThanOrEqual(792);
});
test('下载设置读取失败时不展示默认值，重试恢复；保存失败保持原设置并提示',async()=>{
 mockGetSettings.mockImplementationOnce(()=>{throw Error('disk error');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadSettingsScreen navigation={navigation as never} route={{key:'DownloadSettings',name:'DownloadSettings'}}/>);});
 expect(value(tree)).toContain('读取下载设置失败');expect(tree.root.findAllByType(Switch)).toHaveLength(0);expect(button(tree,'同时下载线程')).toBeUndefined();
 await ReactTestRenderer.act(async()=>button(tree,'重试读取')!.props.onPress());expect(tree.root.findByType(Switch).props.value).toBe(false);
 mockUpdateSettings.mockImplementationOnce(()=>{throw Error('disk full');});await ReactTestRenderer.act(async()=>tree.root.findByType(Switch).props.onValueChange(true));
 expect(value(tree)).toContain('更新下载设置失败');expect(tree.root.findByType(Switch).props.value).toBe(false);expect(mockSettings.allowBackground).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('缓存详情显示剧集剧照及已缓存剧集的观看进度',async()=>{
 mockTasks.push(task('1','剧集',{episodeId:'ep1',episodeNumber:1,seasonNumber:1,status:'completed',outputPath:'/cache/index.m3u8',totalBytes:100,downloadedBytes:100,posterUrl:'https://example.test/fallback.jpg'}));
 mockHistory.push({mediaId:'剧集',episodeId:'ep1',positionMs:30000,durationMs:120000,updatedAt:1,isHidden:false});
 mockCached.mockResolvedValue({posterUrl:'https://example.test/poster.jpg',backdropUrl:'',seasons:[{seasonNumber:1,posterUrl:'',episodes:[{episodeNumber:1,stillUrl:'https://example.test/still.jpg'}]}]} as TmdbDetails);
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadGroupScreen navigation={navigation as never} route={{key:'DownloadGroup',name:'DownloadGroup',params:{mediaId:'剧集'}}}/>);});
 expect(value(tree)).toContain('播放进度 25% · 0:30 / 2:00');expect(value(tree)).toContain('本地播放暂不可用');
 expect(tree.root.findAllByType(Image).some(image=>image.props.source.uri==='https://example.test/still.jpg')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('旧版 TS 缓存不计入已缓存，可从详情重新下载',async()=>{
 mockTasks.push(task('legacy','剧集',{status:'completed',outputPath:'/cache/final.ts'}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadGroupScreen navigation={navigation as never} route={{key:'DownloadGroup',name:'DownloadGroup',params:{mediaId:'剧集'}}}/>);});
 expect(value(tree)).toMatch(/0\s*\/\s*1\s*集已缓存/);expect(value(tree)).toContain('缓存格式已过期，请重新下载');
 await ReactTestRenderer.act(async()=>button(tree,'重新下载')!.props.onPress());expect(mockRedownload).toHaveBeenCalledWith('legacy');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

 test('缓存管理读取失败时隐藏空状态，重试后恢复任务列表',async()=>{
 mockTasks.push(task('1','剧集'));mockList.mockImplementationOnce(()=>{throw Error('读取失败');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});
 expect(value(tree)).toContain('读取失败');expect(value(tree)).not.toContain('还没有缓存任务');expect(value(tree)).not.toContain('0 集任务');
 await ReactTestRenderer.act(async()=>button(tree,'重试读取')!.props.onPress());
 expect(value(tree)).not.toContain('读取失败');expect(button(tree,'查看缓存 剧集')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
 });


test('下载进度持续变化时缓存占用仍周期更新，慢统计完成后合并补查',async()=>{
 let finish!:(value:{totalBytes:number;fileCount:number;taskCount:number})=>void;const pending=new Promise<{totalBytes:number;fileCount:number;taskCount:number}>(resolve=>{finish=resolve;});mockCacheStats.mockReturnValueOnce(pending).mockResolvedValueOnce({totalBytes:8192,fileCount:1,taskCount:1});
 mockTasks.push(task('1','剧集'));let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});
 for(let i=0;i<3;i++){await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(100);mockListeners.forEach(listener=>listener());});}expect(mockCacheStats).toHaveBeenCalledTimes(1);expect(value(tree)).toContain('计算中');
 await ReactTestRenderer.act(async()=>{finish({totalBytes:4096,fileCount:1,taskCount:1});await pending;});expect(value(tree)).toContain('4.0 KB');
 for(let i=0;i<3;i++){await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(100);mockListeners.forEach(listener=>listener());});}expect(mockCacheStats).toHaveBeenCalledTimes(2);expect(value(tree)).toContain('8.0 KB');
 await ReactTestRenderer.act(async()=>tree.unmount());
});


test('TMDB 缓存不可用时仍显示本地影片标题和海报',async()=>{
 mockTasks.push(task('1','剧集',{title:'旧标题',posterUrl:'https://example.test/old.jpg'}));mockMediaLookup.mockReturnValue({id:'剧集',title:'本地影片',posterUrl:'https://example.test/local.jpg',backdropUrl:''});mockCached.mockRejectedValue(Error('cache unavailable'));
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});
 expect(button(tree,'查看缓存 本地影片')).toBeDefined();expect(tree.root.findAllByType(Image).some(image=>image.props.source.uri==='https://example.test/local.jpg')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('离开下载页后未完成的统计不会继续触发查询',async()=>{
 let finish!:(value:{totalBytes:number;fileCount:number;taskCount:number})=>void;const pending=new Promise<{totalBytes:number;fileCount:number;taskCount:number}>(resolve=>{finish=resolve;});mockCacheStats.mockReturnValueOnce(pending);
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(300));
 await ReactTestRenderer.act(async()=>{mockListeners.forEach(listener=>listener());tree.unmount();});await ReactTestRenderer.act(async()=>{finish({totalBytes:0,fileCount:0,taskCount:0});await pending;jest.advanceTimersByTime(1000);});expect(mockCacheStats).toHaveBeenCalledTimes(1);
});

test('同一影片任务更新后刷新本地标题与 TMDB 海报，并合并高频事件',async()=>{
 mockTasks.push(task('1','剧集'));mockMediaLookup.mockReturnValue({id:'剧集',title:'旧标题',posterUrl:'https://example.test/old.jpg'});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});expect(button(tree,'查看缓存 旧标题')).toBeDefined();
 mockMediaLookup.mockReturnValue({id:'剧集',title:'新标题',posterUrl:'https://example.test/new.jpg'});mockCached.mockResolvedValue(tmdbFixture('https://example.test/tmdb.jpg'));mockCached.mockClear();
 for(let i=0;i<5;i++)await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(200);mockListeners.forEach(listener=>listener());});
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(200));expect(button(tree,'查看缓存 新标题')).toBeDefined();expect(tree.root.findAllByType(Image).some(image=>image.props.source.uri==='https://example.test/tmdb.jpg')).toBe(true);expect(mockCached.mock.calls.length).toBeLessThanOrEqual(2);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('旧影片资料延迟返回时不会覆盖已切换的下载分组',async()=>{
 let finishOld!:(value:TmdbDetails|undefined)=>void;const pending=new Promise<TmdbDetails|undefined>(resolve=>{finishOld=resolve;});mockTasks.push(task('1','旧影片'));mockMediaLookup.mockImplementation((id:string)=>({id,title:id,posterUrl:'',backdropUrl:''}));mockCached.mockImplementation(async media=>media.id==='旧影片'?pending:undefined);
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadsScreen navigation={navigation as never} route={{key:'Downloads',name:'Downloads'}}/>);});
 mockTasks.splice(0,mockTasks.length,task('2','新影片'));await ReactTestRenderer.act(async()=>mockListeners.forEach(listener=>listener()));expect(button(tree,'查看缓存 新影片')).toBeDefined();
 await ReactTestRenderer.act(async()=>{finishOld(tmdbFixture('https://example.test/stale.jpg'));await pending;});expect(button(tree,'查看缓存 新影片')).toBeDefined();expect(tree.root.findAllByType(Image).some(image=>image.props.source.uri==='https://example.test/stale.jpg')).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('缓存详情任务更新后刷新同一集的剧照',async()=>{
 mockTasks.push(task('1','剧集',{episodeId:'ep1',episodeNumber:1,seasonNumber:1,status:'completed',outputPath:'/cache/index.m3u8'}));
 const details=(url:string):TmdbDetails=>({...tmdbFixture(),seasons:[{id:1,seasonNumber:1,name:'第一季',overview:'',posterUrl:'',episodes:[{id:1,seasonNumber:1,episodeNumber:1,name:'第一集',overview:'',stillUrl:url,rating:0}]}]});
 mockCached.mockResolvedValue(details('https://example.test/old-still.jpg'));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadGroupScreen navigation={navigation as never} route={{key:'DownloadGroup',name:'DownloadGroup',params:{mediaId:'剧集'}}}/>);});expect(tree.root.findAllByType(Image).some(image=>image.props.source.uri==='https://example.test/old-still.jpg')).toBe(true);
 mockCached.mockResolvedValue(details('https://example.test/new-still.jpg'));await ReactTestRenderer.act(async()=>mockListeners.forEach(listener=>listener()));await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(1000));
 expect(tree.root.findAllByType(Image).some(image=>image.props.source.uri==='https://example.test/new-still.jpg')).toBe(true);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('Android 下载详情以任务 ID 打开缓存，地址变化时保留原分集标识',async()=>{
 const platform=jest.replaceProperty(require('react-native').Platform,'OS','android');
 mockTasks.push(task('1','剧集',{episodeId:'ep1',episodeNumber:1,status:'completed',outputPath:'/cache/index.m3u8'}));
 mockMediaLookup.mockReturnValue({id:'剧集',title:'片名',playbackOptions:[],sourceId:'s'});
 let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadGroupScreen navigation={navigation as never} route={{key:'DownloadGroup',name:'DownloadGroup',params:{mediaId:'剧集'}}}/>);});
  await ReactTestRenderer.act(async()=>button(tree,'播放缓存')!.props.onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({localTaskId:'1',option:expect.objectContaining({id:'ep1'})}));
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());platform.restore();}
});
