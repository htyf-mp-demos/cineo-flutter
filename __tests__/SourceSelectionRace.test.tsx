import React from 'react';import ReactTestRenderer from 'react-test-renderer';import {Text} from 'react-native';
import {DetailsScreen,PlayerView} from '../src/ui/CatalogScreens';import {demoMedia} from '../src/core/demo';import type {Media} from '../src/core/macCms';
const mockDetail=jest.fn(),mockSavePreference=jest.fn(),mockMerge=jest.fn(),mockReplace=jest.fn(),mockSaveProgress=jest.fn(),mockSetFavorite=jest.fn();let mockEmptyCandidate=false;
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({detail:(...args:unknown[])=>mockDetail(...args)}))}));
jest.mock('../src/ui/SourcePicker',()=>({SourcePicker:({onSelect}:{onSelect:(media:Media)=>void})=>{const React=require('react'),{Pressable,Text}=require('react-native');return React.createElement(React.Fragment,null,...['a','b','c'].map(id=>React.createElement(Pressable,{key:id,accessibilityRole:'button',accessibilityLabel:`选择 ${id}`,onPress:()=>onSelect({...mockBase,id,sourceId:id,sourceName:id,remoteId:id,...(mockEmptyCandidate?{playbackOptions:[]}:null)})},React.createElement(Text,null,`选择 ${id}`))));}}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>['a','b','c'].map(id=>({id,name:id,type:'macCmsApi',enabled:true,baseUrl:`https://${id}.example`}))},sourcePreferences:{get:()=>undefined,save:(...args:unknown[])=>mockSavePreference(...args)},mediaStore:{history:()=>[],isFavorite:()=>false,setFavorite:(...args:unknown[])=>mockSetFavorite(...args),mergeHistory:(...args:unknown[])=>mockMerge(...args),saveProgress:(...args:unknown[])=>mockSaveProgress(...args)},filterStore:{active:()=>undefined}}));
jest.mock('../src/platform/hub',()=>({hubSession:null}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadPreviewForMedia:async()=>undefined}}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('react-native-video',()=>({__esModule:true,default:'VideoMock'}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const option={id:'a:ep',sourceId:'a',label:'线路 · 第1集',url:'https://a.example/1.m3u8',quality:'线路',isHls:true};
const mockBase={...demoMedia[0],id:'a',sourceId:'a',sourceName:'a',remoteId:'a',title:'原影片',playbackOptions:[option]} as Media;
const selected=(id:string)=>({...mockBase,id,sourceId:id,sourceName:id,remoteId:id,title:`${id} 影片`,playbackOptions:[{...option,id:`${id}:ep`,sourceId:id,url:`https://${id}.example/1.m3u8`}]});
const deferred=()=>{let resolve:(value:Media)=>void=()=>{};const promise=new Promise<Media>(done=>{resolve=done;});return {promise,resolve};};
const navigation={goBack:jest.fn(),navigate:jest.fn(),replace:mockReplace};
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>[text.props.children].flat(Infinity).join('').includes(label)));
const values=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat().join(' ');
beforeEach(()=>{mockEmptyCandidate=false;mockDetail.mockReset();mockSavePreference.mockClear();mockMerge.mockClear();mockReplace.mockClear();mockSaveProgress.mockClear();mockSetFavorite.mockClear();});
test.each(['空结果','请求失败'])('详情切源%s时回退搜索快照并保存来源',async(failure)=>{
 mockDetail.mockImplementation((item:Media)=>item.id==='b'?(failure==='空结果'?Promise.resolve(null):Promise.reject(Error('offline'))):Promise.resolve(mockBase));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());
 expect(tree.root.findByProps({accessibilityLabel:'当前资源站'}).findAllByType(Text).some(node=>node.props.children==='b')).toBe(true);expect(mockMerge).toHaveBeenCalledWith(expect.objectContaining({id:'b',sourceId:'b'}));expect(mockSavePreference).toHaveBeenCalledWith(mockBase,expect.objectContaining({id:'b'}));
 if(failure==='请求失败')expect(values(tree)).toContain('详情加载失败，请检查视频源连通性');
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('详情切源失败提示与成功提示依次显示并自动消失',async()=>{
 jest.useFakeTimers();mockDetail.mockImplementation((item:Media)=>item.id==='b'?Promise.reject(Error('offline')):Promise.resolve(mockBase));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());
 expect(values(tree)).toContain('详情加载失败，请检查视频源连通性');expect(values(tree)).not.toContain('已切换到b');
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(values(tree)).not.toContain('详情加载失败，请检查视频源连通性');expect(values(tree)).toContain('已切换到b');
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(values(tree)).not.toContain('已切换到b');await ReactTestRenderer.act(async()=>tree.unmount());jest.useRealTimers();
});
test.each(['空结果','请求失败'])('播放器切源%s时使用搜索快照和切换时的位置',async(failure)=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockDetail.mockImplementation(()=>failure==='空结果'?Promise.resolve(null):Promise.reject(Error('offline')));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});
 const video=()=>tree.root.findByType('VideoMock' as never);
 await ReactTestRenderer.act(async()=>{video().props.onLoad({duration:100});video().props.onProgress({currentTime:20});button(tree,'搜索其他播放源')!.props.onPress();});
 await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());expect(mockMerge).toHaveBeenCalledWith(expect.objectContaining({id:'b'}));expect(mockSavePreference).toHaveBeenCalledWith(mockBase,expect.objectContaining({id:'b'}));expect(mockReplace).toHaveBeenCalledWith('Player',expect.objectContaining({media:expect.objectContaining({id:'b'}),initialPositionMs:20000,sourceSwitch:{name:'b',detailFailed:failure==='请求失败'}}));
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});
test('播放器接收切源反馈后按顺序展示，不因浮窗恢复重复提示',async()=>{
 jest.useFakeTimers();const playerRoute={key:'Player',name:'Player' as const,params:{media:mockBase,option,sourceSwitch:{name:'备用站',detailFailed:true}}};let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(mini:boolean)=><PlayerView navigation={navigation as never} route={playerRoute} mini={mini}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(false));});expect(values(tree)).toContain('详情加载失败，请检查视频源连通性');expect(values(tree)).not.toContain('已切换到备用站');
 await ReactTestRenderer.act(async()=>tree.root.findByType('VideoMock' as never).props.onLoad({duration:100}));expect(values(tree)).not.toContain('已切换到备用站');
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(values(tree)).toContain('已切换到备用站');
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(values(tree)).not.toContain('已切换到备用站');
 await ReactTestRenderer.act(async()=>tree.update(render(true)));await ReactTestRenderer.act(async()=>tree.update(render(false)));expect(values(tree)).not.toContain('已切换到备用站');await ReactTestRenderer.act(async()=>tree.unmount());jest.useRealTimers();
});
test('首页续播使用快照时在播放器提示详情加载失败，浮窗恢复不重复提示',async()=>{
 jest.useFakeTimers();const route={key:'Player',name:'Player' as const,params:{media:mockBase,option,resumeDetailFailed:true}};let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(mini:boolean)=><PlayerView navigation={navigation as never} route={route} mini={mini}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(false));});expect(values(tree)).toContain('详情加载失败，请检查视频源连通性');expect(values(tree)).not.toContain('已切换到');
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(values(tree)).not.toContain('详情加载失败，请检查视频源连通性');
 await ReactTestRenderer.act(async()=>tree.update(render(true)));await ReactTestRenderer.act(async()=>tree.update(render(false)));expect(values(tree)).not.toContain('详情加载失败，请检查视频源连通性');await ReactTestRenderer.act(async()=>tree.unmount());jest.useRealTimers();
});
test('切源后的播放器初始化失败时仍按原版显示切换提示',async()=>{
 jest.useFakeTimers();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option,sourceSwitch:{name:'备用站',detailFailed:false}}}}/>);});
 expect(values(tree)).not.toContain('已切换到备用站');await ReactTestRenderer.act(async()=>tree.root.findByType('VideoMock' as never).props.onError({}));
 expect(values(tree)).toContain('此播放地址暂时无法播放');expect(values(tree)).toContain('已切换到备用站');await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(values(tree)).not.toContain('已切换到备用站');await ReactTestRenderer.act(async()=>tree.unmount());jest.useRealTimers();
});
test('播放器回退的候选没有播放地址时保留原播放并显示提示',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockEmptyCandidate=true;mockDetail.mockResolvedValue(null);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});
 const video=()=>tree.root.findByType('VideoMock' as never);await ReactTestRenderer.act(async()=>{video().props.onLoad({duration:100});video().props.onProgress({currentTime:20});button(tree,'搜索其他播放源')!.props.onPress();});
 await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());expect(mockMerge).toHaveBeenCalledWith(expect.objectContaining({id:'b',playbackOptions:[]}));expect(mockSavePreference).toHaveBeenCalledWith(mockBase,expect.objectContaining({id:'b'}));expect(mockReplace).not.toHaveBeenCalled();expect(values(tree)).toContain('该资源站暂无可播放剧集');
 await ReactTestRenderer.act(async()=>{video().props.onProgress({currentTime:35});button(tree,'暂停')!.props.onPress();});expect(mockSaveProgress).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:35000}),mockBase);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});
