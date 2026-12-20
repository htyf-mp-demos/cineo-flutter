import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {PlayerScreen,PlayerView} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';

const mockSeek=jest.fn(),mockResume=jest.fn(async()=>{}),mockPause=jest.fn(async()=>{}),mockSave=jest.fn(),mockTrack=jest.fn(),mockFlush=jest.fn(async(..._args:unknown[])=>{});
const mockLandscape=jest.fn(),mockPortrait=jest.fn(),mockAutoOrientation=jest.fn(),mockAddOrientationLock=jest.fn(),mockRemoveOrientationLock=jest.fn();
jest.mock('react-native-orientation-locker',()=>({__esModule:true,default:{lockToLandscapeLeft:mockLandscape,lockToPortrait:mockPortrait,lockToAllOrientationsButUpsideDown:mockAutoOrientation,unlockAllOrientations:mockAutoOrientation,addLockListener:mockAddOrientationLock,removeLockListener:mockRemoveOrientationLock}}));
let mockHistory:Array<{value:Record<string,unknown>}>=[],mockFilter:unknown,mockFilterReadFails=false,mockAdult=false,mockVisible=false,mockHideHistory=true;
const mockReadHistory=jest.fn(()=>mockHistory);
jest.mock('react-native-video',()=>{const React=require('react');return {__esModule:true,default:React.forwardRef((props:unknown,ref:unknown)=>{React.useImperativeHandle(ref,()=>({seek:mockSeek,resume:mockResume,pause:mockPause}));return React.createElement('VideoMock',props);})};});
jest.mock('../src/platform/hub',()=>({hubSession:{trackProgress:(...args:unknown[])=>mockTrack(...args),flushProgress:(...args:unknown[])=>mockFlush(...args),favoriteChanged:jest.fn()}}));
const mockLocalFiles=jest.fn(()=>[] as object[]),mockLocalUrl=jest.fn();
jest.mock('../src/platform/downloads',()=>({localPlaybackUrl:(t:unknown)=>mockLocalUrl(t),downloads:{list:()=>mockLocalFiles(),subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
const mockSpeeds=new Map();
jest.mock('../src/core/storage',()=>({storage:{getString:(k:string)=>mockSpeeds.get(k),set:(k:string,v:string)=>mockSpeeds.set(k,v)},sourceStore:{list:()=>mockAdult?[{id:'s',isAdult:true}]:[]},sourcePreferences:{},sourceGroups:{},filterStore:{active:()=>{if(mockFilterReadFails)throw Error('storage unavailable');return mockFilter;}},mediaStore:{history:()=>mockReadHistory(),saveProgress:(...args:unknown[])=>mockSave(...args)}}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>({visible:mockVisible,hideHistory:mockHideHistory})}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

const option={id:'ep1',sourceId:'s',label:'线路 · 第1集',url:'https://example.test/one.m3u8',quality:'线路',isHls:true};
const media={...demoMedia[0],id:'m',sourceId:'s',playbackOptions:[option]};
const navigation={goBack:jest.fn(),navigate:jest.fn(),replace:jest.fn()};
function video(tree:ReactTestRenderer.ReactTestRenderer){return tree.root.findAllByType('VideoMock' as never).find(v=>!v.props.testID)!;}
function progress(tree:ReactTestRenderer.ReactTestRenderer){return tree.root.findAllByProps({accessibilityLabel:'播放进度'}).find(node=>typeof node.props.onResponderGrant==='function')!;}
const touch=(locationX:number)=>({nativeEvent:{locationX}});
const measure=(tree:ReactTestRenderer.ReactTestRenderer,width=100)=>progress(tree).props.onLayout({nativeEvent:{layout:{width}}});
beforeEach(()=>{mockSpeeds.clear();mockFilterReadFails=false;mockReadHistory.mockReset().mockImplementation(()=>mockHistory);});

test('全屏启动自动旋转，切换小窗恢复竖屏，再次全屏恢复自动模式',async()=>{
 jest.useFakeTimers();const {AppState}=require('react-native'),previousState=AppState.currentState;AppState.currentState='active';mockAutoOrientation.mockClear();mockPortrait.mockClear();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(mini:boolean)=><PlayerView mini={mini} navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(false));});expect(mockAutoOrientation).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.update(render(true)));expect(mockPortrait).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.update(render(false)));expect(mockAutoOrientation).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});expect(mockPortrait).toHaveBeenCalledTimes(2);AppState.currentState=previousState;jest.useRealTimers();
});

test('播放器准备完成后可横屏，关闭播放器时恢复竖屏',async()=>{
 jest.useFakeTimers();mockLandscape.mockClear();mockPortrait.mockClear();mockAddOrientationLock.mockClear();mockRemoveOrientationLock.mockClear();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'横屏播放'}).props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});tree.root.findByProps({accessibilityLabel:'横屏播放'}).props.onPress();});
 expect(mockLandscape).toHaveBeenCalledTimes(1);expect(mockAddOrientationLock).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'返回'}).props.onPress());
 expect(mockPortrait).toHaveBeenCalledTimes(1);expect(mockRemoveOrientationLock).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});expect(mockPortrait).toHaveBeenCalledTimes(1);jest.useRealTimers();
});

test('播放器初始化后每五秒保存进度，暂停无回调时也保存并在退出后停止',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockHistory=[];mockFilter=undefined;mockSave.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);jest.advanceTimersByTime(4000);});
 expect(mockSave).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:12});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});
 expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:12000}),media);mockSave.mockClear();
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(4999);});expect(mockSave).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(1);});expect(mockSave).toHaveBeenCalledTimes(1);expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:12000,updatedAt:9000}),media);
 await ReactTestRenderer.act(async()=>tree.unmount());mockSave.mockClear();await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(10000));expect(mockSave).not.toHaveBeenCalled();jest.useRealTimers();
});

