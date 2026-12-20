import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {RefreshControl,Text} from 'react-native';
import {MediaImage} from '../src/ui/MediaImage';
import {HomeScreen} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';
import type {Media} from '../src/core/macCms';

const mockDetail=jest.fn(),mockNavigate=jest.fn(),mockCached=jest.fn();
const mockAccess={visible:false,hideHistory:true};
const mockState:{media:Media;source:{id:string;enabled:boolean;baseUrl:string;isAdult?:boolean};railProgress:number}={media:demoMedia[0],source:{id:'site',enabled:true,baseUrl:'https://example.test'},railProgress:.5};
const option={id:'episode-2',sourceId:'site',label:'第2集',quality:'线路',url:'https://example.test/2.m3u8',isHls:true};
const fixture={...demoMedia[0],id:'site:1',sourceId:'site',remoteId:'1',title:'测试剧',playbackOptions:[option]} as Media;
const mockProgress={mediaId:fixture.id,episodeId:option.id,positionMs:5000,durationMs:10000,updatedAt:1,isHidden:false};
const mockFavoriteItems:Media[]=[],mockExtraContinued: {media:Media;value:typeof mockProgress;railProgress:number}[]=[];
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({page:async()=>({items:[],page:1,hasMore:false}),detail:(...args:unknown[])=>mockDetail(...args)}))}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({categories:async()=>[],listPage:async()=>({items:[],page:1,hasMore:false})}))}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[mockState.source],defaultSource:()=>mockState.source},sourceGroups:{list:()=>[]},homeRailCache:{read:()=>[],save:()=>{}},mediaStore:{homeSnapshot:(_history:ReadonlySet<string>,favorites:ReadonlySet<string>)=>({searches:[],continued:[{media:mockState.media,value:mockProgress,railProgress:mockState.railProgress},...mockExtraContinued],favorites:mockFavoriteItems.filter(item=>!favorites.has(item.sourceId))}),searches:()=>[],continueWatching:()=>[{media:mockState.media,value:mockProgress,railProgress:mockState.railProgress},...mockExtraContinued],favorites:()=>mockFavoriteItems,history:()=>[{media:mockState.media,value:mockProgress}]}}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>mockAccess}));
jest.mock('../src/ui/CircularLoadingIndicator',()=>({CircularLoadingIndicator:()=>null}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadCachedForMedia:(...args:unknown[])=>mockCached(...args)}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

const deferred=()=>{let resolve!:(value:Media)=>void;const promise=new Promise<Media>(done=>{resolve=done;});return {promise,resolve};};
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityLabel:label})[0];
const mount=async()=>{let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});return tree;};
beforeEach(()=>{mockFavoriteItems.length=0;mockExtraContinued.length=0;mockState.media=fixture;mockState.source={id:'site',enabled:true,baseUrl:'https://example.test'};mockState.railProgress=.5;mockAccess.visible=false;mockAccess.hideHistory=true;mockDetail.mockReset();mockNavigate.mockReset();mockCached.mockReset().mockResolvedValue(undefined);});

test('大量收藏和继续观看记录只挂载初始可见区域，仍保留全部记录',async()=>{
 for(let i=0;i<100;i++){
  const media={...fixture,id:`site:bulk-${i}`,title:`影片${i}`};
  mockFavoriteItems.push(media);
  mockExtraContinued.push({media,value:{...mockProgress,mediaId:media.id},railProgress:.5});
 }
 const tree=await mount();
 try{
  const cards=(prefix:string)=>new Set(tree.root.findAll(node=>node.props.accessibilityRole==='button'&&typeof node.props.accessibilityLabel==='string'&&node.props.accessibilityLabel.startsWith(prefix)).map(node=>node.props.accessibilityLabel));
  expect(cards('收藏 影片').size).toBeLessThan(20);
  expect(cards('继续观看 影片').size).toBeLessThan(20);
  const {FlatList}=require('react-native');
  const lists=tree.root.findAllByType(FlatList);
  const favorites=lists.find(node=>node.props.data?.length===100)!;
  const continued=lists.find(node=>node.props.data?.length===101)!;
  expect(favorites.props.data[99].id).toBe('site:bulk-99');
  expect(continued.props.data[100].media.id).toBe('site:bulk-99');
  let tail!:ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async()=>{tail=ReactTestRenderer.create(favorites.props.renderItem({item:favorites.props.data[99],index:99}));});
  await ReactTestRenderer.act(async()=>button(tail,'收藏 影片99').props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('Details',{media:expect.objectContaining({id:'site:bulk-99'})});
  await ReactTestRenderer.act(async()=>tail.unmount());
  await ReactTestRenderer.act(async()=>{tail=ReactTestRenderer.create(continued.props.renderItem({item:continued.props.data[100],index:100}));});
  await ReactTestRenderer.act(async()=>button(tail,'继续观看 影片99').props.onPress());
  expect(mockNavigate).toHaveBeenCalledTimes(2);
  expect(mockNavigate).toHaveBeenLastCalledWith('Details',{media:expect.objectContaining({id:'site:bulk-99'})});
  await ReactTestRenderer.act(async()=>tail.unmount());
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());}
},30000);

