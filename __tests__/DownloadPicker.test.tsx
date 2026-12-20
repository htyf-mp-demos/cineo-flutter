import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,FlatList,PanResponder,Text,View} from 'react-native';
import {DetailsScreen} from '../src/ui/CatalogScreens';
import {DownloadPicker} from '../src/ui/Downloads';
import {Catalog} from '../src/core/catalog';
import {demoMedia} from '../src/core/demo';
import {filterStore} from '../src/core/storage';
import type {DownloadRequest,DownloadTask} from '../src/core/downloadManager';
import type {Episode,Media,PlaybackOption} from '../src/core/macCms';

const mockTasks:DownloadTask[]=[],mockListeners=new Set<()=>void>();
const mockList=jest.fn(()=>[...mockTasks]);
const mockEnqueue=jest.fn((request:DownloadRequest)=>{const task={...request,id:`task-${mockTasks.length}`,taskKey:request.sourceUrl,status:'queued',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0} as DownloadTask;mockTasks.push(task);mockListeners.forEach(listener=>listener());return task;});
const mockChange=jest.fn((id:string,status:DownloadTask['status'])=>{const task=mockTasks.find(item=>item.id===id);if(task)task.status=status;mockListeners.forEach(listener=>listener());});
jest.mock('react-native-mmkv',()=>({createMMKV:()=>{const data=new Map<string,string>();return {getString:(key:string)=>data.get(key),set:(key:string,value:string)=>data.set(key,value)};}}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/hub',()=>({hubSession:null}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadPreviewForMedia:async()=>undefined}}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>mockList(),subscribe:(listener:()=>void)=>{mockListeners.add(listener);return()=>mockListeners.delete(listener);},enqueue:(request:DownloadRequest)=>mockEnqueue(request),pause:(id:string)=>mockChange(id,'paused'),resume:(id:string)=>mockChange(id,'queued'),retry:(id:string)=>mockChange(id,'queued'),cancel:(id:string)=>mockChange(id,'cancelled')}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

const option=(id:string,line:string):PlaybackOption=>({id:`option-${id}`,sourceId:'site',label:`${line} ${id}`,quality:line,url:`https://example.test/${id}.m3u8`,isHls:true});
const episode=(id:string,line:string,season:number,number:number):Episode=>({id:`episode-${id}`,title:id,season,number,playbackOption:option(id,line)});
const episodes=[episode('a1','线路 A',1,1),episode('a2','线路 A',1,2),episode('a3','线路 A',2,1),episode('b1','线路 B',1,1)];
const media:Media={...demoMedia[1],id:'show',sourceId:'site',title:'测试剧集',episodes,playbackOptions:episodes.map(item=>item.playbackOption!)};
const text=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>child.props.children===label));
beforeEach(()=>{mockTasks.length=0;mockListeners.clear();mockEnqueue.mockClear();mockChange.mockClear();mockList.mockReset().mockImplementation(()=>[...mockTasks]);});

test('下载面板的下拉关闭不干扰列表滚动或创建任务',async()=>{
 const configs:Array<Parameters<typeof PanResponder.create>[0]>=[],create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{configs.push(config);return create(config);});
 const animation={start:(callback?:(result:{finished:boolean})=>void)=>callback?.({finished:true}),stop:jest.fn(),reset:jest.fn()};const timing=jest.spyOn(Animated,'timing').mockReturnValue(animation),spring=jest.spyOn(Animated,'spring').mockReturnValue(animation);
 const close=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={media} episodes={episodes} onClose={close}/>);});
 const [sheet,handle]=configs,event={} as never,gesture=(dx:number,dy:number,vy=0)=>({dx,dy,vy} as never);tree.root.findAllByProps({testID:'download-picker-sheet'})[0].props.onLayout({nativeEvent:{layout:{height:300}}});
 tree.root.findByType(FlatList).props.onScroll({nativeEvent:{contentOffset:{y:60}}});expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);expect(handle.onMoveShouldSetPanResponder!(event,gesture(0,30))).toBe(true);
 tree.root.findByType(FlatList).props.onScroll({nativeEvent:{contentOffset:{y:0}}});expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(true);expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(40,20))).toBe(false);
 await ReactTestRenderer.act(async()=>{sheet.onPanResponderRelease!(event,gesture(0,30));});expect(spring).toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{handle.onPanResponderRelease!(event,gesture(0,160));});expect(close).toHaveBeenCalledTimes(1);expect(mockEnqueue).not.toHaveBeenCalled();expect(mockChange).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();spring.mockRestore();
});