test('HLS 过滤配置读取失败时使用原始地址，并提示用户',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockFilterReadFails=true;mockHistory=[];mockSave.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 expect(video(tree).props.source).toEqual({uri:option.url});expect(tree.root.findAllByType(require('react-native').Text).some(node=>node.props.children==='过滤配置读取失败，已使用原始地址')).toBe(true);
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:12});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});
 expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:12000}),media);
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(4000);});expect(tree.root.findAllByType(require('react-native').Text).some(node=>node.props.children==='过滤配置读取失败，已使用原始地址')).toBe(false);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('普通视频不读取 HLS 过滤配置，存储异常时仍正常启动',async()=>{
 jest.useFakeTimers();mockFilterReadFails=true;mockHistory=[];const mp4={...option,url:'https://example.test/video.mp4',isHls:false};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option:mp4}}}/>);});
 expect(video(tree).props.source).toEqual({uri:mp4.url});expect(tree.root.findAllByType(require('react-native').Text).some(node=>node.props.children==='过滤配置读取失败，已使用原始地址')).toBe(false);
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('续播详情和过滤配置同时失败时按顺序显示两条提示',async()=>{
 jest.useFakeTimers();mockFilterReadFails=true;mockHistory=[];let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option,resumeDetailFailed:true}}}/>);});
 const text=()=>tree.root.findAllByType(require('react-native').Text).map(node=>node.props.children);
 expect(text()).toContain('详情加载失败，请检查视频源连通性');expect(text()).not.toContain('过滤配置读取失败，已使用原始地址');
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(4000));expect(text()).toContain('过滤配置读取失败，已使用原始地址');
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('播放进度同时反映已播和已缓冲位置，倍速按原版显示',async()=>{
 jest.useFakeTimers();mockFilter=undefined;mockHistory=[];let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 expect(tree.root.findAllByProps({accessibilityLabel:'正在加载播放进度'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:10,playableDuration:35});});
 expect(tree.root.findAllByProps({accessibilityLabel:'正在加载播放进度'})).toHaveLength(0);
 const flatten=require('react-native').StyleSheet.flatten;
 expect(flatten(tree.root.findByProps({testID:'player-played-track'}).props.style).width).toBe('10%');
 expect(flatten(tree.root.findByProps({testID:'player-buffered-track'}).props.style).width).toBe('35%');
 const speed=tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'播放速度'});expect(speed.findByType(require('react-native').Text).props.children).toBe('1.0x');
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('当前选项不在影片线路时，下一集从线路第一集之后开始',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;navigation.replace.mockReset();
 const first={...option,id:'first',label:'第1集'},second={...option,id:'second',label:'第2集'},missing={...option,id:'missing'},show={...media,playbackOptions:[first,second]};
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:show,option:missing}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});});
 const next=tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'下一集'});
 expect(next.props.accessibilityState.disabled).toBe(false);
 await ReactTestRenderer.act(async()=>{next.props.onPress();});
 expect(navigation.replace).toHaveBeenCalledWith('Player',expect.objectContaining({option:second}));
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('跨来源传入的位置不依赖历史存储，零位置也不会回退到历史',async()=>{
 jest.useFakeTimers();mockFilter=undefined;mockSeek.mockClear();mockReadHistory.mockImplementation(()=>{throw Error('history unavailable');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option,initialPositionMs:24000}}}/>);});
 await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:100}));expect(mockSeek).toHaveBeenCalledWith(24);expect(mockReadHistory).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());mockSeek.mockClear();
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player2',name:'Player',params:{media,option,initialPositionMs:0}}}/>);});
 await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:100}));expect(mockSeek).not.toHaveBeenCalled();expect(mockReadHistory).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('成人历史隐藏时播放器不恢复旧进度，但同次切源显式位置仍生效',async()=>{
 jest.useFakeTimers();mockAdult=true;mockVisible=true;mockHideHistory=true;mockFilter=undefined;mockSeek.mockClear();mockHistory=[{value:{mediaId:'m',episodeId:'ep1',positionMs:35000,durationMs:60000,updatedAt:1,isHidden:false}}];let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(initialPositionMs?:number)=><PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option,initialPositionMs}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:100}));expect(mockSeek).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(24000));});await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:100}));expect(mockSeek).toHaveBeenCalledWith(24);await ReactTestRenderer.act(async()=>tree.unmount());
 mockSeek.mockClear();mockHideHistory=false;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:100}));expect(mockSeek).toHaveBeenCalledWith(35);await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});mockAdult=false;mockVisible=false;mockHideHistory=true;mockHistory=[];jest.useRealTimers();
});

test('恢复位置不超过新视频时长，暂停和完成时保存当前进度',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockSave.mockClear();mockSeek.mockClear();mockFilter=undefined;
 mockHistory=[{value:{mediaId:'m',episodeId:'ep1',positionMs:35000,durationMs:60000,updatedAt:1,isHidden:false}}];
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 expect(video(tree!).props.source).toEqual({uri:option.url});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:12});});expect(mockSeek).toHaveBeenCalledWith(12);
 await ReactTestRenderer.act(async()=>{video(tree!).props.onSeek({currentTime:12,seekTime:12});video(tree!).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});video(tree!).props.onSeek({currentTime:4,seekTime:4});video(tree!).props.onPlaybackStateChanged({isPlaying:false,isSeeking:false});});
 expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({episodeId:'ep1',episodeNumber:1,episodeCount:1,positionMs:4000,durationMs:12000}),media);
 await ReactTestRenderer.act(async()=>{video(tree!).props.onEnd();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:12000}),media);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('失败后旧播放尝试的回调不能覆盖新尝试的进度',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];
 mockFilter={id:'f',name:'过滤',enabled:true,template:'https://proxy.test/?url=${YOUR_M3U8_URL}'};
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 const stale=video(tree!).props;
 await ReactTestRenderer.act(async()=>{stale.onError();jest.advanceTimersByTime(500);});
 const current=video(tree!).props;expect(current).not.toBe(stale);
 await ReactTestRenderer.act(async()=>{stale.onLoad({duration:99});stale.onProgress({currentTime:88});});expect(mockSave).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{current.onLoad({duration:20});current.onPlaybackStateChanged({isPlaying:true,isSeeking:false});current.onProgress({currentTime:3});stale.onProgress({currentTime:88});current.onPlaybackStateChanged({isPlaying:false,isSeeking:false});});
 expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:3000,durationMs:20000}),media);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();mockFilter=undefined;
});