test('继续观看卡片按首页映射显示进度，零进度也保留轨道',async()=>{
 const {StyleSheet}=require('react-native');mockState.railProgress=0;const tree=await mount();const card=button(tree,'继续观看 测试剧');const fill=card.findByProps({testID:'home-progress-fill'});
 expect(StyleSheet.flatten(fill.props.style).width).toBe('0%');await ReactTestRenderer.act(async()=>tree.unmount());
});

test('详情离线时从已有快照恢复上次观看的剧集',async()=>{
 mockDetail.mockRejectedValue(Error('offline'));const tree=await mount();
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());
 expect(mockNavigate).toHaveBeenCalledWith('Player',{media:fixture,option,resumeDetailFailed:true});await ReactTestRenderer.act(async()=>tree.unmount());
});
test('详情和快照均无播放地址时，即使首页有内容也显示错误',async()=>{
 mockState.media={...fixture,playbackOptions:[]};mockDetail.mockRejectedValue(Error('offline'));const tree=await mount();
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());
 expect(mockNavigate).not.toHaveBeenCalled();expect(tree.root.findAllByType(Text).some(node=>node.props.children==='暂时无法恢复此视频的播放地址')).toBe(true);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='详情加载失败，请检查视频源连通性')).toBe(true);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('离开首页后迟到的详情失败不再打开播放器或显示错误提示',async()=>{
 let reject!:(error:Error)=>void;const pending=new Promise<Media>((_resolve,fail)=>{reject=fail;});mockDetail.mockReturnValue(pending);const tree=await mount();
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());await ReactTestRenderer.act(async()=>button(tree,'我的').props.onPress());
 await ReactTestRenderer.act(async()=>{reject(Error('offline'));await pending.catch(()=>{});});expect(mockNavigate).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>button(tree,'首页').props.onPress());expect(tree.root.findAllByType(Text).some(node=>node.props.children==='详情加载失败，请检查视频源连通性')).toBe(false);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('重复点击只发起一次请求，离开首页后迟到的详情不能打开播放器',async()=>{
 const pending=deferred();mockDetail.mockReturnValue(pending.promise);const tree=await mount();
 await ReactTestRenderer.act(async()=>{button(tree,'首页继续观看 测试剧').props.onPress();button(tree,'首页继续观看 测试剧').props.onPress();});expect(mockDetail).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>button(tree,'我的').props.onPress());
 await ReactTestRenderer.act(async()=>{pending.resolve(fixture);await pending.promise;});expect(mockNavigate).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('隐藏成人历史时，等待中的续播请求不能使用旧设置打开播放器',async()=>{
 mockAccess.visible=true;mockAccess.hideHistory=false;mockState.source={...mockState.source,isAdult:true};const pending=deferred();mockDetail.mockReturnValueOnce(pending.promise).mockResolvedValue(fixture);const tree=await mount();
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());expect(mockDetail).toHaveBeenCalledTimes(1);
 mockAccess.hideHistory=true;await ReactTestRenderer.act(async()=>tree.update(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>));
 await ReactTestRenderer.act(async()=>{pending.resolve(fixture);await pending.promise;});expect(mockNavigate).not.toHaveBeenCalled();
 mockAccess.hideHistory=false;await ReactTestRenderer.act(async()=>tree.update(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>));
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());expect(mockNavigate).toHaveBeenCalledWith('Player',{media:fixture,option});await ReactTestRenderer.act(async()=>tree.unmount());
});

 test('继续观看首部影片使用已缓存的 TMDB 海报，仍可恢复原剧集',async()=>{
 mockCached.mockResolvedValue({posterUrl:'file:///cache/poster.jpg'});mockDetail.mockResolvedValue(fixture);const tree=await mount();
 expect(mockCached).toHaveBeenCalledWith(fixture);expect(tree.root.findAllByType(MediaImage).some(node=>node.props.uri==='file:///cache/poster.jpg')).toBe(true);
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());expect(mockNavigate).toHaveBeenCalledWith('Player',expect.objectContaining({option}));
 await ReactTestRenderer.act(async()=>tree.unmount());
 });
 test('刷新后旧影片的缓存结果不能覆盖新的继续观看海报',async()=>{
 let finish!:(value:{posterUrl:string})=>void;const pending=new Promise<{posterUrl:string}>(resolve=>finish=resolve);
 mockCached.mockReturnValueOnce(pending).mockResolvedValue({posterUrl:'file:///cache/new.jpg'});const tree=await mount();
 mockState.media={...fixture,id:'site:2',title:'另一部'};
 await ReactTestRenderer.act(async()=>{tree.root.findAllByType(RefreshControl)[0].props.onRefresh();});
 await ReactTestRenderer.act(async()=>{finish({posterUrl:'file:///cache/old.jpg'});await pending;});
 expect(tree.root.findAllByType(MediaImage).some(node=>node.props.uri==='file:///cache/new.jpg')).toBe(true);
 expect(tree.root.findAllByType(MediaImage).some(node=>node.props.uri==='file:///cache/old.jpg')).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
 });
