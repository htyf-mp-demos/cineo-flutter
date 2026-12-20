import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {FlatList,Text,View} from 'react-native';
import {LibraryScreen} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';
import {MediaStore} from '../src/core/mediaStore';

const mockDetail=jest.fn(),mockApiDetail=jest.fn(),mockFavoriteChanged=jest.fn();
const mockValues=new Map<string,string>();
const mockStore=new MediaStore({getString:key=>mockValues.get(key),set:(key,value)=>{mockValues.set(key,value);}});
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({detail:(...args:unknown[])=>mockDetail(...args)}))}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({detail:(...args:unknown[])=>mockApiDetail(...args)}))}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/hub',()=>({hubSession:{favoriteChanged:(...args:unknown[])=>mockFavoriteChanged(...args)}}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[],defaultSource:()=>({coverMode:'portrait'})},get mediaStore(){return mockStore;}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

test('favorites display a poster card and remove only the chosen record',async()=>{
 jest.useFakeTimers();mockValues.clear();const media=demoMedia[0];mockStore.setFavorite(media,true);let tree:ReactTestRenderer.ReactTestRenderer;const navigate=jest.fn();
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});
 const button=(label:string)=>tree!.root.findByProps({accessibilityLabel:label});
 await ReactTestRenderer.act(async()=>{button(`打开 ${media.title}`).props.onPress();button(`打开 ${media.title}`).props.onPress();});expect(navigate).toHaveBeenCalledWith('Details',{media});expect(navigate).toHaveBeenCalledTimes(1);expect(button(`打开 ${media.title}`).props.accessibilityState.busy).toBe(true);
 await ReactTestRenderer.act(async()=>{button(`取消收藏 ${media.title}`).props.onPress();});expect(mockStore.favorites()).toEqual([]);expect(mockFavoriteChanged).toHaveBeenLastCalledWith(media,false);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});
test('history displays latest episode and hiding can be reversed',async()=>{
 jest.useFakeTimers();mockValues.clear();const media=demoMedia[0];mockStore.saveProgress({mediaId:media.id,episodeId:'one',episodeNumber:1,episodeCount:3,positionMs:1000,durationMs:2000,updatedAt:1,isHidden:false},media);
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 const byLabel=(label:string)=>tree!.root.findAllByProps({accessibilityLabel:label});
 await ReactTestRenderer.act(async()=>{byLabel(`隐藏 ${media.title}`)[0].props.onPress();});expect(mockStore.history()[0].value.isHidden).toBe(true);expect(byLabel(`打开 ${media.title}`)).toHaveLength(0);
 const show=tree!.root.findAllByProps({accessibilityLabel:'查看已隐藏'})[0];
 await ReactTestRenderer.act(async()=>{show!.props.onPress();});expect(byLabel(`显示 ${media.title}`).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{byLabel(`显示 ${media.title}`)[0].props.onPress();});expect(mockStore.history()[0].value.isHidden).toBe(false);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('late legacy metadata cannot undo a newer hide action',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();const media=demoMedia[0];
 mockStore.saveProgress({mediaId:media.id,episodeId:'old:1',positionMs:1000,durationMs:2000,updatedAt:1,isHidden:false},media);
 const releases:Array<(value:unknown)=>void>=[];
 mockDetail.mockImplementation(()=>new Promise(resolve=>releases.push(resolve)));
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 await ReactTestRenderer.act(async()=>{tree!.root.findAllByProps({accessibilityLabel:`隐藏 ${media.title}`})[0].props.onPress();});
 const details={...media,playbackOptions:[{id:'old:1',quality:'main',label:'第2集'}]};
 expect(releases).toHaveLength(2);
 await ReactTestRenderer.act(async()=>{releases[0](details);await Promise.resolve();});
 expect(mockStore.history()[0].value.isHidden).toBe(true);
 await ReactTestRenderer.act(async()=>{releases[1](details);await Promise.resolve();});
 expect(mockStore.history()[0].value.isHidden).toBe(true);
 expect(mockStore.history()[0].value.episodeCount).toBe(1);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('floating player progress arriving during history enrichment stays current',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();const media=demoMedia[0];const old={mediaId:media.id,episodeId:'old:1',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false};mockStore.saveProgress(old,media);
 let release:(value:unknown)=>void=()=>{};mockDetail.mockImplementation(()=>new Promise(resolve=>{release=resolve;}));let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 await ReactTestRenderer.act(async()=>{mockStore.saveProgress({...old,positionMs:7000,updatedAt:2},media);release({...media,playbackOptions:[{id:'old:1',quality:'main',label:'第2集'}]});await Promise.resolve();});
 expect(mockStore.history()[0].value).toEqual(expect.objectContaining({positionMs:7000,updatedAt:2,episodeCount:1}));
 expect(tree!.root.findAll(node=>typeof node.props.children==='string'&&node.props.children.includes('已播 00:07 / 00:10')).length).toBeGreaterThan(0);expect(tree!.root.findAll(node=>typeof node.props.children==='string'&&node.props.children.includes('已播 00:01 / 00:10'))).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('媒体库工具栏固定在列表外，损坏数据可重试且不会覆盖原始内容',async()=>{
 jest.useFakeTimers();mockValues.clear();mockValues.set('media.v1','{broken');let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});
 expect(tree.root.findByType(FlatList).props.ListHeaderComponent).toBeUndefined();expect(tree.root.findAllByType(Text).some(item=>item.props.children==='本地数据加载失败')).toBe(true);expect(mockValues.get('media.v1')).toBe('{broken');
 mockValues.delete('media.v1');const retry=tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(item=>item.props.children==='重试'))!;
 await ReactTestRenderer.act(async()=>retry.props.onPress());expect(tree.root.findAllByType(Text).some(item=>item.props.children==='还没有收藏内容')).toBe(true);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('默认封面比例读取失败时仍能查看收藏且图片填充文字上方的剩余空间',async()=>{
 jest.useFakeTimers();mockValues.clear();const media=demoMedia[0];mockStore.setFavorite(media,true);const sources=jest.requireMock('../src/core/storage').sourceStore,spy=jest.spyOn(sources,'defaultSource').mockImplementation(()=>{throw Error('unavailable');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:`打开 ${media.title}`})).toBeTruthy();expect(tree.root.findAllByType(View).some(item=>Array.isArray(item.props.style)&&item.props.style.some((style:{flex?:number}|undefined)=>style?.flex===1))).toBe(true);expect(tree.root.findAllByType(Text).some(item=>item.props.children==='本地数据加载失败')).toBe(false);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});spy.mockRestore();jest.useRealTimers();
});