test('播放地址最终失败后释放视频并提供返回详情，忽略迟到事件',async()=>{
 jest.useFakeTimers();mockSave.mockClear();mockHistory=[];mockFilter=undefined;navigation.goBack.mockClear();
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 const stale=video(tree!).props;
 await ReactTestRenderer.act(async()=>{stale.onError();});
 expect(tree!.root.findAllByType('VideoMock' as never)).toHaveLength(0);
 expect(tree!.root.findByProps({accessibilityRole:'alert'}).props.children).toBe('此播放地址暂时无法播放');
 await ReactTestRenderer.act(async()=>{stale.onLoad({duration:20});stale.onProgress({currentTime:8});stale.onEnd();tree!.root.findByProps({accessibilityLabel:'返回详情'}).props.onPress();});
 expect(navigation.goBack).toHaveBeenCalledTimes(1);expect(mockSave).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('代理重试和原地址均失败后才显示最终失败状态',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter={id:'f',name:'过滤',enabled:true,template:'https://proxy.test/?url=${YOUR_M3U8_URL}'};
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 for(let i=0;i<3;i++){
  expect(video(tree!).props.source.uri).toContain('https://proxy.test/');
  await ReactTestRenderer.act(async()=>{video(tree!).props.onError();jest.advanceTimersByTime(i<2?500:0);});
  expect(tree!.root.findAllByProps({accessibilityLabel:'返回详情'})).toHaveLength(0);
 }
 expect(video(tree!).props.source.uri).toBe(option.url);
 await ReactTestRenderer.act(async()=>{video(tree!).props.onError();});
 expect(tree!.root.findAllByType('VideoMock' as never)).toHaveLength(0);expect(tree!.root.findByProps({accessibilityLabel:'返回详情'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();mockFilter=undefined;
});

test('页内控制支持暂停、跳转、倍速与自动隐藏',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:20});});
 const button=(label:string)=>tree!.root.findAllByProps({accessibilityRole:'button',accessibilityLabel:label})[0];
 await ReactTestRenderer.act(async()=>{video(tree!).props.onProgress({currentTime:5});button('暂停').props.onPress();});
 expect(video(tree!).props.paused).toBe(true);expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:5000}),media);
 await ReactTestRenderer.act(async()=>{button('播放').props.onPress();});expect(video(tree!).props.paused).toBe(false);
 await ReactTestRenderer.act(async()=>{measure(tree!);progress(tree!).props.onResponderGrant(touch(70));progress(tree!).props.onResponderRelease(touch(70));});expect(mockSeek).toHaveBeenLastCalledWith(14);
 const adjusted=tree!.root.findAllByProps({accessibilityLabel:'播放进度'}).find(node=>typeof node.props.onAccessibilityAction==='function');
 await ReactTestRenderer.act(async()=>{adjusted!.props.onAccessibilityAction({nativeEvent:{actionName:'decrement'}});});expect(mockSeek).toHaveBeenLastCalledWith(4);
 await ReactTestRenderer.act(async()=>{button('播放速度').props.onPress();});
 const speed=tree!.root.findAllByProps({accessibilityRole:'radio',accessibilityLabel:'1.5倍速'})[0];
 await ReactTestRenderer.act(async()=>{speed!.props.onPress();});expect(video(tree!).props.rate).toBe(1.5);
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(3000);});expect(tree!.root.findAllByProps({accessibilityLabel:'显示播放控制'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('拖动进度时保持控制层，松手后跳转并恢复自动隐藏',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});});
 await ReactTestRenderer.act(async()=>{measure(tree);progress(tree).props.onResponderGrant(touch(20));progress(tree).props.onResponderMove(touch(70));});
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(5000);video(tree).props.onProgress({currentTime:8});});
 expect(progress(tree).props.accessibilityValue.now).toBe(14);expect(mockSeek).toHaveBeenLastCalledWith(14);
 await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(70)));expect(mockSeek).toHaveBeenLastCalledWith(14);
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(3000));expect(tree.root.findByProps({accessibilityLabel:'显示播放控制'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('拖动时关闭控制层会恢复进度更新',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:20}));
 await ReactTestRenderer.act(async()=>{measure(tree);progress(tree).props.onResponderGrant(touch(20));tree.root.findByProps({accessibilityLabel:'隐藏播放控制'}).props.onPress();});
 await ReactTestRenderer.act(async()=>{video(tree).props.onProgress({currentTime:8});tree.root.findByProps({accessibilityLabel:'显示播放控制'}).props.onPress();});
 expect(progress(tree).props.accessibilityValue.now).toBe(8);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('进度条点击定位、边界限制和中断拖动',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 expect(progress(tree).props.onStartShouldSetResponder()).toBe(false);
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});measure(tree,200);});
 expect(progress(tree).props.onStartShouldSetResponder()).toBe(true);
 await ReactTestRenderer.act(async()=>{progress(tree).props.onResponderGrant(touch(50));progress(tree).props.onResponderRelease(touch(50));});expect(mockSeek).toHaveBeenLastCalledWith(5);
 await ReactTestRenderer.act(async()=>{progress(tree).props.onResponderGrant(touch(50));progress(tree).props.onResponderMove(touch(250));});expect(progress(tree).props.accessibilityValue.now).toBe(20);
 await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(-20)));expect(mockSeek).toHaveBeenLastCalledWith(0);
 mockSeek.mockClear();await ReactTestRenderer.act(async()=>{progress(tree).props.onResponderGrant(touch(120));progress(tree).props.onResponderTerminate();});expect(mockSeek).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('原生播放暂停时显示播放并保持控制层，恢复不把视频锁在暂停状态',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockResume.mockClear();mockPause.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});});await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(3000));
 expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(true);
 await ReactTestRenderer.act(async()=>video(tree).props.onPlaybackStateChanged({isPlaying:false,isSeeking:false}));
 expect(tree.root.findByProps({accessibilityLabel:'播放'})).toBeTruthy();expect(video(tree).props.paused).toBe(false);
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(5000));expect(tree.root.findByProps({accessibilityLabel:'播放'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'播放'}).props.onPress());expect(mockResume).toHaveBeenCalledTimes(1);expect(video(tree).props.paused).toBe(false);
 await ReactTestRenderer.act(async()=>{video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});expect(video(tree).props.paused).toBe(true);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('悬浮播放器也跟随原生播放状态并可恢复',async()=>{
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockResume.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView mini navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:false,isSeeking:false});});
 expect(tree.root.findByProps({accessibilityLabel:'悬浮播放'})).toBeTruthy();await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'悬浮播放'}).props.onPress());
 expect(mockResume).toHaveBeenCalledTimes(1);expect(video(tree).props.paused).toBe(false);expect(tree.root.findByProps({accessibilityLabel:'悬浮暂停'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('左右滑动跳转，右侧竖向滑动仅调整当前视频音量',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;
 const panSpy=jest.spyOn(require('react-native').PanResponder,'create');let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({testID:'player-root'}).props.onLayout({nativeEvent:{layout:{width:400}}});video(tree!).props.onLoad({duration:20});video(tree!).props.onProgress({currentTime:5});});
 const handlers=panSpy.mock.calls.find((call:unknown[])=>typeof (call[0] as {onPanResponderMove?:unknown}).onPanResponderMove==='function')![0] as {onPanResponderGrant:(event:unknown,state:unknown)=>void;onPanResponderMove:(event:unknown,state:unknown)=>void};
 const event=(x:number,y:number)=>({nativeEvent:{locationX:x,locationY:y}});
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderGrant(event(100,100),{});handlers.onPanResponderMove(event(130,100),{dx:30,dy:0});});expect(mockSeek).toHaveBeenLastCalledWith(8);
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderGrant(event(300,100),{});handlers.onPanResponderMove(event(300,130),{dx:0,dy:30});});
 expect(video(tree!).props.volume).toBeCloseTo(.7);expect(tree!.root.findByProps({accessibilityLabel:'音量 70%'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderGrant(event(100,100),{});handlers.onPanResponderMove(event(100,120),{dx:0,dy:20});});
 expect(tree!.root.findByProps({accessibilityLabel:'亮度 80%'})).toBeTruthy();expect(video(tree!).props.volume).toBeCloseTo(.7);
 await ReactTestRenderer.act(async()=>handlers.onPanResponderMove(event(300,140),{dx:0,dy:40}));
 expect(tree!.root.findByProps({accessibilityLabel:'音量 50%'})).toBeTruthy();expect(video(tree!).props.volume).toBeCloseTo(.5);
 await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(500));expect(tree!.root.findAllByProps({accessibilityLabel:'音量 50%'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});panSpy.mockRestore();jest.useRealTimers();
});

