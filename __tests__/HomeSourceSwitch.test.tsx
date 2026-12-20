import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {FlatList,Text} from 'react-native';
import {HomeScreen} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';

const mockLaunchListeners=new Set<()=>void>();
const mockFavorites:typeof demoMedia[number][]=[];
jest.mock('../src/platform/hub',()=>({hubSession:{onLaunchPull:(fn:()=>void)=>{
 mockLaunchListeners.add(fn);
 return ()=>mockLaunchListeners.delete(fn);
}}}));
let mockFocused=true;
let mockSource={id:'old',baseUrl:'https://old.example/api',enabled:true};
const mockPage=jest.fn(),mockCategories=jest.fn(),mockRailPage=jest.fn(),mockCacheSave=jest.fn();
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(()=>mockFocused?callback():undefined,[callback,mockFocused])};});
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({page:(...args:unknown[])=>mockPage(...args)}))}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({categories:(...args:unknown[])=>mockCategories(...args),listPage:(...args:unknown[])=>mockRailPage(...args)}))}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[mockSource],defaultSource:()=>mockSource},sourceGroups:{list:()=>[]},homeRailCache:{read:()=>[],save:(...args:unknown[])=>mockCacheSave(...args)},mediaStore:{homeSnapshot:()=>({searches:[],continued:[],favorites:[...mockFavorites]}),searches:()=>[],addSearch:()=>{},continueWatching:()=>[],favorites:()=>[]}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const deferred=()=>{let resolve!:(value:unknown)=>void;const promise=new Promise(value=>{resolve=value;});return {promise,resolve};};

test('切换默认来源后旧分类与旧片库请求迟到不会覆盖新来源',async()=>{
 mockFocused=true;mockSource={id:'old',baseUrl:'https://old.example/api',enabled:true};const oldBrowse=deferred(),oldCategories=deferred();const old={...demoMedia[0],id:'old:1',sourceId:'old',title:'旧来源影片'},fresh={...demoMedia[1],id:'new:1',sourceId:'new',title:'新来源影片'};
 mockPage.mockReset().mockImplementation((source:{id:string})=>source.id==='old'?oldBrowse.promise:Promise.resolve({items:[fresh],page:1,hasMore:false}));
 mockCategories.mockReset().mockImplementation((source:{id:string})=>source.id==='old'?oldCategories.promise:Promise.resolve([{id:'movie',name:'电影'}]));
 mockRailPage.mockReset().mockResolvedValue({items:[fresh],page:1,hasMore:false});
 const navigation={navigate:jest.fn()},route={key:'Home',name:'Home'};const render=()=> <HomeScreen navigation={navigation as never} route={route as never}/>;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());
 await ReactTestRenderer.act(async()=>{mockFocused=false;tree.update(render());});
 await ReactTestRenderer.act(async()=>{mockSource={id:'new',baseUrl:'https://new.example/api',enabled:true};mockFocused=true;tree.update(render());});
 const items=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!.props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id);
 expect(items()).toEqual(['new:1']);
 await ReactTestRenderer.act(async()=>{oldBrowse.resolve({items:[old],page:1,hasMore:false});oldCategories.resolve([{id:'old-movie',name:'电影'}]);await Promise.all([oldBrowse.promise,oldCategories.promise]);});
 expect(items()).toEqual(['new:1']);expect(mockRailPage).not.toHaveBeenCalledWith(expect.objectContaining({id:'old'}),expect.anything());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'首页'}).props.onPress());
 expect(tree.root.findAllByType(Text).some(node=>String(node.props.children).includes('旧来源影片'))).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('旧来源推荐已在加载时切换来源，迟到结果不会覆盖新推荐或写入旧快照',async()=>{
 mockFocused=true;mockSource={id:'old',baseUrl:'https://old.example/api',enabled:true};mockCacheSave.mockReset();const oldRail=deferred();const old={...demoMedia[0],id:'old:1',sourceId:'old',title:'旧来源影片'},fresh={...demoMedia[1],id:'new:1',sourceId:'new',title:'新来源影片'};
 mockPage.mockReset().mockImplementation((source:{id:string})=>Promise.resolve({items:[source.id==='old'?old:fresh],page:1,hasMore:false}));mockCategories.mockReset().mockResolvedValue([{id:'movie',name:'电影'}]);mockRailPage.mockReset().mockImplementation((source:{id:string})=>source.id==='old'?oldRail.promise:Promise.resolve({items:[fresh],page:1,hasMore:false}));
 const navigation={navigate:jest.fn()},route={key:'Home',name:'Home'};const render=()=> <HomeScreen navigation={navigation as never} route={route as never}/>;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});expect(mockRailPage).toHaveBeenCalledWith(expect.objectContaining({id:'old'}),expect.anything());
 await ReactTestRenderer.act(async()=>{mockFocused=false;tree.update(render());});await ReactTestRenderer.act(async()=>{mockSource={id:'new',baseUrl:'https://new.example/api',enabled:true};mockFocused=true;tree.update(render());});
 expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 新来源影片'}).length).toBeGreaterThan(0);expect(mockCacheSave).toHaveBeenCalledWith('new',expect.any(String),expect.any(Array));
 await ReactTestRenderer.act(async()=>{oldRail.resolve({items:[old],page:1,hasMore:false});await oldRail.promise;});
 expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 旧来源影片'})).toHaveLength(0);expect(mockCacheSave).not.toHaveBeenCalledWith('old',expect.anything(),expect.anything());
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('启动同步后重读本地收藏，不重发分类请求，失焦后不再接收通知',async()=>{
 mockFocused=true;
 mockSource={id:'old',baseUrl:'https://old.example/api',enabled:true};
 mockPage.mockReset().mockResolvedValue({items:[],page:1,hasMore:false});
 mockCategories.mockReset().mockResolvedValue([]);
 const render=()=> <HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>;
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 try{
  expect(mockLaunchListeners.size).toBe(1);
  mockFavorites.push({...demoMedia[0],title:'同步收藏'});
  await ReactTestRenderer.act(async()=>{mockLaunchListeners.forEach(fn=>fn());});
  expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 同步收藏'}).length).toBeGreaterThan(0);
  expect(mockCategories).toHaveBeenCalledTimes(1);
  expect(mockPage).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async()=>{mockFocused=false;tree.update(render());});
  expect(mockLaunchListeners.size).toBe(0);
 }finally{mockFocused=true;mockFavorites.length=0;await ReactTestRenderer.act(async()=>tree.unmount());}
});