test('初始详情未完成时保存切源结果失败会重新加载原详情',async()=>{
 const initial=deferred();let initialRequests=0;mockDetail.mockImplementation((item:Media)=>item.id==='b'?Promise.resolve(selected('b')):++initialRequests===1?initial.promise:Promise.resolve({...mockBase,title:'原来源已加载'}));mockMerge.mockImplementationOnce(()=>{throw Error('storage');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());
 expect(initialRequests).toBe(2);expect(values(tree)).toContain('原来源已加载');expect(values(tree)).toContain('切换资源站失败');expect(mockSavePreference).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{initial.resolve({...mockBase,title:'迟到的原详情'});await initial.promise;});expect(values(tree)).not.toContain('迟到的原详情');await ReactTestRenderer.act(async()=>tree.unmount());
});
test('已切到其他来源后，旧的详情请求失败不会提示或写入旧快照',async()=>{
 let reject!:(error:Error)=>void;const pending=new Promise<Media>((_resolve,fail)=>{reject=fail;});mockDetail.mockImplementation((item:Media)=>item.id==='b'?pending:Promise.resolve(item.id==='c'?selected('c'):mockBase));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 c')!.props.onPress());
 await ReactTestRenderer.act(async()=>{reject(Error('offline'));await pending.catch(()=>{});});expect(values(tree)).toContain('c 影片');expect(values(tree)).not.toContain('详情加载失败');expect(mockMerge).toHaveBeenCalledTimes(1);expect(mockSavePreference).toHaveBeenCalledTimes(1);expect(mockSavePreference).toHaveBeenCalledWith(mockBase,expect.objectContaining({id:'c'}));await ReactTestRenderer.act(async()=>tree.unmount());
});
test('初始详情迟到不会覆盖用户选定的来源',async()=>{const initial=deferred();mockDetail.mockImplementation((item:Media)=>item.id==='a'?initial.promise:Promise.resolve(selected(item.id)));let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 b')!.props.onPress();});expect(values(tree!)).toContain('b 影片');
 await ReactTestRenderer.act(async()=>{initial.resolve({...mockBase,title:'迟到的原影片'});await Promise.resolve();});expect(values(tree!)).toContain('b 影片');expect(values(tree!)).not.toContain('迟到的原影片');expect(mockSavePreference).toHaveBeenCalledTimes(1);await ReactTestRenderer.act(async()=>{tree!.unmount();});});