test('横向滑动按每次增量取整，小幅移动不累计，正反半格按原版进退一秒',async()=>{
 jest.useFakeTimers();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;const panSpy=jest.spyOn(require('react-native').PanResponder,'create');let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});video(tree!).props.onProgress({currentTime:20});});
 const handlers=panSpy.mock.calls.find((call:unknown[])=>typeof (call[0] as {onPanResponderMove?:unknown}).onPanResponderMove==='function')![0] as {onPanResponderGrant:(event:unknown,state:unknown)=>void;onPanResponderMove:(event:unknown,state:unknown)=>void};const event={nativeEvent:{locationX:50,locationY:50}};
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderGrant(event,{});for(const dx of [3,6,9,12,15,18,21])handlers.onPanResponderMove(event,{dx,dy:0});});expect(mockSeek).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderMove(event,{dx:10,dy:0});handlers.onPanResponderMove(event,{dx:15,dy:0});handlers.onPanResponderMove(event,{dx:10,dy:0});});expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([19,20,19]);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});panSpy.mockRestore();jest.useRealTimers();
});
test('连续跳转时忽略旧进度和旧跳转回调，暂停保存最新位置',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});video(tree!).props.onProgress({currentTime:5});});
 const press=(label:string)=>tree!.root.findAllByProps({accessibilityRole:'button',accessibilityLabel:label})[0].props.onPress();
 await ReactTestRenderer.act(async()=>{press('快进 10 秒');press('快进 10 秒');video(tree!).props.onProgress({currentTime:6});video(tree!).props.onSeek({currentTime:15,seekTime:15});press('暂停');});expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([15,25]);expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:25000}),media);
 await ReactTestRenderer.act(async()=>{video(tree!).props.onSeek({currentTime:25,seekTime:25});video(tree!).props.onSeek({currentTime:15,seekTime:15});});await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:25000}),media);jest.useRealTimers();
});
test('设备未返回跳转回调时，超时后仍能接收播放进度',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockHistory=[];mockFilter=undefined;let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});video(tree!).props.onProgress({currentTime:5});tree!.root.findByProps({accessibilityLabel:'快进 10 秒'}).props.onPress();video(tree!).props.onProgress({currentTime:6});});await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(3001);video(tree!).props.onProgress({currentTime:17});});await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:17000}),media);jest.useRealTimers();
});