test('选中线路和季后全部加入只提交对应剧集，并保留剧集与季标识',async()=>{
 const measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,cb){if(typeof cb!=='function')return;if(this.props.testID==='season-anchor')cb(20,300,360,60);else if(this.props.testID==='details-root')cb(0,0,400,800);});const detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(media);let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 await ReactTestRenderer.act(async()=>{button(tree!,'选择季数')!.props.onPress();});expect(button(tree!,'第 2 季')).toBeDefined();await ReactTestRenderer.act(async()=>{button(tree!,'关闭季数选择')!.props.onPress();});expect(button(tree!,'第 2 季')).toBeUndefined();await ReactTestRenderer.act(async()=>{button(tree!,'选择季数')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'第 2 季')!.props.onPress();});expect(button(tree!,'第 2 季')).toBeUndefined();await ReactTestRenderer.act(async()=>{button(tree!,'缓存下载')!.props.onPress();});expect(text(tree!)).toMatch(/1\s+集可缓存/);expect(text(tree!)).toContain('a3');expect(text(tree!)).not.toContain('a1');expect(text(tree!)).not.toContain('b1');await ReactTestRenderer.act(async()=>{button(tree!,'全部加入')!.props.onPress();});expect(mockEnqueue).toHaveBeenCalledTimes(1);expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({episodeId:'episode-a3',seasonNumber:2,episodeNumber:1,sourceUrl:'https://example.test/a3.m3u8'}));
 await ReactTestRenderer.act(async()=>{button(tree!,'关闭')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'线路 B')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'缓存下载')!.props.onPress();});expect(text(tree!)).toContain('b1');expect(text(tree!)).not.toContain('a3');await ReactTestRenderer.act(async()=>{button(tree!,'全部加入')!.props.onPress();});expect(mockEnqueue).toHaveBeenLastCalledWith(expect.objectContaining({episodeId:'episode-b1',seasonNumber:1}));await ReactTestRenderer.act(async()=>tree!.unmount());detail.mockRestore();measure.mockRestore();
});
test('切换线路后迟到的季数定位结果不会重新打开旧菜单',async()=>{
 let pending:((x:number,y:number,width:number,height:number)=>void)|undefined;
 const measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,cb){if(typeof cb!=='function')return;if(this.props.testID==='season-anchor')pending=(x,y,width,height)=>cb(x,y,width,height);else if(this.props.testID==='details-root')cb(0,0,400,800);});
 const detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(media);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'选择季数')!.props.onPress());expect(pending).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree,'线路 B')!.props.onPress());
 await ReactTestRenderer.act(async()=>pending!(20,300,360,60));expect(button(tree,'第 2 季')).toBeUndefined();
 await ReactTestRenderer.act(async()=>tree.unmount());measure.mockRestore();detail.mockRestore();
});
test('没有独立线路列表时仍显示剧集自带的播放项，并可按季下载',async()=>{
 const selected=[episode('only1','A',1,1),episode('only2','B',2,1)],snapshot:Media={...media,id:'episode-only',playbackOptions:[],episodes:selected};
 const detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(snapshot),measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,cb){if(typeof cb!=='function')return;if(this.props.testID==='season-anchor')cb(20,300,360,60);else if(this.props.testID==='details-root')cb(0,0,400,800);});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Details',name:'Details',params:{media:snapshot}}}/>);});
 expect(button(tree,'选择季数')).toBeDefined();expect(button(tree,'播放第 1 集')).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree,'选择季数')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'第 2 季')!.props.onPress());
 await ReactTestRenderer.act(async()=>button(tree,'缓存下载')!.props.onPress());expect(text(tree)).toContain('only2');expect(text(tree)).not.toContain('only1');
 await ReactTestRenderer.act(async()=>button(tree,'全部加入')!.props.onPress());expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({episodeId:'episode-only2',seasonNumber:2,sourceUrl:'https://example.test/only2.m3u8'}));
 await ReactTestRenderer.act(async()=>tree.unmount());detail.mockRestore();measure.mockRestore();
});
test('已有任务可在下载弹层暂停、继续、取消和重试',async()=>{
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={media} episodes={[episodes[0]]} onClose={jest.fn()}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'全部加入')!.props.onPress();});expect(text(tree!)).toContain('等待中');await ReactTestRenderer.act(async()=>{button(tree!,'暂停')!.props.onPress();});expect(text(tree!)).toContain('已暂停');await ReactTestRenderer.act(async()=>{button(tree!,'继续')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'取消')!.props.onPress();});expect(text(tree!)).toContain('已取消');await ReactTestRenderer.act(async()=>{button(tree!,'重试')!.props.onPress();});expect(mockChange.mock.calls.map(call=>call[1])).toEqual(['paused','queued','cancelled','queued']);await ReactTestRenderer.act(async()=>tree!.unmount());
});
test('下载面板按源页面显示失败原因并保留重试入口',async()=>{
 mockTasks.push({id:'existing',taskKey:'existing',mediaId:media.id,sourceUrl:'https://example.test/a1.m3u8',episodeId:episodes[0].id,status:'failed',errorMessage:'片段 HTTP 403',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={media} episodes={[episodes[0]]} onClose={jest.fn()}/>);});expect(text(tree)).toContain('服务器拒绝了片段请求，请重试或更换线路');expect(button(tree,'重试')).toBeDefined();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('批量加入部分失败时保留成功任务并提示失败数量',async()=>{
 mockEnqueue.mockImplementationOnce(()=>{throw Error('disk full');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={media} episodes={episodes.slice(0,2)} onClose={jest.fn()}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'全部加入')!.props.onPress());
 expect(mockEnqueue).toHaveBeenCalledTimes(2);expect(mockTasks.map(task=>task.episodeId)).toEqual(['episode-a2']);expect(text(tree)).toContain('1 个任务加入失败，请重试');
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('电影只展示一个任务，使用第一个可用 HLS 地址',async()=>{const film={...demoMedia[0],playbackOptions:[option('film1','A'),option('film2','B')]};let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={film} episodes={[]} onClose={jest.fn()}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'加入下载')!.props.onPress();});expect(mockEnqueue).toHaveBeenCalledTimes(1);expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({sourceUrl:'https://example.test/film1.m3u8',episodeId:undefined}));await ReactTestRenderer.act(async()=>tree!.unmount());});
test('电影缓存保留首个来源剧集的季数，但不作为分集任务',async()=>{
 const film={...demoMedia[0],playbackOptions:[option('film1','A')]},first=episode('film1','A',2,1);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={film} episodes={[first]} onClose={jest.fn()}/>);});await ReactTestRenderer.act(async()=>button(tree,'加入下载')!.props.onPress());
 expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({sourceUrl:'https://example.test/film1.m3u8',seasonNumber:2,episodeId:undefined,episodeNumber:undefined}));await ReactTestRenderer.act(async()=>tree.unmount());
});
test('电影详情打开缓存时不传入来源剧集，不给电影任务添加季数',async()=>{
 const first=episode('film1','A',2,1),film:Media={...demoMedia[0],id:'site:film',sourceId:'site',playbackOptions:[first.playbackOption!],episodes:[first]};const detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(film);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Details',name:'Details',params:{media:film}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'缓存下载')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'加入下载')!.props.onPress());
 expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({mediaId:film.id,seasonNumber:undefined,episodeId:undefined,episodeNumber:undefined}));await ReactTestRenderer.act(async()=>tree.unmount());detail.mockRestore();
});
test('启用过滤规则时下载任务使用未二次编码的代理地址',async()=>{
 const filter=jest.spyOn(filterStore,'active').mockReturnValue({id:'filter',name:'测试',enabled:true,template:'https://proxy.example.test/?url=${YOUR_M3U8_URL}'});
 const film={...demoMedia[0],playbackOptions:[{...option('signed','A'),url:'https://example.test/video.m3u8?token=a%2Fb&quality=hd'}]};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={film} episodes={[]} onClose={jest.fn()}/>);});await ReactTestRenderer.act(async()=>button(tree,'加入下载')!.props.onPress());
 expect(mockEnqueue).toHaveBeenCalledWith(expect.objectContaining({sourceUrl:'https://proxy.example.test/?url=https://example.test/video.m3u8?token=a%2Fb&quality=hd'}));await ReactTestRenderer.act(async()=>tree.unmount());filter.mockRestore();
});

 test('下载任务读取失败时可重试，恢复后显示真实任务并清除错误',async()=>{
 mockTasks.push({id:'existing',taskKey:'existing',mediaId:media.id,sourceUrl:'https://example.test/a1.m3u8',episodeId:episodes[0].id,status:'paused',createdAt:0,updatedAt:0,totalSegments:0,completedSegments:0,totalBytes:0,downloadedBytes:0});
 mockList.mockImplementationOnce(()=>{throw Error('读取失败');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DownloadPicker media={media} episodes={[episodes[0]]} onClose={jest.fn()}/>);});
 expect(text(tree)).toContain('读取失败');expect(text(tree)).not.toContain('未加入');expect(button(tree,'全部加入')).toBeUndefined();
 await ReactTestRenderer.act(async()=>button(tree,'重试读取')!.props.onPress());
 expect(text(tree)).not.toContain('读取失败');expect(text(tree)).toContain('已暂停');expect(button(tree,'继续')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
 });