test('两次切换逆序完成时只保存最后选中的来源',async()=>{const first=deferred();mockDetail.mockImplementation((item:Media)=>item.id==='b'?first.promise:Promise.resolve(item.id==='c'?selected('c'):mockBase));let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 b')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 c')!.props.onPress();});await ReactTestRenderer.act(async()=>{first.resolve(selected('b'));await Promise.resolve();});expect(values(tree!)).toContain('c 影片');expect(values(tree!)).not.toContain('b 影片');expect(mockSavePreference).toHaveBeenCalledTimes(1);expect(mockSavePreference).toHaveBeenCalledWith(mockBase,expect.objectContaining({id:'c'}));expect(mockMerge).toHaveBeenCalledTimes(1);await ReactTestRenderer.act(async()=>{tree!.unmount();});});
test('播放器切源请求逆序完成时只跳转最后选择的来源',async()=>{jest.useFakeTimers();const first=deferred();mockDetail.mockImplementation((item:Media)=>item.id==='b'?first.promise:Promise.resolve(selected(item.id)));let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});
 await ReactTestRenderer.act(async()=>{tree!.root.findByType('VideoMock' as never).props.onLoad({duration:100});});await ReactTestRenderer.act(async()=>{button(tree!,'搜索其他播放源')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 b')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'搜索其他播放源')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 c')!.props.onPress();});await ReactTestRenderer.act(async()=>{first.resolve(selected('b'));await Promise.resolve();});expect(mockReplace).toHaveBeenCalledTimes(1);expect(mockReplace).toHaveBeenCalledWith('Player',expect.objectContaining({media:expect.objectContaining({id:'c'})}));expect(mockSavePreference).toHaveBeenCalledTimes(1);await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();});