test('回退跳转未完成时忽略迟到的播放结束事件，新的播放仍可正常结束',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:99});tree.root.findByProps({accessibilityLabel:'快退 10 秒'}).props.onPress();});
 expect(mockSeek).toHaveBeenLastCalledWith(89);mockSave.mockClear();
 await ReactTestRenderer.act(async()=>{video(tree).props.onEnd();});expect(mockSave).not.toHaveBeenCalled();expect(tree.root.findByProps({accessibilityLabel:'暂停'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{video(tree).props.onSeek({currentTime:89,seekTime:89});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:89000}),media);
 await ReactTestRenderer.act(async()=>{video(tree).props.onEnd();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:100000}),media);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('主动跳到片尾时，结束事件可以先于跳转回调处理',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:95});tree.root.findByProps({accessibilityLabel:'快进 10 秒'}).props.onPress();video(tree).props.onEnd();});
 expect(mockSeek).toHaveBeenLastCalledWith(100);expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:100000}),media);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('全屏页面可延伸到顶部，播放器覆盖层仍从安全区开始',async()=>{
 const {PlayerHost}=require('../src/ui/PlayerHost'),{StyleSheet,View}=require('react-native');let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerHost topInset={54} renderPlayer={()=>null}><View testID="full-bleed-scene"/></PlayerHost>);});
 const overlay=tree.root.findByProps({testID:'player-host-root'});expect(StyleSheet.flatten(overlay.props.style).top).toBe(54);expect(overlay.findAllByProps({testID:'full-bleed-scene'})).toHaveLength(0);expect(tree.root.findByProps({testID:'full-bleed-scene'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('应用内浮窗保留视频实例，恢复后继续播放，关闭时保存进度',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;
 const {PlayerHost}=require('../src/ui/PlayerHost');
 let setRoute:(value:unknown)=>void=()=>{};
 const nav={goBack:jest.fn(()=>setRoute(null)),navigate:jest.fn((_name,params)=>setRoute({key:'restored',name:'Player',params})),replace:jest.fn()};
 const initial={key:'initial',name:'Player',params:{media,option}};
 function Scene(){const [route,set]=React.useState<unknown>(initial);setRoute=set;return route?<PlayerScreen navigation={nav as never} route={route as never}/>:null;}
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerHost renderPlayer={(props:React.ComponentProps<typeof PlayerScreen>,mini:boolean,host:{minimize:()=>void;restore:()=>void;close:()=>void;maximize:()=>void;setAspectRatio:(ratio:number)=>void})=><PlayerView {...props} mini={mini} onMinimize={host.minimize} onRestore={host.restore} onCloseMini={host.close} onMiniDoubleTap={host.maximize} onVideoAspectRatio={host.setAspectRatio}/>}><Scene/></PlayerHost>);});
 expect(tree!.root.findByProps({accessibilityLabel:'应用内画中画'}).props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({testID:'player-host-root'}).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});video(tree!).props.onLoad({duration:20,naturalSize:{width:1920,height:1080}});video(tree!).props.onProgress({currentTime:7});});
 expect(tree!.root.findByProps({accessibilityLabel:'应用内画中画'}).props.disabled).toBe(false);
 const instance=video(tree!);const button=(label:string)=>tree!.root.findAllByProps({accessibilityRole:'button',accessibilityLabel:label})[0];
 await ReactTestRenderer.act(async()=>{button('应用内画中画').props.onPress();});expect(nav.goBack).toHaveBeenCalled();expect(video(tree!)).toBe(instance);expect(button('悬浮暂停')).toBeTruthy();await ReactTestRenderer.act(async()=>{video(tree!).props.onProgress({currentTime:8});});
 await ReactTestRenderer.act(async()=>{button('悬浮播放速度').props.onPress();});
 expect(tree!.root.findByProps({testID:'mini-speed-overlay'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{button('关闭悬浮播放速度').props.onPress();});expect(tree!.root.findAllByProps({testID:'mini-speed-overlay'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{button('悬浮播放速度').props.onPress();});
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({accessibilityLabel:'悬浮 1.5倍速'}).props.onPress();});expect(tree!.root.findAllByProps({testID:'mini-speed-overlay'})).toHaveLength(0);expect(video(tree!).props.rate).toBe(1.5);
 await ReactTestRenderer.act(async()=>{button('隐藏悬浮控制').props.onPress();jest.advanceTimersByTime(250);});expect(tree!.root.findByProps({testID:'mini-controls'}).props.pointerEvents).toBe('none');
 await ReactTestRenderer.act(async()=>{button('显示悬浮控制').props.onPress();jest.advanceTimersByTime(250);});expect(button('关闭悬浮播放')).toBeTruthy();
 await ReactTestRenderer.act(async()=>{button('隐藏悬浮控制').props.onPress();button('隐藏悬浮控制').props.onPress();});expect(require('react-native').StyleSheet.flatten(tree!.root.findByProps({testID:'player-host'}).props.style).width).toBe(376);expect(video(tree!)).toBe(instance);
 await ReactTestRenderer.act(async()=>{button('返回播放页面').props.onPress();});expect(nav.navigate).toHaveBeenCalled();expect(video(tree!)).toBe(instance);expect(button('应用内画中画')).toBeTruthy();
 await ReactTestRenderer.act(async()=>{button('应用内画中画').props.onPress();});await ReactTestRenderer.act(async()=>{button('关闭悬浮播放').props.onPress();});expect(tree!.root.findAllByType('VideoMock' as never)).toHaveLength(0);expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:8000}),media);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('浮窗存在时开始新剧集会创建新播放会话',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockHistory=[];mockFilter=undefined;
 const {PlayerHost}=require('../src/ui/PlayerHost');let setRoute:(value:unknown)=>void=()=>{};
 const nav={goBack:jest.fn(()=>setRoute(null)),navigate:jest.fn(),replace:jest.fn()};
 const second={...option,id:'ep2',url:'https://example.test/two.m3u8'};
 function Scene(){const [route,set]=React.useState<unknown>({key:'first',name:'Player',params:{media,option}});setRoute=set;return route?<PlayerScreen navigation={nav as never} route={route as never}/>:null;}
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerHost renderPlayer={(props:React.ComponentProps<typeof PlayerScreen>,mini:boolean,host:{minimize:()=>void;restore:()=>void;close:()=>void;maximize:()=>void;setAspectRatio:(ratio:number)=>void})=><PlayerView {...props} mini={mini} onMinimize={host.minimize} onRestore={host.restore} onCloseMini={host.close} onMiniDoubleTap={host.maximize} onVideoAspectRatio={host.setAspectRatio}/>}><Scene/></PlayerHost>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:20});});const first=video(tree!);
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({accessibilityLabel:'应用内画中画'}).props.onPress();});
 await ReactTestRenderer.act(async()=>{setRoute({key:'second',name:'Player',params:{media,option:second}});});
 expect(video(tree!)).not.toBe(first);expect(video(tree!).props.source.uri).toBe(second.url);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('浮窗拖动和双指缩放保持同一个视频实例',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockHistory=[];mockFilter=undefined;
 const {PlayerHost}=require('../src/ui/PlayerHost');const {PanResponder,StyleSheet}=require('react-native');const spy=jest.spyOn(PanResponder,'create');
 let setRoute:(value:unknown)=>void=()=>{};const nav={goBack:jest.fn(()=>setRoute(null)),navigate:jest.fn(),replace:jest.fn()};
 function Scene(){const [route,set]=React.useState<unknown>({key:'first',name:'Player',params:{media,option}});setRoute=set;return route?<PlayerScreen navigation={nav as never} route={route as never}/>:null;}
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerHost renderPlayer={(props:React.ComponentProps<typeof PlayerScreen>,mini:boolean,host:{minimize:()=>void;restore:()=>void;close:()=>void;maximize:()=>void;setAspectRatio:(ratio:number)=>void})=><PlayerView {...props} mini={mini} onMinimize={host.minimize} onRestore={host.restore} onCloseMini={host.close} onMiniDoubleTap={host.maximize} onVideoAspectRatio={host.setAspectRatio}/>}><Scene/></PlayerHost>);});
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({testID:'player-host-root'}).props.onLayout({nativeEvent:{layout:{width:400,height:800}}});video(tree!).props.onLoad({duration:20,naturalSize:{width:1920,height:1080}});});
 const instance=video(tree!);await ReactTestRenderer.act(async()=>{tree!.root.findByProps({accessibilityLabel:'应用内画中画'}).props.onPress();});
 const handler=spy.mock.calls.map((call:unknown[])=>call[0] as {onPanResponderGrant?:(event:unknown)=>void;onPanResponderMove?:(event:unknown)=>void;onPanResponderRelease?:()=>void}).find((item:{onPanResponderRelease?:unknown})=>typeof item.onPanResponderRelease==='function')!;
 const event=(...touches:Array<{pageX:number;pageY:number}>)=>({nativeEvent:{touches}});const frame=()=>StyleSheet.flatten(tree!.root.findByProps({testID:'player-host'}).props.style);
 await ReactTestRenderer.act(async()=>{handler.onPanResponderGrant!(event({pageX:100,pageY:100}));handler.onPanResponderMove!(event({pageX:120,pageY:70}));});expect(frame().left).toBe(48);expect(frame().top).toBe(474.75);
 await ReactTestRenderer.act(async()=>{handler.onPanResponderMove!(event({pageX:100,pageY:100},{pageX:200,pageY:100}));handler.onPanResponderMove!(event({pageX:75,pageY:100},{pageX:225,pageY:100}));});expect(frame().width).toBe(376);expect(frame().left).toBe(12);expect(video(tree!)).toBe(instance);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});spy.mockRestore();jest.useRealTimers();
});