test('分集信息保存失败时仍展示已解析信息，不覆盖原始进度',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();const media=demoMedia[0],old={mediaId:media.id,episodeId:'old:1',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false};mockStore.saveProgress(old,media);
 let release:(value:unknown)=>void=()=>{};mockDetail.mockImplementation(()=>new Promise(resolve=>{release=resolve;}));const failed=jest.spyOn(mockStore,'enrichProgressBatch').mockImplementation(()=>{throw Error('写入失败');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 await ReactTestRenderer.act(async()=>{release({...media,playbackOptions:[{id:'old:1',quality:'main',label:'第2集'}]});await Promise.resolve();});
 expect(mockStore.history()[0].value).toEqual(old);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='共 1 集 · 当前第 1 集')).toBe(true);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});failed.mockRestore();jest.useRealTimers();
});

test('旧集详情补全期间新集开始播放，不把旧集元数据套用到新记录',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();const media=demoMedia[0],old={mediaId:media.id,episodeId:'old:1',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false};mockStore.saveProgress(old,media);
 let release:(value:unknown)=>void=()=>{};mockDetail.mockImplementation(()=>new Promise(resolve=>{release=resolve;}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 await ReactTestRenderer.act(async()=>{mockStore.saveProgress({...old,episodeId:'new:2',episodeNumber:3,episodeCount:9,positionMs:4000,updatedAt:2},media);release({...media,playbackOptions:[{id:'old:1',quality:'main',label:'第2集'}]});await Promise.resolve();});
 expect(tree.root.findAllByType(Text).some(node=>node.props.children==='共 9 集 · 当前第 3 集')).toBe(true);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='共 1 集 · 当前第 1 集')).toBe(false);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('清空播放历史使用确认弹窗，取消、遮罩和返回键均保留记录',async()=>{
 jest.useFakeTimers();mockValues.clear();const media=demoMedia[0];mockStore.saveProgress({mediaId:media.id,episodeId:'one',episodeNumber:1,episodeCount:3,positionMs:1000,durationMs:2000,updatedAt:1,isHidden:false},media);
 const listeners: Array<()=>boolean>=[];const backSpy=jest.spyOn(require('react-native').BackHandler,'addEventListener').mockImplementation((...args:unknown[])=>{listeners.push(args[1] as ()=>boolean);return {remove:jest.fn()};});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 const press=(label:string)=>tree.root.findByProps({accessibilityLabel:label}).props.onPress();
 await ReactTestRenderer.act(async()=>press('清空播放历史'));expect(tree.root.findAllByType(Text).some(node=>node.props.children==='清空播放历史？')).toBe(true);expect(mockStore.history()).toHaveLength(1);
 await ReactTestRenderer.act(async()=>press('取消清空历史'));expect(mockStore.history()).toHaveLength(1);
 await ReactTestRenderer.act(async()=>press('清空播放历史'));await ReactTestRenderer.act(async()=>press('关闭清空历史确认'));expect(mockStore.history()).toHaveLength(1);
 await ReactTestRenderer.act(async()=>press('清空播放历史'));await ReactTestRenderer.act(async()=>{expect(listeners[listeners.length-1]()).toBe(true);});expect(mockStore.history()).toHaveLength(1);
 await ReactTestRenderer.act(async()=>press('清空播放历史'));await ReactTestRenderer.act(async()=>press('确认清空历史'));expect(mockStore.history()).toHaveLength(0);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='清空播放历史？')).toBe(false);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});backSpy.mockRestore();jest.useRealTimers();
});