test('重新选择当前来源会取消尚未完成的切换',async()=>{const pending=deferred();mockDetail.mockImplementation((item:Media)=>item.id==='b'?pending.promise:Promise.resolve(mockBase));let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 b')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 a')!.props.onPress();});await ReactTestRenderer.act(async()=>{pending.resolve(selected('b'));await Promise.resolve();});expect(values(tree!)).toContain('原影片');expect(values(tree!)).not.toContain('b 影片');expect(mockSavePreference).not.toHaveBeenCalled();expect(mockMerge).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{tree!.unmount();});});
test('离开播放器后迟到的切源结果不能跳转或保存偏好',async()=>{jest.useFakeTimers();const pending=deferred();mockDetail.mockReturnValue(pending.promise);let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});await ReactTestRenderer.act(async()=>{tree!.root.findByType('VideoMock' as never).props.onLoad({duration:100});});await ReactTestRenderer.act(async()=>{button(tree!,'搜索其他播放源')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 b')!.props.onPress();});await ReactTestRenderer.act(async()=>{tree!.unmount();});await ReactTestRenderer.act(async()=>{pending.resolve(selected('b'));await Promise.resolve();});jest.runOnlyPendingTimers();expect(mockReplace).not.toHaveBeenCalled();expect(mockSavePreference).not.toHaveBeenCalled();expect(mockMerge).not.toHaveBeenCalled();jest.useRealTimers();});
test('初始详情和切源都未完成时取消切换会重新加载原来源',async()=>{const original=deferred(),other=deferred();let aCalls=0;mockDetail.mockImplementation((item:Media)=>item.id==='a'?(++aCalls===1?original.promise:Promise.resolve({...mockBase,title:'已恢复的原影片'})):other.promise);let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 b')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'当前资源站')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'选择 a')!.props.onPress();});expect(aCalls).toBe(2);expect(values(tree!)).toContain('已恢复的原影片');await ReactTestRenderer.act(async()=>{original.resolve({...mockBase,title:'旧详情'});other.resolve(selected('b'));await Promise.resolve();});expect(values(tree!)).toContain('已恢复的原影片');expect(values(tree!)).not.toContain('旧详情');expect(mockSavePreference).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{tree!.unmount();});});

test('切源先保存当时进度，慢速加载期间视频继续播放也沿用发起切换的位置',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);const pending=deferred();mockDetail.mockReturnValue(pending.promise);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});
 const video=()=>tree.root.findByType('VideoMock' as never);await ReactTestRenderer.act(async()=>{video().props.onLoad({duration:100});video().props.onProgress({currentTime:20});});
 await ReactTestRenderer.act(async()=>button(tree,'搜索其他播放源')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());
 expect(mockSaveProgress).toHaveBeenCalledWith(expect.objectContaining({positionMs:20000}),mockBase);
 await ReactTestRenderer.act(async()=>video().props.onProgress({currentTime:40}));
 await ReactTestRenderer.act(async()=>{pending.resolve(selected('b'));await pending.promise;});
 expect(mockReplace).toHaveBeenCalledWith('Player',expect.objectContaining({media:expect.objectContaining({id:'b'}),initialPositionMs:20000}));
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('切源加载期间收藏原影片，迟到的来源结果不覆盖当前收藏选择',async()=>{
 const pending=deferred();mockDetail.mockImplementation((item:Media)=>item.id==='b'?pending.promise:Promise.resolve(mockBase));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'收藏'}).props.onPress());expect(mockSetFavorite).toHaveBeenCalledWith(mockBase,true);
 await ReactTestRenderer.act(async()=>{pending.resolve(selected('b'));await pending.promise;});expect(values(tree)).toContain('b 影片');expect(tree.root.findByProps({accessibilityLabel:'取消收藏'})).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'取消收藏'}).props.onPress());expect(mockSetFavorite).toHaveBeenLastCalledWith(expect.objectContaining({id:'b'}),false);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('初始详情加载期间用户收藏后，迟到的详情结果不重置收藏状态',async()=>{
 const pending=deferred();mockDetail.mockReturnValue(pending.promise);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'收藏'}).props.onPress());
 await ReactTestRenderer.act(async()=>{pending.resolve(selected('b'));await pending.promise;});expect(tree.root.findByProps({accessibilityLabel:'取消收藏'})).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('切源完成但旧播放器尚未卸载时，迟到事件不会复活原来源历史',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockDetail.mockResolvedValue(selected('b'));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});
 const video=()=>tree.root.findByType('VideoMock' as never);
 await ReactTestRenderer.act(async()=>{video().props.onLoad({duration:100});video().props.onProgress({currentTime:20});button(tree,'搜索其他播放源')!.props.onPress();});
 await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());expect(mockMerge).toHaveBeenCalledTimes(1);expect(mockReplace).toHaveBeenCalledTimes(1);mockSaveProgress.mockClear();
 await ReactTestRenderer.act(async()=>{video().props.onProgress({currentTime:50});video().props.onEnd();video().props.onPlaybackStateChanged({isPlaying:false,isSeeking:false});});
 expect(mockSaveProgress).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});expect(mockSaveProgress).not.toHaveBeenCalled();jest.useRealTimers();
});