test('暂停时将本地进度交给已绑定的同步协调器',async()=>{
 jest.useFakeTimers();jest.setSystemTime(0);mockSave.mockClear();mockTrack.mockClear();mockFlush.mockClear();mockHistory=[];mockFilter=undefined;let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:20});video(tree!).props.onProgress({currentTime:7});tree!.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});
 expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:7000}),media);expect(mockTrack).toHaveBeenLastCalledWith(media,expect.objectContaining({positionMs:7000}));expect(mockFlush).toHaveBeenLastCalledWith(media,expect.objectContaining({positionMs:7000}));
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('剧集首次打开和切集均不沿用电影级记录，精确记录可续播',async()=>{
 jest.useFakeTimers();mockSeek.mockClear();mockSave.mockClear();mockFilter=undefined;navigation.replace.mockClear();
 const next={...option,id:'ep2',label:'线路 · 第2集',url:'https://example.test/two.m3u8'},show={...media,kind:'series' as const,playbackOptions:[option,next]};
 mockHistory=[{value:{mediaId:'m',positionMs:20000,durationMs:100000,updatedAt:1,isHidden:false}}];
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:show,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});});expect(mockSeek).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({accessibilityLabel:'下一集'}).props.onPress();});
 const [name,params]=navigation.replace.mock.calls.at(-1)! as unknown as [string,{media:typeof show;option:typeof next;allowMovieHistoryFallback:boolean}];
 expect(name).toBe('Player');expect(params.option.id).toBe('ep2');expect(params.allowMovieHistoryFallback).toBe(false);
 await ReactTestRenderer.act(async()=>{tree!.unmount();});mockSeek.mockClear();
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player2',name:'Player',params}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});});expect(mockSeek).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree!.unmount();});mockSeek.mockClear();
 mockHistory.unshift({value:{mediaId:'m',episodeId:'ep2',positionMs:25000,durationMs:100000,updatedAt:2,isHidden:false}});
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player3',name:'Player',params}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});});expect(mockSeek).toHaveBeenCalledWith(25);
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});mockHistory=[];jest.useRealTimers();
});

test('播放器卸载后忽略原生迟到回调，退出时仍保存最后位置',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockSeek.mockClear();mockHistory=[];mockFilter=undefined;
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player-late',name:'Player',params:{media,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree!).props.onLoad({duration:100});video(tree!).props.onProgress({currentTime:7});});
 const stale=video(tree!).props;
 await ReactTestRenderer.act(async()=>tree!.unmount());expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:7000}),media);
 mockSave.mockClear();mockSeek.mockClear();
 await ReactTestRenderer.act(async()=>{stale.onProgress({currentTime:88});stale.onEnd();stale.onPlaybackStateChanged({isPlaying:false,isSeeking:false});stale.onSeek({currentTime:88,seekTime:88});stale.onLoad({duration:100});stale.onError();jest.runOnlyPendingTimers();});
 expect(mockSave).not.toHaveBeenCalled();expect(mockSeek).not.toHaveBeenCalled();jest.useRealTimers();
});

test('Android 明确标记 HLS 格式，代理地址与回退地址均保持提示',async()=>{
 const {Platform}=require('react-native');const platform=jest.replaceProperty(Platform,'OS','android');jest.useFakeTimers();mockHistory=[];
 mockFilter={id:'f',name:'过滤',enabled:true,template:'https://proxy.test/play?url=${YOUR_M3U8_URL}'};
 const hls={...option,url:'https://origin.test/stream',isHls:true};const film={...media,playbackOptions:[hls]};let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:film,option:hls}}}/>);});
  expect(video(tree).props.source).toEqual({uri:expect.stringContaining('https://proxy.test/play'),type:'m3u8'});
  for(let i=0;i<3;i++)await ReactTestRenderer.act(async()=>{video(tree).props.onError();jest.advanceTimersByTime(i<2?500:0);});
  expect(video(tree).props.source).toEqual({uri:hls.url,type:'m3u8'});
  await ReactTestRenderer.act(async()=>tree.unmount());
 }finally{platform.restore();mockFilter=undefined;jest.useRealTimers();}
});

test('Android 对带大写后缀的 HLS 标记格式，普通视频保持自动识别',async()=>{
 const {Platform}=require('react-native');const platform=jest.replaceProperty(Platform,'OS','android');jest.useFakeTimers();mockHistory=[];mockFilter=undefined;
 let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  const playlist={...option,url:'https://origin.test/VIDEO.M3U8?sign=1',isHls:false};
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option:playlist}}}/>);});
  expect(video(tree).props.source).toEqual({uri:playlist.url,type:'m3u8'});await ReactTestRenderer.act(async()=>tree.unmount());
  const mp4={...option,url:'https://origin.test/video.mp4',isHls:false};
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player2',name:'Player',params:{media,option:mp4}}}/>);});
  expect(video(tree).props.source).toEqual({uri:mp4.url});await ReactTestRenderer.act(async()=>tree.unmount());
 }finally{platform.restore();jest.useRealTimers();}
});

test('提交切集后旧原生回调和后台事件不能再次写回旧集',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockHistory=[];mockFilter=undefined;navigation.replace.mockReset();
 let background:(state:string)=>void=()=>{};const appState=require('react-native').AppState,originalListener=appState.addEventListener;appState.addEventListener=(_type:string,listener:(state:string)=>void)=>{background=listener;return {remove:jest.fn()};};
 const next={...option,id:'ep2',label:'线路 · 第2集'},show={...media,kind:'series' as const,playbackOptions:[option,next]};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:show,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:12});tree.root.findByProps({accessibilityLabel:'下一集'}).props.onPress();});
 expect(navigation.replace).toHaveBeenCalledTimes(1);expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:12000}),show);mockSave.mockClear();
 await ReactTestRenderer.act(async()=>{video(tree).props.onProgress({currentTime:30});video(tree).props.onEnd();video(tree).props.onPlaybackStateChanged({isPlaying:false,isSeeking:false});background('background');});
 expect(mockSave).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});expect(mockSave).not.toHaveBeenCalled();appState.addEventListener=originalListener;jest.useRealTimers();
});

test('切集导航失败后旧播放器恢复接收事件并可保存进度',async()=>{
 jest.useFakeTimers();jest.setSystemTime(10000);mockSave.mockClear();mockHistory=[];mockFilter=undefined;navigation.replace.mockReset().mockImplementationOnce(()=>{throw Error('navigation failed');});
 const next={...option,id:'ep2',label:'线路 · 第2集'},show={...media,kind:'series' as const,playbackOptions:[option,next]};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:show,option}}}/>);});
 await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:12});tree.root.findByProps({accessibilityLabel:'下一集'}).props.onPress();});
 await ReactTestRenderer.act(async()=>{video(tree).props.onProgress({currentTime:20});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});
 expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:20000}),show);await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});