test('本地 TMDB 缓存读取失败不影响继续观看',async()=>{
 mockCached.mockRejectedValue(Error('cache unavailable'));mockDetail.mockResolvedValue(fixture);const tree=await mount();
 expect(button(tree,'首页继续观看 测试剧')).toBeDefined();
 expect(tree.root.findAllByType(MediaImage).some(node=>node.props.uri===fixture.posterUrl)).toBe(true);
 await ReactTestRenderer.act(async()=>button(tree,'首页继续观看 测试剧').props.onPress());expect(mockNavigate).toHaveBeenCalledWith('Player',expect.objectContaining({option}));
 await ReactTestRenderer.act(async()=>tree.unmount());
});


test('精选海报背景不可点击，只有播放按钮触发继续观看',async()=>{
 mockDetail.mockResolvedValue(fixture);const tree=await mount();
 const hero=tree.root.findByProps({testID:'home-hero'}),action=tree.root.findByProps({testID:'home-hero-action'});
 expect(hero.props.onPress).toBeUndefined();expect(action.props.accessibilityRole).toBe('button');expect(action.props.accessibilityLabel).toBe('首页继续观看 测试剧');
 expect(mockNavigate).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>action.props.onPress());expect(mockNavigate).toHaveBeenCalledWith('Player',expect.objectContaining({option}));
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('首页根据成人内容和历史偏好分别传入快照过滤条件',async()=>{
 const {mediaStore}=require('../src/core/storage');const snapshot=jest.spyOn(mediaStore,'homeSnapshot');
 mockState.source={...mockState.source,isAdult:true};
 const tree=await mount();
 try{
  expect(snapshot).toHaveBeenLastCalledWith(new Set(['site']),new Set(['site']));
  mockAccess.visible=true;mockAccess.hideHistory=true;
  await ReactTestRenderer.act(async()=>tree.update(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>));
  expect(snapshot).toHaveBeenLastCalledWith(new Set(['site']),new Set());
  mockAccess.hideHistory=false;
  await ReactTestRenderer.act(async()=>tree.update(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>));
  expect(snapshot).toHaveBeenLastCalledWith(new Set(),new Set());
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());snapshot.mockRestore();}
});

test('首页横栏箭头分别打开播放历史和我的收藏',async()=>{
 mockFavoriteItems.push(fixture);
 const tree=await mount();
 try{
  for(const [label,initialMode] of [['继续观看','history'],['我的收藏','favorites']]){
   await ReactTestRenderer.act(async()=>button(tree,'查看全部 '+label).props.onPress());
   expect(mockNavigate).toHaveBeenLastCalledWith('Library',{initialMode});
  }
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());}
});