test('切源导航失败时旧播放器可继续保存进度',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockDetail.mockResolvedValue(selected('b'));mockReplace.mockImplementationOnce(()=>{throw Error('navigation failed');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:mockBase,option}}}/>);});
 const video=()=>tree.root.findByType('VideoMock' as never);
 await ReactTestRenderer.act(async()=>{video().props.onLoad({duration:100});video().props.onProgress({currentTime:20});button(tree,'搜索其他播放源')!.props.onPress();});
 await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());expect(values(tree)).toContain('切换资源站失败');
 await ReactTestRenderer.act(async()=>{video().props.onProgress({currentTime:35});button(tree,'暂停')!.props.onPress();});
 expect(mockSaveProgress).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:35000}),mockBase);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('详情请求超时后可在原页重试，成功后显示线路并清除错误',async()=>{
 mockDetail.mockRejectedValueOnce(Error('请求超时')).mockResolvedValueOnce({...mockBase,title:'重新加载成功'});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 expect(values(tree)).toContain('请求超时');expect(button(tree,'重试加载详情')).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree,'重试加载详情')!.props.onPress());
 expect(values(tree)).toContain('重新加载成功');expect(values(tree)).not.toContain('请求超时');expect(button(tree,'重试加载详情')).toBeUndefined();expect(button(tree,'播放来源 线路')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('详情不存在时可重试，连点不会重复请求',async()=>{
 const pending=deferred();mockDetail.mockResolvedValueOnce(null).mockReturnValueOnce(pending.promise);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 expect(values(tree)).toContain('未找到影片详情');const retry=button(tree,'重试加载详情')!;
 await ReactTestRenderer.act(async()=>{retry.props.onPress();retry.props.onPress();});expect(mockDetail).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>{pending.resolve({...mockBase,title:'重试结果'});await pending.promise;});expect(values(tree)).toContain('重试结果');expect(button(tree,'重试加载详情')).toBeUndefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('重试详情时切换来源，迟到的重试结果不能覆盖已选来源',async()=>{
 const pending=deferred();mockDetail.mockImplementation((item:Media)=>item.id==='a'?(mockDetail.mock.calls.filter(call=>(call[0] as Media).id==='a').length===1?Promise.reject(Error('请求超时')):pending.promise):Promise.resolve(selected(item.id)));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:mockBase}}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'重试加载详情')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'当前资源站')!.props.onPress());await ReactTestRenderer.act(async()=>button(tree,'选择 b')!.props.onPress());
 expect(values(tree)).toContain('b 影片');await ReactTestRenderer.act(async()=>{pending.resolve({...mockBase,title:'迟到的重试结果'});await pending.promise;});
 expect(values(tree)).toContain('b 影片');expect(values(tree)).not.toContain('迟到的重试结果');expect(button(tree,'重试加载详情')).toBeUndefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});