test('横屏时短暂进入后台再恢复，迟到的竖屏通知不阻止退出恢复',async()=>{
 jest.useFakeTimers();const {AppState}=require('react-native'),previousState=AppState.currentState;AppState.currentState='active';
 const listeners=new Set<(state:string)=>void>();const appState=jest.spyOn(AppState,'addEventListener').mockImplementation((...args:unknown[])=>{const listener=args[1] as (state:string)=>void;listeners.add(listener);return {remove:()=>{listeners.delete(listener);}};});
 mockAutoOrientation.mockClear();mockLandscape.mockClear();mockPortrait.mockClear();mockAddOrientationLock.mockClear();mockRemoveOrientationLock.mockClear();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
  const lock=()=>mockAddOrientationLock.mock.calls.at(-1)![0] as (orientation:string)=>void;
  await ReactTestRenderer.act(async()=>{lock()('PORTRAIT');video(tree).props.onLoad({duration:100});tree.root.findByProps({accessibilityLabel:'横屏播放'}).props.onPress();lock()('LANDSCAPE-LEFT');});
  await ReactTestRenderer.act(async()=>{for(const listener of [...listeners])listener('background');for(const listener of [...listeners])listener('active');lock()('PORTRAIT');lock()('LANDSCAPE-LEFT');});
  await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'返回'}).props.onPress());expect(mockPortrait).toHaveBeenCalledTimes(2);
  await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});
 }finally{appState.mockRestore();AppState.currentState=previousState;jest.useRealTimers();}
});

test('全屏控制层按原版淡入淡出，隐藏时不接收触摸或读屏',async()=>{
 const {Animated,Easing,AppState}=require('react-native');const timing=jest.spyOn(Animated,'timing'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
  await ReactTestRenderer.act(async()=>video(tree).props.onLoad({duration:100}));
  const overlay=()=>tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!;
  expect(overlay().props.pointerEvents).toBe('box-none');expect(overlay().props.accessibilityElementsHidden).toBe(false);
  await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'隐藏播放控制'}).props.onPress());
  expect(overlay().props.pointerEvents).toBe('none');expect(overlay().props.accessibilityElementsHidden).toBe(true);expect(overlay().props.importantForAccessibility).toBe('no-hide-descendants');
  const hasFade=(target:number)=>timing.mock.calls.some((call:unknown[])=>{const config=call[1] as {toValue?:number;duration?:number;useNativeDriver?:boolean;easing?:unknown}|undefined;return config?.toValue===target&&config.duration===180&&config.useNativeDriver===true&&config.easing===Easing.linear;});expect(hasFade(0)).toBe(true);
  await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'显示播放控制'}).props.onPress());
  expect(overlay().props.pointerEvents).toBe('box-none');expect(overlay().props.accessibilityElementsHidden).toBe(false);expect(hasFade(1)).toBe(true);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();timing.mockRestore();appState.mockRestore();}
});

test('横向滑动时显示控制层并重新计时，垂直滑动不改变控制层显示',async()=>{
 const {AppState,PanResponder}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()})),panSpy=jest.spyOn(PanResponder,'create');jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
  await ReactTestRenderer.act(async()=>{tree.root.findByProps({testID:'player-root'}).props.onLayout({nativeEvent:{layout:{width:400}}});video(tree).props.onLoad({duration:100});video(tree).props.onProgress({currentTime:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});});
  const pan=panSpy.mock.calls.find((call:unknown[])=>typeof (call[0] as {onPanResponderMove?:unknown}).onPanResponderMove==='function')![0] as {onPanResponderGrant:(event:unknown,state:unknown)=>void;onPanResponderMove:(event:unknown,state:unknown)=>void};const event={nativeEvent:{locationX:100,locationY:100}};
  await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(3000));expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(true);
  await ReactTestRenderer.act(async()=>{pan.onPanResponderGrant(event,{});pan.onPanResponderMove(event,{dx:0,dy:12});});expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(true);
  await ReactTestRenderer.act(async()=>{pan.onPanResponderGrant(event,{});pan.onPanResponderMove(event,{dx:20,dy:0});});expect(mockSeek).toHaveBeenLastCalledWith(22);expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(false);
  await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(2000));await ReactTestRenderer.act(async()=>pan.onPanResponderMove(event,{dx:23,dy:0}));
  await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(2000));expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(false);
  await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(1000));expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(true);
  await ReactTestRenderer.act(async()=>video(tree).props.onPlaybackStateChanged({isPlaying:false,isSeeking:false}));await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'隐藏播放控制'}).props.onPress());mockSeek.mockClear();
  await ReactTestRenderer.act(async()=>{pan.onPanResponderGrant(event,{});pan.onPanResponderMove(event,{dx:3,dy:0});});expect(mockSeek).not.toHaveBeenCalled();expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(false);
  await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(5000));expect(tree.root.findAllByProps({testID:'player-controls-overlay'}).at(-1)!.props.accessibilityElementsHidden).toBe(false);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();panSpy.mockRestore();appState.mockRestore();}
});