test('启动同步更换默认来源，旧来源迟到时不写入首页缓存',async()=>{
 const old=deferred();
 mockFocused=true;
 mockSource={id:'old',baseUrl:'https://old.example/api',enabled:true};
 mockCacheSave.mockClear();mockPage.mockReset().mockResolvedValue({items:[],page:1,hasMore:false});
 mockCategories.mockReset().mockResolvedValue([{id:'m',name:'电影'}]);
 mockRailPage.mockReset().mockReturnValueOnce(old.promise).mockResolvedValue({items:[{...demoMedia[0],title:'同步来源'}],page:1,hasMore:false});
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
 try{
  mockSource={id:'new',baseUrl:'https://new.example/api',enabled:true};
  await ReactTestRenderer.act(async()=>{mockLaunchListeners.forEach(fn=>fn());});
  await ReactTestRenderer.act(async()=>{old.resolve({items:[{...demoMedia[0],title:'旧来源'}]});await old.promise;});
  expect(mockCacheSave).toHaveBeenCalledTimes(1);
  expect(mockCacheSave).toHaveBeenCalledWith('new',expect.any(String),expect.any(Array));
  expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 同步来源'}).length).toBeGreaterThan(0);
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());}
});

test.each([false,true])('从详情返回保留同一来源的分页，离开期间也能完成请求，搜索模式 %s',async(search)=>{
 mockFocused=true;
 mockSource={id:'same',baseUrl:'https://same.example/api',enabled:true};
 const next=deferred();
 mockPage.mockReset().mockImplementation((_source,options)=>options.page===2?next.promise:Promise.resolve({items:[demoMedia[0]],page:1,hasMore:true}));
 mockCategories.mockReset().mockResolvedValue([]);
 const render=()=> <HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>;
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 try{
  const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
  await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());
  if(search){
   await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'搜索'}).props.onPress());
   const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});
   await ReactTestRenderer.act(async()=>input.props.onChangeText('关键词'));
   await ReactTestRenderer.act(async()=>input.props.onSubmitEditing());
  }
  await ReactTestRenderer.act(async()=>list().props.onEndReached());
  const count=mockPage.mock.calls.length;
  await ReactTestRenderer.act(async()=>{mockFocused=false;tree.update(render());});
  await ReactTestRenderer.act(async()=>{next.resolve({items:[demoMedia[1]],page:2,hasMore:false});await next.promise;});
  await ReactTestRenderer.act(async()=>{mockFocused=true;tree.update(render());});
  expect(mockPage).toHaveBeenCalledTimes(count);
  expect(list().props.data.flatMap((row:{items:unknown[]})=>row.items)).toEqual([demoMedia[0],demoMedia[1]]);
 }finally{mockFocused=true;await ReactTestRenderer.act(async()=>tree.unmount());}
});