test('收藏网格按原版封面模式保留固定行高，标题栏保持固定高度',async()=>{
 jest.useFakeTimers();mockValues.clear();const media=demoMedia[0];mockStore.setFavorite(media,true);const sources=jest.requireMock('../src/core/storage').sourceStore;const cover=jest.spyOn(sources,'defaultSource').mockReturnValue({coverMode:'portrait'});let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=()=> <LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 const card=()=>tree.root.findByProps({accessibilityLabel:`打开 ${media.title}`}).parent!;
 expect(card().props.style.height).toBeCloseTo(card().props.style.width/.47);expect(card().props.style.marginBottom).toBe(0);
 const title=tree.root.findAllByType(Text).find(item=>item.props.children==='我的收藏')!;expect(title.props.style).toEqual(expect.objectContaining({fontSize:24,fontWeight:'800'}));
 cover.mockReturnValue({coverMode:'landscape'});await ReactTestRenderer.act(async()=>{tree.root.findByProps({accessibilityLabel:'刷新'}).props.onPress();});expect(card().props.style.height).toBeCloseTo(card().props.style.width/1.18);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});cover.mockRestore();jest.useRealTimers();
});


test('没有影片快照的旧播放记录从启用来源恢复并显示',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();mockApiDetail.mockReset();const source={id:'legacy',name:'旧站',type:'macCmsApi',baseUrl:'https://example.test/api',enabled:true},media={...demoMedia[0],id:'legacy:42',sourceId:'legacy',sourceName:'旧站',remoteId:'42',title:'恢复影片'};
 mockStore.saveProgress({mediaId:media.id,positionMs:4000,durationMs:10000,updatedAt:1,isHidden:false});const sources=jest.requireMock('../src/core/storage').sourceStore,sourceList=jest.spyOn(sources,'list').mockReturnValue([source]);mockApiDetail.mockResolvedValue(media);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 expect(mockApiDetail).toHaveBeenCalledWith(source,'42');expect(tree.root.findByProps({accessibilityLabel:'打开 恢复影片'})).toBeTruthy();expect(mockStore.history()[0].value.positionMs).toBe(4000);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});sourceList.mockRestore();jest.useRealTimers();
});

test('历史页限制旧详情并发并在离开后停止队列',async()=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();const pending:Array<(value:null)=>void>=[];
 for(let i=0;i<25;i++){const media={...demoMedia[0],id:`history-${i}`,title:`影片 ${i}`};mockStore.saveProgress({mediaId:media.id,episodeId:`episode:${i}`,positionMs:1000,durationMs:10000,updatedAt:i,isHidden:false},media);}
 mockDetail.mockImplementation(()=>new Promise(resolve=>pending.push(resolve)));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 expect(mockDetail).toHaveBeenCalledTimes(12);
 await ReactTestRenderer.act(async()=>{tree.unmount();});
 await ReactTestRenderer.act(async()=>{pending.forEach(resolve=>resolve(null));await Promise.resolve();});
 expect(mockDetail).toHaveBeenCalledTimes(12);expect(mockStore.history()).toHaveLength(25);jest.runOnlyPendingTimers();jest.useRealTimers();
});