test('拖动进度条时暂停并实时跳转，松手后恢复原有播放状态',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();mockPause.mockClear();mockResume.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
  await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});measure(tree);});
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(70)));
  expect(mockPause).toHaveBeenCalledTimes(1);expect(video(tree).props.paused).toBe(true);expect(mockSeek).toHaveBeenLastCalledWith(14);expect(progress(tree).props.accessibilityValue.now).toBe(14);
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(80)));expect(mockSeek).toHaveBeenLastCalledWith(16);
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(80)));expect(mockSeek).toHaveBeenLastCalledWith(16);expect(mockResume).toHaveBeenCalledTimes(1);expect(video(tree).props.paused).toBe(false);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('原先暂停或拖到片尾时，松开进度条不自动播放',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});
  await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:false,isSeeking:false});measure(tree);});mockResume.mockClear();mockPause.mockClear();
  await ReactTestRenderer.act(async()=>{progress(tree).props.onResponderGrant(touch(20));progress(tree).props.onResponderMove(touch(70));progress(tree).props.onResponderRelease(touch(70));});expect(mockPause).not.toHaveBeenCalled();expect(mockResume).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async()=>video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false}));
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(100)));expect(mockPause).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(100)));expect(mockSeek).toHaveBeenLastCalledWith(20);expect(mockResume).not.toHaveBeenCalled();expect(video(tree).props.paused).toBe(true);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('进度条长按按下位置触发一次跳转，快速拖动不执行过期点击',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});measure(tree);});
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(99));expect(mockSeek).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(1));expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([4]);
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(20)));expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([4]);mockSeek.mockClear();
  await ReactTestRenderer.act(async()=>{progress(tree).props.onResponderGrant(touch(20));progress(tree).props.onResponderMove(touch(70));jest.advanceTimersByTime(100);});expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([14]);
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(70)));
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('播放中拖动进度时控制层被隐藏，会清理手势并恢复播放',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockPause.mockClear();mockResume.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});measure(tree);});
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(70)));expect(video(tree).props.paused).toBe(true);
  await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'隐藏播放控制'}).props.onPress());expect(mockResume).toHaveBeenCalledTimes(1);expect(video(tree).props.paused).toBe(false);
  await ReactTestRenderer.act(async()=>{video(tree).props.onSeek({currentTime:14,seekTime:14});video(tree).props.onProgress({currentTime:15});tree.root.findByProps({accessibilityLabel:'显示播放控制'}).props.onPress();});expect(progress(tree).props.accessibilityValue.now).toBe(15);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('拖动进度时关闭播放器不会在卸载后恢复视频播放',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockResume.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});measure(tree);});await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(70)));
  await ReactTestRenderer.act(async()=>tree.unmount());expect(mockResume).not.toHaveBeenCalled();
 }finally{jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('拖动进度时切入浮窗，继续原先的播放状态',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockResume.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(mini:boolean)=><PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}} mini={mini}/>;
 try{await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(false));});await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});measure(tree);});await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(70)));
  await ReactTestRenderer.act(async()=>tree.update(render(true)));expect(mockResume).toHaveBeenCalledTimes(1);expect(video(tree).props.paused).toBe(false);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('拖动目标已确认后松手，不重复 seek 并继续更新真实进度',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();mockSave.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:20});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});measure(tree);});
  await ReactTestRenderer.act(async()=>progress(tree).props.onResponderGrant(touch(20)));await ReactTestRenderer.act(async()=>progress(tree).props.onResponderMove(touch(70)));expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([14]);
  await ReactTestRenderer.act(async()=>video(tree).props.onSeek({currentTime:14,seekTime:14}));await ReactTestRenderer.act(async()=>progress(tree).props.onResponderRelease(touch(70)));expect(mockSeek.mock.calls.map(call=>call[0])).toEqual([14]);
  await ReactTestRenderer.act(async()=>{video(tree).props.onProgress({currentTime:14.5});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:14500}),media);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('点击当前播放位置不会等待不会到来的原生 seek 回调',async()=>{
 const {AppState}=require('react-native'),appState=jest.spyOn(AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSeek.mockClear();mockSave.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 try{await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerScreen navigation={navigation as never} route={{key:'Player',name:'Player',params:{media,option}}}/>);});await ReactTestRenderer.act(async()=>{video(tree).props.onLoad({duration:100});video(tree).props.onPlaybackStateChanged({isPlaying:true,isSeeking:false});video(tree).props.onProgress({currentTime:20});measure(tree);});
  await ReactTestRenderer.act(async()=>{progress(tree).props.onResponderGrant(touch(20));progress(tree).props.onResponderRelease(touch(20));});expect(mockSeek).toHaveBeenCalledWith(20);
  await ReactTestRenderer.act(async()=>{video(tree).props.onProgress({currentTime:21});tree.root.findByProps({accessibilityLabel:'暂停'}).props.onPress();});expect(mockSave).toHaveBeenLastCalledWith(expect.objectContaining({positionMs:21000}),media);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree.unmount());jest.runOnlyPendingTimers();jest.useRealTimers();appState.mockRestore();}
});

test('90 秒内预加载同线路下一集，片尾复用，旧事件无效且末集停止',async()=>{
 const sub=jest.spyOn(require('react-native').AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));
 jest.useFakeTimers();mockHistory=[];mockFilter=undefined;mockSpeeds.set('cineo_playback_speed','1.5');
 const next={...option,id:'ep3',url:'https://example.test/next.m3u8'};
 const show={...media,playbackOptions:[option,{...option,id:'other',quality:'乙'},next]};
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView mini navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:show,option}}}/>);});
 const old=video(tree).props;
 expect(old.rate).toBe(1.5);
 await ReactTestRenderer.act(async()=>{old.onLoad({duration:180});old.onProgress({currentTime:89});});
 expect(tree.root.findAllByType('VideoMock' as never)).toHaveLength(1);
 await ReactTestRenderer.act(async()=>old.onProgress({currentTime:90}));
 const warm=tree.root.findAllByType('VideoMock' as never)[1];
 expect(warm.props.source.uri).toBe(next.url);expect(warm.props.paused).toBe(true);
 await ReactTestRenderer.act(async()=>{warm.props.onLoad({duration:90});old.onEnd();});
 expect(video(tree)).toBe(warm);expect(video(tree).props.paused).toBe(false);
 await ReactTestRenderer.act(async()=>{old.onEnd();video(tree).props.onEnd();});
 expect(video(tree).props.paused).toBe(true);expect(video(tree).props.rate).toBe(1.5);
 await ReactTestRenderer.act(async()=>tree.unmount());sub.mockRestore();jest.useRealTimers();
});

test.each([true,false])('Android 缓存初始化失败时仅普通播放可回退到原地址，离线入口 %s',async offline=>{
 const platform=jest.replaceProperty(require('react-native').Platform,'OS','android');jest.useFakeTimers();
 const sub=jest.spyOn(require('react-native').AppState,'addEventListener').mockImplementation(()=>({remove:jest.fn()}));
 const local='file:///cache/index.m3u8';
 mockLocalFiles.mockReturnValue([{id:'local',mediaId:media.id,status:'completed',outputPath:'/cache/index.m3u8',sourceUrl:option.url}]);
 mockLocalUrl.mockResolvedValue(local);mockFilter=undefined;
 const show={...media,playbackOptions:[option,{...option,id:'ep2',url:'https://example.test/two.m3u8'}]};
 let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<PlayerView navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:show,option,localTaskId:offline?'local':undefined}}}/>);});
  expect(video(tree).props.source).toMatchObject({uri:local,type:'m3u8'});
  await ReactTestRenderer.act(async()=>{video(tree).props.onError({});jest.advanceTimersByTime(600);});
  if(offline)expect(tree.root.findAllByType('VideoMock' as never)).toHaveLength(0);
  else expect(video(tree).props.source.uri).toBe(option.url);
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());mockLocalFiles.mockReturnValue([]);sub.mockRestore();platform.restore();jest.useRealTimers();}
});