test.each(['地址','类型','停用','成人标记','名称','删除'])('历史详情加载期间来源%s变化，旧响应不能覆盖快照或剧集信息',async(change)=>{
 jest.useFakeTimers();mockValues.clear();mockDetail.mockReset();
 const source={id:'s',name:'旧站',baseUrl:'https://old.example/api',type:'macCmsApi',enabled:true};
 const media={...demoMedia[0],id:'s:1',sourceId:'s',sourceName:'旧站',remoteId:'1',title:'原影片'};
 const progress={mediaId:media.id,episodeId:'old:1',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false};mockStore.saveProgress(progress,media);
 const sources=jest.requireMock('../src/core/storage').sourceStore,sourceList=jest.spyOn(sources,'list').mockReturnValue([source]);
 let finish:(value:unknown)=>void=()=>{};mockDetail.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/>);});
 const changed=change==='地址'?{...source,baseUrl:'https://new.example/api'}:change==='类型'?{...source,type:'jsonApi'}:change==='停用'?{...source,enabled:false}:change==='成人标记'?{...source,isAdult:true}:change==='名称'?{...source,name:'新站'}:undefined;sourceList.mockReturnValue(changed?[changed]:[]);
 await ReactTestRenderer.act(async()=>{finish({...media,title:'旧站响应',playbackOptions:[{id:'old:1',quality:'main',label:'第2集'}]});await Promise.resolve();});
 expect(mockStore.getMedia(media.id)?.title).toBe('原影片');expect(mockStore.history()[0].value).toEqual(progress);
 expect(tree.root.findAllByType(Text).some(node=>node.props.children==='旧站响应')).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());sourceList.mockRestore();jest.runOnlyPendingTimers();jest.useRealTimers();
});

test('402 点屏宽的收藏网格与 Flutter 一样显示两列',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:402},screen:{...screen,width:402}});mockValues.clear();mockStore.setFavorite(demoMedia[0],true);
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});
  expect(tree!.root.findByType(FlatList).props.numColumns).toBe(2);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('收藏网格只在不同行之间留间距，不给最后的不满行增加间距',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:390},screen:{...screen,width:390}});mockValues.clear();for(const media of demoMedia.slice(0,3))mockStore.setFavorite(media,true);
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});
  const ordered=mockStore.favorites(),spacing=ordered.map(media=>tree!.root.findByProps({accessibilityLabel:`打开 ${media.title}`}).parent!.props.style.marginBottom);
  expect(spacing).toEqual([20,20,0]);
  await ReactTestRenderer.act(async()=>tree!.root.findByProps({accessibilityLabel:`取消收藏 ${ordered[0].title}`}).props.onPress());
  expect(mockStore.favorites().map(media=>tree!.root.findByProps({accessibilityLabel:`打开 ${media.title}`}).parent!.props.style.marginBottom)).toEqual([0,0]);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('收藏网格按实际页面宽度布局，并响应容器尺寸变化',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:414},screen:{...screen,width:414}});mockValues.clear();for(const media of demoMedia.slice(0,3))mockStore.setFavorite(media,true);
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});
  const list=()=>tree!.root.findByType(FlatList);expect(list().props.numColumns).toBe(3);
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}}));expect(list().props.numColumns).toBe(1);
  expect(tree!.root.findByProps({accessibilityLabel:`打开 ${demoMedia[0].title}`}).parent!.props.style.width).toBe(160);
  await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{width:0,height:600}}});list().props.onLayout({nativeEvent:{layout:{width:NaN,height:600}}});});expect(list().props.numColumns).toBe(1);
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}}));expect(list().props.numColumns).toBe(2);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('收藏网格列数变化后恢复可用的滚动位置',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen'),scroll=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:390},screen:{...screen,width:390}});mockValues.clear();for(const media of demoMedia)mockStore.setFavorite(media,true);
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<LibraryScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Library',name:'Library',params:{initialMode:'favorites'}}}/>);});const list=()=>tree!.root.findByType(FlatList);
  await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}});list().props.onScroll({nativeEvent:{contentOffset:{y:500}}});});
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}}));expect(list().props.numColumns).toBe(1);
  await ReactTestRenderer.act(async()=>{list().props.onScroll({nativeEvent:{contentOffset:{y:0}}});list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}});list().props.onContentSizeChange(200,1800);});expect(scroll).toHaveBeenCalledWith({offset:500,animated:false});
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());scroll.mockRestore();Dimensions.set({window,screen});}
});
