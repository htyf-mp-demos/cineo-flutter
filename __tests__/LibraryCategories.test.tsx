import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,BackHandler,FlatList,PanResponder,ScrollView,Text} from 'react-native';
import {HomeScreen} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';
import {mediaStore,sourceGroups} from '../src/core/storage';

const mockNavigate=jest.fn();
const mockHomeCategories=jest.fn(),mockHomePage=jest.fn();
beforeEach(()=>{mockHomeCategories.mockReset().mockResolvedValue([{id:'tv',name:'电视剧'},{id:'cn',name:'国产剧',parentId:'tv'},{id:'kr',name:'韩国剧',parentId:'tv'}]);mockHomePage.mockReset().mockResolvedValue({items:[],page:1,hasMore:false});});
const mockPage=jest.fn(async(_source:unknown,options:{categoryIds?:string[]})=>({items:options.categoryIds?.[0]==='cn'?[{...demoMedia[0],id:'cn-media'}]:options.categoryIds?.[0]==='kr'?[{...demoMedia[1],id:'kr-media'}]:[],page:1,hasMore:false}));
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({page:(...args:unknown[])=>mockPage(...args as [unknown,{categoryIds?:string[]}])}))}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({categories:(...args:unknown[])=>mockHomeCategories(...args),listPage:(...args:unknown[])=>mockHomePage(...args)}))}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[{id:'s',enabled:true}],defaultSource:()=>({id:'s',enabled:true,baseUrl:'https://example.test'})},sourceGroups:{list:()=>[]},homeRailCache:{read:()=>[],save:()=>{}},mediaStore:{homeSnapshot:()=>({searches:require('../src/core/storage').mediaStore.searches().slice(0,12),continued:[],favorites:[]}),searches:()=>[],addSearch:()=>{},continueWatching:()=>[],favorites:()=>[]}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

test('首页和片库滚动后显示回到顶部并调用当前列表',async()=>{
 jest.useFakeTimers();mockPage.mockImplementation(async()=>({items:demoMedia,page:1,hasMore:false}));
 const scrollList=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=()=>tree.root.findAllByProps({accessibilityLabel:'回到顶部'});
 const home=tree.root.findAllByType(FlatList).find(node=>node.props.testID==='home-feed')!;
 await ReactTestRenderer.act(async()=>home.props.onScroll({nativeEvent:{contentOffset:{y:24}}}));expect(button()).toHaveLength(0);
 await ReactTestRenderer.act(async()=>home.props.onScroll({nativeEvent:{contentOffset:{y:25}}}));expect(button().length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button()[0].props.onPress());expect(scrollList).toHaveBeenCalledWith({offset:0,animated:true});scrollList.mockClear();
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.props.accessibilityLabel==='片库')!.props.onPress());expect(button()).toHaveLength(0);
 const list=tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
 await ReactTestRenderer.act(async()=>list.props.onScroll({nativeEvent:{contentOffset:{y:25}}}));expect(button().length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button()[0].props.onPress());expect(scrollList).toHaveBeenCalledWith({offset:0,animated:true});
 await ReactTestRenderer.act(async()=>list.props.onScroll({nativeEvent:{contentOffset:{y:0}}}));expect(button()).toHaveLength(0);
 const search=tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'搜索'});
 await ReactTestRenderer.act(async()=>search.props.onPress());
 const results=tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;expect(tree.root.findByProps({testID:'browse-fixed-header'})).toBeDefined();expect(results.findAllByProps({testID:'browse-fixed-header'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>results.props.onScroll({nativeEvent:{contentOffset:{y:25}}}));expect(button().length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button()[0].props.onPress());expect(scrollList).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree.unmount();});scrollList.mockRestore();jest.useRealTimers();
});

test('片库多子分类各自加载并携带比例打开完整分类',async()=>{
 jest.useFakeTimers();mockPage.mockClear();mockNavigate.mockClear();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const control=(role:string,label:string)=>tree!.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 await ReactTestRenderer.act(async()=>{control('tab','片库')!.props.onPress();});
 await ReactTestRenderer.act(async()=>{control('button','剧集')!.props.onPress();});
 expect(control('button','国产剧 余晖计划')).toBeDefined();expect(control('button','韩国剧 雾城档案')).toBeDefined();
 await ReactTestRenderer.act(async()=>{control('button','查看全部 韩国剧')!.props.onPress();});
 expect(mockNavigate).toHaveBeenCalledWith('CategoryBrowse',expect.objectContaining({title:'韩国剧',categoryIds:['kr'],imageAspectRatio:3/4,detailImageAspectRatio:3/4}));
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('分类配置不可读时首页、搜索和子分类仍使用原始分类请求',async()=>{
 const broken=jest.spyOn(sourceGroups,'list').mockImplementation(()=>{throw Error('分类配置数据损坏');});
 mockPage.mockReset().mockImplementation(async(_source,options)=>({items:options.categoryIds?.[0]==='cn'?[demoMedia[0]]:[],page:1,hasMore:false}));
 mockHomeCategories.mockResolvedValue([{id:'tv',name:'电视剧'},{id:'cn',name:'国产剧',parentId:'tv'},{id:'kr',name:'韩国剧',parentId:'tv'}]);mockHomePage.mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(role:string,label:string)=>tree.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 余晖计划'}).length).toBeGreaterThan(0);
 expect(mockPage).toHaveBeenCalledWith(expect.objectContaining({id:'s'}),expect.objectContaining({categoryIds:[]}));
 await ReactTestRenderer.act(async()=>button('tab','片库')!.props.onPress());await ReactTestRenderer.act(async()=>button('button','剧集')!.props.onPress());
 expect(button('button','国产剧 余晖计划')).toBeDefined();expect(mockPage).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({categoryIds:['cn']}));
 await ReactTestRenderer.act(async()=>button('button','搜索')!.props.onPress());await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索影视'}).props.onChangeText('关键词'));await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索影视'}).props.onSubmitEditing());
 expect(mockPage).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({query:'关键词'}));
 await ReactTestRenderer.act(async()=>tree.unmount());broken.mockRestore();
});

test('本地媒体库不可读时首页仍加载远程分类，搜索仍能提交并保留会话历史',async()=>{
 const read=jest.spyOn(mediaStore,'searches').mockImplementation(()=>{throw Error('媒体库数据损坏');}),write=jest.spyOn(mediaStore,'addSearch').mockImplementation(()=>{throw Error('媒体库数据损坏');});
 mockHomeCategories.mockResolvedValue([{id:'movie',name:'电影'}]);mockHomePage.mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});
 mockPage.mockReset().mockImplementation(async(_source,options)=>({items:(options as {query?:string}).query?[demoMedia[1]]:[],page:1,hasMore:false}));
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 余晖计划'}).length).toBeGreaterThan(0);expect(mockHomePage).toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索'}).props.onPress());
 await ReactTestRenderer.act(async()=>{const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});input.props.onChangeText('星际');});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索影视'}).props.onSubmitEditing());
 expect(mockPage).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({query:'星际'}));expect(tree.root.findAllByProps({accessibilityLabel:'打开 雾城档案'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'清除搜索'}).props.onPress());expect(tree.root.findAllByType(Text).some(item=>item.props.children==='星际')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());read.mockRestore();write.mockRestore();
});

test('最近搜索可横向浏览，键盘打开时选择末尾记录仍提交搜索',async()=>{
 const history=Array.from({length:12},(_,index)=>`历史关键词${index+1}`);
 const read=jest.spyOn(mediaStore,'searches').mockReturnValue(history);
 mockPage.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索'}).props.onPress());
 const list=tree.root.findByProps({testID:'search-history-list'});
 expect(list.props.horizontal).toBe(true);expect(list.props.keyboardShouldPersistTaps).toBe('handled');
 const last=list.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children===history[11]));
 expect(last).toBeDefined();await ReactTestRenderer.act(async()=>last!.props.onPress());
 expect(mockPage).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({query:history[11]}));
 await ReactTestRenderer.act(async()=>tree.unmount());read.mockRestore();
});

test('单个子分类失败不阻断其他分类，重试后恢复',async()=>{
 jest.useFakeTimers();mockPage.mockImplementation(async(_source,options)=>{if(options.categoryIds?.[0]==='cn')throw Error('offline');return {items:options.categoryIds?.[0]==='kr'?[{...demoMedia[1],id:'kr-media'}]:[],page:1,hasMore:false};});let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const control=(role:string,label:string)=>tree!.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 await ReactTestRenderer.act(async()=>{control('tab','片库')!.props.onPress();});await ReactTestRenderer.act(async()=>{control('button','剧集')!.props.onPress();});
 expect(control('button','重试 国产剧')).toBeDefined();expect(control('button','韩国剧 雾城档案')).toBeDefined();
 mockPage.mockImplementation(async(_source,options)=>({items:options.categoryIds?.[0]==='cn'?[{...demoMedia[0],id:'cn-media'}]:[],page:1,hasMore:false}));
 await ReactTestRenderer.act(async()=>{control('button','重试 国产剧')!.props.onPress();});expect(control('button','国产剧 余晖计划')).toBeDefined();
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('提交新搜索后立即移除旧结果，等待新请求时不可误点',async()=>{
 jest.useFakeTimers();let release:(value:{items:typeof demoMedia[number][];page:number;hasMore:boolean})=>void=()=>{};
 mockPage.mockImplementation(async(_source,options)=>{if((options as {query?:string}).query)return new Promise(resolve=>{release=resolve;});return {items:[{...demoMedia[0],id:'old'}],page:1,hasMore:false};});
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const controls=(role:string,label:string)=>tree!.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 await ReactTestRenderer.act(async()=>{controls('button','搜索')!.props.onPress();});
 const input=tree!.root.findAllByProps({accessibilityLabel:'搜索影视'})[0];
 await ReactTestRenderer.act(async()=>{input.props.onChangeText('星际');});
 await ReactTestRenderer.act(async()=>{input.props.onSubmitEditing();});
 const list=tree!.root.findAll(node=>node.props.keyboardShouldPersistTaps==='handled' && Array.isArray(node.props.data))[0];
 expect(list.props.data).toEqual([]);
 await ReactTestRenderer.act(async()=>{release({items:[{...demoMedia[1],id:'new'}],page:1,hasMore:false});await Promise.resolve();});
 expect(list.props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['new']);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('编辑已提交搜索词时恢复浏览，迟到的搜索结果不能覆盖浏览',async()=>{
 jest.useFakeTimers();let finishSearch:(value:{items:typeof demoMedia[number][];page:number;hasMore:boolean})=>void=()=>{},finishBrowse:(value:{items:typeof demoMedia[number][];page:number;hasMore:boolean})=>void=()=>{};let browseCalls=0;
 mockPage.mockImplementation(async(_source,options)=>{const query=(options as {query?:string}).query;if(query)return new Promise(resolve=>{finishSearch=resolve;});if(++browseCalls>=3)return new Promise(resolve=>{finishBrowse=resolve;});return {items:[{...demoMedia[0],id:'browse-before'}],page:1,hasMore:false};});
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(label:string)=>tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 await ReactTestRenderer.act(async()=>{button('搜索')!.props.onPress();});const input=tree!.root.findAllByProps({accessibilityLabel:'搜索影视'})[0];
 await ReactTestRenderer.act(async()=>{input.props.onChangeText('星际');});await ReactTestRenderer.act(async()=>{input.props.onSubmitEditing();});await ReactTestRenderer.act(async()=>{input.props.onChangeText('星际迷航');});
 const list=tree!.root.findAll(node=>node.props.keyboardShouldPersistTaps==='handled'&&Array.isArray(node.props.data))[0];expect(input.props.value).toBe('星际迷航');expect(list.props.data).toEqual([]);
 await ReactTestRenderer.act(async()=>{finishSearch({items:[{...demoMedia[1],id:'stale'}],page:1,hasMore:false});await Promise.resolve();});expect(list.props.data).toEqual([]);
 await ReactTestRenderer.act(async()=>{finishBrowse({items:[{...demoMedia[0],id:'browse-new'}],page:1,hasMore:false});await Promise.resolve();});expect(list.props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['browse-new']);
 await ReactTestRenderer.act(async()=>{button('清除搜索')!.props.onPress();});expect(input.props.value).toBe('');expect(list.props.data).toEqual([]);await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});


test('Android 返回键关闭搜索并保留小程序',async()=>{
 jest.useFakeTimers();mockPage.mockImplementation(async()=>({items:[],page:1,hasMore:false}));let handler:(()=>boolean)|undefined;const remove=jest.fn(),spy=jest.spyOn(BackHandler,'addEventListener').mockImplementation(((_event:string,callback:()=>boolean)=>{handler=callback;return {remove};}) as never);let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});const search=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel==='搜索');await ReactTestRenderer.act(async()=>{search!.props.onPress();});expect(handler).toBeDefined();expect(tree!.root.findAllByProps({accessibilityLabel:'搜索影视'}).length).toBeGreaterThan(0);await ReactTestRenderer.act(async()=>{expect(handler!()).toBe(true);});expect(tree!.root.findAllByProps({accessibilityLabel:'搜索影视'})).toHaveLength(0);expect(remove).toHaveBeenCalled();await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});spy.mockRestore();jest.useRealTimers();
});

test('片库下拉刷新使旧分页失效，旧响应不能解除新分页的并发保护',async()=>{
 const first={...demoMedia[0],id:'first'},fresh={...demoMedia[1],id:'fresh'},old={...demoMedia[2],id:'old-page'},next={...demoMedia[3],id:'new-page'};
 let finishOld:(value:unknown)=>void=()=>{},finishFresh:(value:unknown)=>void=()=>{},finishNext:(value:unknown)=>void=()=>{};
 const oldRequest=new Promise(resolve=>{finishOld=resolve;}),refreshRequest=new Promise(resolve=>{finishFresh=resolve;}),nextRequest=new Promise(resolve=>{finishNext=resolve;});
 mockPage.mockReset();mockPage.mockResolvedValueOnce({items:[first],page:1,hasMore:true}).mockReturnValueOnce(oldRequest as never).mockReturnValueOnce(refreshRequest as never).mockReturnValueOnce(nextRequest as never);
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const tab=tree!.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.props.accessibilityLabel==='片库')!;await ReactTestRenderer.act(async()=>tab.props.onPress());
 const list=()=>tree!.root.findAll(node=>node.props.keyboardShouldPersistTaps==='handled'&&Array.isArray(node.props.data))[0];
 expect(tree!.root.findAllByProps({testID:'browse-pagination-footer'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>list().props.onEndReached());await ReactTestRenderer.act(async()=>list().props.onRefresh());
 expect(list().props.refreshing).toBe(true);expect(list().props.data).toEqual([]);expect(tree!.root.findAllByProps({accessibilityLabel:'正在加载资源库'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{finishFresh({items:[fresh],page:1,hasMore:true});await refreshRequest;});expect(list().props.refreshing).toBe(false);expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['fresh']);
 await ReactTestRenderer.act(async()=>list().props.onEndReached());expect(mockPage).toHaveBeenCalledTimes(4);expect(tree!.root.findAllByProps({testID:'browse-pagination-footer'}).length).toBeGreaterThan(0);expect(tree!.root.findAllByProps({accessibilityLabel:'正在加载资源库'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{finishOld({items:[old],page:2,hasMore:false});await oldRequest;});await ReactTestRenderer.act(async()=>list().props.onEndReached());expect(mockPage).toHaveBeenCalledTimes(4);
 await ReactTestRenderer.act(async()=>{finishNext({items:[next],page:2,hasMore:false});await nextRequest;});expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['fresh','new-page']);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('片库首屏和后续分页去重，下一页失败保留内容并允许单独重试',async()=>{
 const a={...demoMedia[0],id:'a'},b={...demoMedia[1],id:'b'},c={...demoMedia[2],id:'c'};
 mockPage.mockReset();mockPage.mockResolvedValueOnce({items:[a,a,b],page:1,hasMore:true}).mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({items:[b,c,c],page:2,hasMore:false});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.props.accessibilityLabel==='片库')!.props.onPress());
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
 expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['a','b']);
 await ReactTestRenderer.act(async()=>list().props.onEndReached());expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['a','b']);
 const retry=tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(child=>child.props.children==='下一页加载失败'))!;expect(retry).toBeDefined();
 await ReactTestRenderer.act(async()=>list().props.onEndReached());expect(mockPage).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>retry.props.onPress());expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['a','b','c']);expect(mockPage).toHaveBeenCalledTimes(3);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('关键词搜索首屏也按影片 ID 去重',async()=>{
 const result={...demoMedia[0],id:'duplicate'};mockPage.mockReset();mockPage.mockImplementation(async(_source,options)=>({items:(options as {query?:string}).query?[result,result]:[],page:1,hasMore:false}));
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel==='搜索')!.props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'搜索影视'})[0].props.onChangeText('测试'));
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'搜索影视'})[0].props.onSubmitEditing());
 const list=tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;expect(list.props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['duplicate']);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('搜索时切换分类立即移除旧结果，等待新分类返回',async()=>{
 const old={...demoMedia[0],id:'old-search'},fresh={...demoMedia[1],id:'fresh-search'};let finish!:(value:unknown)=>void;
 const pending=new Promise(resolve=>{finish=resolve;});mockPage.mockReset();mockPage.mockImplementation(async(_source,options)=>{const value=options as {query?:string;categoryIds?:string[]};if(value.query&&value.categoryIds?.length)return pending as never;return {items:value.query?[old]:[],page:1,hasMore:false};});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>child.props.children===label))!;
 await ReactTestRenderer.act(async()=>button('搜索').props.onPress());await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'搜索影视'})[0].props.onChangeText('关键词'));
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'搜索影视'})[0].props.onSubmitEditing());
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['old-search']);
 await ReactTestRenderer.act(async()=>button('剧集').props.onPress());expect(list().props.data).toEqual([]);
 await ReactTestRenderer.act(async()=>{finish({items:[fresh],page:1,hasMore:false});await pending;});expect(list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['fresh-search']);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('首页下拉刷新保留已显示内容并等待最新请求',async()=>{
 let finish:(value:unknown)=>void=()=>{};const pending=new Promise(resolve=>{finish=resolve;});mockPage.mockReset().mockResolvedValue({items:[{...demoMedia[2],id:'browse-only'}],page:1,hasMore:false});mockHomeCategories.mockResolvedValue([{id:'movie',name:'电影'}]);mockHomePage.mockResolvedValueOnce({items:[{...demoMedia[0],id:'old'}],page:1,hasMore:false}).mockReturnValueOnce(pending);
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const scroll=()=>tree!.root.findAll(node=>node.props.refreshControl&&node.props.refreshControl.props.onRefresh)[0];
 expect(tree!.root.findAllByProps({accessibilityLabel:'立即播放 余晖计划'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>scroll().props.refreshControl.props.onRefresh());expect(scroll().props.refreshControl.props.refreshing).toBe(true);expect(tree!.root.findAllByProps({accessibilityLabel:'正在刷新首页'}).length).toBeGreaterThan(0);expect(tree!.root.findAllByProps({accessibilityLabel:'立即播放 余晖计划'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{finish({items:[{...demoMedia[1],id:'new'}],page:1,hasMore:false});await pending;});expect(scroll().props.refreshControl.props.refreshing).toBe(false);expect(tree!.root.findAllByProps({accessibilityLabel:'正在刷新首页'})).toHaveLength(0);expect(tree!.root.findAllByProps({accessibilityLabel:'立即播放 雾城档案'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('子分类下拉刷新等待所有子分类，并保留刷新中的已有结果',async()=>{
 mockPage.mockReset();mockPage.mockImplementation(async(_source,options)=>({items:options.categoryIds?.[0]==='cn'?[{...demoMedia[0],id:'cn-old'}]:options.categoryIds?.[0]==='kr'?[{...demoMedia[1],id:'kr-old'}]:[],page:1,hasMore:false}));
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const control=(role:string,label:string)=>tree!.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 await ReactTestRenderer.act(async()=>control('tab','片库')!.props.onPress());await ReactTestRenderer.act(async()=>control('button','剧集')!.props.onPress());
 let finishCn:(value:unknown)=>void=()=>{},finishKr:(value:unknown)=>void=()=>{};const cn=new Promise(resolve=>{finishCn=resolve;}),kr=new Promise(resolve=>{finishKr=resolve;});
 mockPage.mockImplementation(async(_source,options)=>options.categoryIds?.[0]==='cn'?cn as never:kr as never);
 const list=()=>tree!.root.findAll(node=>node.props.keyboardShouldPersistTaps==='handled'&&Array.isArray(node.props.data))[0];
 await ReactTestRenderer.act(async()=>list().props.onRefresh());expect(list().props.refreshing).toBe(true);expect(control('button','国产剧 余晖计划')).toBeDefined();expect(control('button','韩国剧 雾城档案')).toBeDefined();
 await ReactTestRenderer.act(async()=>{finishCn({items:[],page:1,hasMore:false});await cn;});expect(list().props.refreshing).toBe(true);
 await ReactTestRenderer.act(async()=>{finishKr({items:[],page:1,hasMore:false});await kr;});expect(list().props.refreshing).toBe(false);expect(control('button','韩国剧 雾城档案')).toBeUndefined();
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('首页首次加载失败后提供重试并恢复内容',async()=>{
 mockPage.mockReset().mockResolvedValue({items:[demoMedia[1]],page:1,hasMore:false});mockHomeCategories.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce([{id:'movie',name:'电影'}]);mockHomePage.mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const retry=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='重新加载'));
 expect(retry).toBeDefined();await ReactTestRenderer.act(async()=>retry!.props.onPress());expect(tree!.root.findAllByProps({accessibilityLabel:'立即播放 余晖计划'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('首页无内容时先展示加载状态，请求结束后展示原版空状态',async()=>{
 let finish!:(value:unknown[])=>void;const categories=new Promise<unknown[]>(resolve=>{finish=resolve;});mockHomeCategories.mockReturnValueOnce(categories);
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const titles=()=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join('');
 const progress=()=>tree.root.findAllByProps({accessibilityLabel:'正在刷新首页'});
 expect(progress().length).toBeGreaterThan(0);
 expect(titles()).toContain('正在加载内容');await ReactTestRenderer.act(async()=>{finish([]);await categories;});
 expect(progress()).toHaveLength(0);expect(titles()).toContain('还没有可展示的内容');expect(titles()).not.toContain('正在加载内容');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('首页刷新不等待片库的慢请求，推荐始终来自首页分类',async()=>{
 let finishBrowse!:(value:unknown)=>void;const browse=new Promise(resolve=>{finishBrowse=resolve;});
 mockPage.mockReset().mockReturnValueOnce(browse as never);
 mockHomeCategories.mockResolvedValue([{id:'movie',name:'电影'}]);mockHomePage.mockResolvedValueOnce({items:[demoMedia[0]],page:1,hasMore:false}).mockResolvedValueOnce({items:[demoMedia[1]],page:1,hasMore:false});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const scroll=()=>tree.root.findAll(node=>node.props.refreshControl&&node.props.refreshControl.props.onRefresh)[0];
 expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 余晖计划'}).length).toBeGreaterThan(0);expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 纸翼飞行'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>scroll().props.refreshControl.props.onRefresh());expect(scroll().props.refreshControl.props.refreshing).toBe(false);expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 雾城档案'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{finishBrowse({items:[demoMedia[2]],page:1,hasMore:false});await browse;});expect(tree.root.findAllByProps({accessibilityLabel:'立即播放 雾城档案'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('片库进入搜索再返回后保留选中的分类及子分类内容',async()=>{
 mockPage.mockReset().mockImplementation(async(_source,options)=>({items:options.categoryIds?.[0]==='cn'?[{...demoMedia[0],id:'cn-media'}]:options.categoryIds?.[0]==='kr'?[{...demoMedia[1],id:'kr-media'}]:[],page:1,hasMore:false}));
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const control=(role:string,label:string)=>tree.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>String(text.props.children).replace(/^✓ /,'')===label));
 await ReactTestRenderer.act(async()=>control('tab','片库')!.props.onPress());await ReactTestRenderer.act(async()=>control('button','剧集')!.props.onPress());
 expect(control('button','国产剧 余晖计划')).toBeDefined();await ReactTestRenderer.act(async()=>control('button','搜索')!.props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索影视'}).props.onChangeText('关键词'));
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索影视'}).props.onSubmitEditing());
 await ReactTestRenderer.act(async()=>control('button','‹ 返回')!.props.onPress());
 expect(control('button','剧集')!.findAllByType(Text).some(text=>text.props.children==='剧集')).toBe(true);expect(control('button','国产剧 余晖计划')).toBeDefined();expect(control('button','韩国剧 雾城档案')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('搜索返回片库恢复已加载的分页，迟到的搜索响应不会覆盖片库',async()=>{
 const first={...demoMedia[0],id:'first'},second={...demoMedia[1],id:'second'},stale={...demoMedia[2],id:'stale-search'};let finish!:(value:unknown)=>void;
 const pending=new Promise(resolve=>{finish=resolve;});mockPage.mockReset().mockImplementation(async(_source,options)=>{const value=options as {query?:string;page?:number};if(value.query)return pending as never;return {items:value.page===2?[second]:[first],page:value.page??1,hasMore:value.page!==2};});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label))!;
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
 const ids=()=>list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());await ReactTestRenderer.act(async()=>list().props.onEndReached());expect(ids()).toEqual(['first','second']);
 await ReactTestRenderer.act(async()=>button('搜索').props.onPress());const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});await ReactTestRenderer.act(async()=>input.props.onChangeText('关键词'));await ReactTestRenderer.act(async()=>input.props.onSubmitEditing());
 await ReactTestRenderer.act(async()=>button('‹ 返回').props.onPress());expect(ids()).toEqual(['first','second']);
 await ReactTestRenderer.act(async()=>{finish({items:[stale],page:1,hasMore:false});await pending;});expect(ids()).toEqual(['first','second']);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('搜索期间中断的片库分页在返回后重新加载，旧分页响应不能覆盖',async()=>{
 const first={...demoMedia[0],id:'first'},stale={...demoMedia[1],id:'stale'},fresh={...demoMedia[2],id:'fresh'};let finishOld!:(value:unknown)=>void,finishNew!:(value:unknown)=>void;
 const oldPage=new Promise(resolve=>{finishOld=resolve;}),newPage=new Promise(resolve=>{finishNew=resolve;});let pageTwoCalls=0;
 mockPage.mockReset().mockImplementation(async(_source,options)=>{const value=options as {page?:number};if(value.page===2)return (++pageTwoCalls===1?oldPage:newPage) as never;return {items:[first],page:1,hasMore:true};});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label))!;
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;const ids=()=>list().props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());await ReactTestRenderer.act(async()=>list().props.onEndReached());
 await ReactTestRenderer.act(async()=>button('搜索').props.onPress());await ReactTestRenderer.act(async()=>button('‹ 返回').props.onPress());expect(pageTwoCalls).toBe(2);expect(ids()).toEqual(['first']);
 await ReactTestRenderer.act(async()=>{finishOld({items:[stale],page:2,hasMore:false});await oldPage;});expect(ids()).toEqual(['first']);
 await ReactTestRenderer.act(async()=>{finishNew({items:[fresh],page:2,hasMore:false});await newPage;});expect(ids()).toEqual(['first','fresh']);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('返回片库等布局尺寸足够后恢复之前的滚动位置',async()=>{
 mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});const scroll=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label))!;
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());
 await ReactTestRenderer.act(async()=>list().props.onScroll({nativeEvent:{contentOffset:{y:300}}}));
 await ReactTestRenderer.act(async()=>button('搜索').props.onPress());await ReactTestRenderer.act(async()=>button('‹ 返回').props.onPress());
 await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{height:500}}});list().props.onContentSizeChange(320,600);});expect(scroll).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>list().props.onContentSizeChange(320,1000));expect(scroll).toHaveBeenCalledWith({offset:300,animated:false});
 await ReactTestRenderer.act(async()=>tree.unmount());scroll.mockRestore();
});

test('最近搜索清除仅移除当前搜索页的临时记录，已保存记录在重新打开后仍可见',async()=>{
 let stored=['原有词'];const read=jest.spyOn(mediaStore,'searches').mockImplementation(()=>stored),write=jest.spyOn(mediaStore,'addSearch').mockImplementation(value=>{stored=[value,...stored.filter(item=>item!==value)];});
 mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 const text=()=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
 await ReactTestRenderer.act(async()=>button('搜索')!.props.onPress());expect(text()).toContain('最近搜索');expect(text()).toContain('原有词');expect(text()).toContain('全部资源库');
 const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});await ReactTestRenderer.act(async()=>input.props.onChangeText('新词'));await ReactTestRenderer.act(async()=>input.props.onSubmitEditing());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'清除搜索'}).props.onPress());expect(text()).toContain('新词');
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'清除最近搜索'}).props.onPress());expect(text()).not.toContain('新词');expect(text()).toContain('原有词');expect(stored).toEqual(['新词','原有词']);
 await ReactTestRenderer.act(async()=>button('‹ 返回')!.props.onPress());await ReactTestRenderer.act(async()=>button('搜索')!.props.onPress());expect(text()).toContain('新词');expect(text()).toContain('原有词');
 await ReactTestRenderer.act(async()=>tree.unmount());read.mockRestore();write.mockRestore();
});

test('搜索页子分类保持独立默认比例，不把片库图片尺寸传给详情',async()=>{
 mockPage.mockReset().mockImplementation(async(_source,options)=>({items:options.categoryIds?.[0]==='kr'?[demoMedia[1]]:[],page:1,hasMore:false}));mockNavigate.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const control=(role:string,label:string)=>tree.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>String(text.props.children).replace(/^✓ /,'')===label));
 await ReactTestRenderer.act(async()=>control('tab','片库')!.props.onPress());await ReactTestRenderer.act(async()=>control('button','图片尺寸：3:4')!.props.onPress());await ReactTestRenderer.act(async()=>control('radio','16:9')!.props.onPress());
 await ReactTestRenderer.act(async()=>control('button','搜索')!.props.onPress());await ReactTestRenderer.act(async()=>control('button','剧集')!.props.onPress());
 await ReactTestRenderer.act(async()=>control('button','查看全部 韩国剧')!.props.onPress());
 const [,params]=mockNavigate.mock.calls.at(-1)!;expect(params).toEqual(expect.objectContaining({title:'韩国剧',imageAspectRatio:3/4}));expect(params).not.toHaveProperty('detailImageAspectRatio');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('图片尺寸面板保留当前选择，支持遮罩和从列表顶部下拉关闭',async()=>{
 mockPage.mockReset().mockResolvedValue({items:[],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());
 let handlers!:Parameters<typeof PanResponder.create>[0];const create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{handlers=config;return create(config);});
 const animation={start:(callback?:(result:{finished:boolean})=>void)=>callback?.({finished:true}),stop:jest.fn(),reset:jest.fn()};const timing=jest.spyOn(Animated,'timing').mockReturnValue(animation),spring=jest.spyOn(Animated,'spring').mockReturnValue(animation);
 const open=()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'图片尺寸：3:4'}).props.onPress();
 await ReactTestRenderer.act(async()=>open());expect(tree.root.findByProps({accessibilityRole:'radio',accessibilityLabel:'3:4'}).props.accessibilityState.checked).toBe(true);
 tree.root.findAllByProps({testID:'ratio-picker-sheet'})[0].props.onLayout({nativeEvent:{layout:{height:300}}});const scroll=tree.root.findAllByProps({testID:'ratio-picker-scroll'})[0],gesture=(dx:number,dy:number,vy=0)=>({dx,dy,vy} as never),event={} as never;
 scroll.props.onScroll({nativeEvent:{contentOffset:{y:30}}});expect(handlers.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);
 scroll.props.onScroll({nativeEvent:{contentOffset:{y:0}}});expect(handlers.onMoveShouldSetPanResponderCapture!(event,gesture(2,30))).toBe(true);
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderRelease!(event,gesture(0,30));});expect(tree.root.findAllByProps({testID:'ratio-picker-sheet'}).length).toBeGreaterThan(0);expect(spring).toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderRelease!(event,gesture(0,160));});expect(tree.root.findAllByProps({testID:'ratio-picker-sheet'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>open());await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'关闭图片尺寸'}).props.onPress());expect(tree.root.findAllByProps({testID:'ratio-picker-sheet'})).toHaveLength(0);
 expect(tree.root.findByProps({accessibilityLabel:'图片尺寸：3:4'})).toBeDefined();await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();spring.mockRestore();
});

test('无观看记录时首页只通过立即播放按钮打开精选详情',async()=>{
 mockNavigate.mockClear();mockHomeCategories.mockResolvedValue([{id:'movie',name:'电影'}]);mockHomePage.mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 expect(tree.root.findByProps({testID:'home-hero'}).props.onPress).toBeUndefined();
 const action=tree.root.findByProps({testID:'home-hero-action'});expect(action.props.accessibilityLabel).toBe('立即播放 余晖计划');
 await ReactTestRenderer.act(async()=>action.props.onPress());expect(mockNavigate).toHaveBeenCalledWith('Details',{media:demoMedia[0]});
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('子分类按原版区分初次加载、空结果和已有内容刷新',async()=>{
 let finishCn!:(value:unknown)=>void,finishKr!:(value:unknown)=>void,finishRefresh!:(value:unknown)=>void;
 const pendingCn=new Promise(resolve=>{finishCn=resolve;}),pendingKr=new Promise(resolve=>{finishKr=resolve;}),pendingRefresh=new Promise(resolve=>{finishRefresh=resolve;});let refresh=false;
 mockPage.mockReset().mockImplementation(async(_source,options)=>{const id=options.categoryIds?.[0];if(id==='cn')return refresh?pendingRefresh as never:pendingCn as never;if(id==='kr')return pendingKr as never;return {items:[],page:1,hasMore:false};});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label))!;
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.props.accessibilityLabel==='片库')!.props.onPress());await ReactTestRenderer.act(async()=>button('剧集').props.onPress());
 expect(tree.root.findByProps({testID:'subcategory-loading-国产剧'})).toBeDefined();expect(tree.root.findByProps({testID:'subcategory-国产剧'}).findAllByType(FlatList)).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{finishCn({items:[demoMedia[0]],page:1,hasMore:false});finishKr({items:[],page:1,hasMore:false});await Promise.all([pendingCn,pendingKr]);});
 expect(tree.root.findByProps({testID:'subcategory-empty-韩国剧'}).findAllByType(Text)[0].props.children.join('')).toBe('韩国剧暂无内容');expect(tree.root.findByProps({testID:'subcategory-国产剧'}).findAllByType(FlatList).length).toBeGreaterThan(0);
 refresh=true;const list=tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;await ReactTestRenderer.act(async()=>list.props.onRefresh());
 expect(tree.root.findAllByProps({accessibilityLabel:'国产剧正在刷新'}).length).toBeGreaterThan(0);expect(tree.root.findAllByProps({testID:'subcategory-loading-国产剧'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{finishRefresh({items:[demoMedia[0]],page:1,hasMore:false});await pendingRefresh;});expect(tree.root.findAllByProps({accessibilityLabel:'国产剧正在刷新'})).toHaveLength(0);
 mockPage.mockImplementation(async(_source,options)=>{if(options.categoryIds?.[0]==='cn')throw Error('offline');return {items:[],page:1,hasMore:false};});
 await ReactTestRenderer.act(async()=>list.props.onRefresh());expect(tree.root.findByProps({testID:'subcategory-国产剧'}).findAllByType(FlatList).length).toBeGreaterThan(0);expect(tree.root.findAllByProps({testID:'subcategory-error-国产剧'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('刷新已有搜索结果时保留卡片，失败后也不替换为整页错误',async()=>{
 let failRefresh!:(reason:unknown)=>void;const pending=new Promise((_resolve,reject)=>{failRefresh=reject;});let searchCount=0;
 mockPage.mockReset().mockImplementation(async(_source,options)=>{if((options as {query?:string}).query){searchCount++;return searchCount===1?{items:[demoMedia[0]],page:1,hasMore:false}:pending as never;}return {items:[],page:1,hasMore:false};});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'搜索'}).props.onPress());const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});
 await ReactTestRenderer.act(async()=>input.props.onChangeText('测试'));await ReactTestRenderer.act(async()=>input.props.onSubmitEditing());
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
 expect(tree.root.findAllByProps({accessibilityLabel:'打开 余晖计划'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>list().props.onRefresh());expect(list().props.refreshing).toBe(true);expect(tree.root.findAllByProps({accessibilityLabel:'打开 余晖计划'}).length).toBeGreaterThan(0);expect(tree.root.findAllByProps({accessibilityLabel:'正在搜索'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{failRefresh(Error('offline'));await pending.catch(()=>{});});expect(list().props.refreshing).toBe(false);expect(tree.root.findAllByProps({accessibilityLabel:'打开 余晖计划'}).length).toBeGreaterThan(0);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='搜索暂时不可用，请稍后重试')).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('刷新片库首屏失败时显示原版错误状态而不是旧网格',async()=>{
 mockPage.mockReset().mockResolvedValueOnce({items:[demoMedia[0]],page:1,hasMore:false}).mockRejectedValueOnce(Error('offline'));
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.props.accessibilityLabel==='片库')!.props.onPress());
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;expect(list().props.data).toHaveLength(1);
 await ReactTestRenderer.act(async()=>list().props.onRefresh());expect(list().props.data).toHaveLength(0);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='资源库加载失败，请检查默认视频源后重试')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('底部导航浮在内容上，切换页面及从搜索返回后恢复各自的滚动位置',async()=>{
 mockPage.mockImplementation(async()=>({items:demoMedia,page:1,hasMore:false}));const scroll=jest.spyOn(ScrollView.prototype,'scrollTo').mockImplementation(()=>{}),scrollHome=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const choose=(name:string)=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:name});
 const home=()=>tree.root.findAllByType(FlatList).find(node=>node.props.testID==='home-feed')!;
 const profile=()=>tree.root.findAllByType(ScrollView).find(node=>node.findAllByType(Text).some(text=>text.props.children==='本地用户'))!;
 const nav=tree.root.findByProps({testID:'home-bottom-navigation'});expect(require('react-native').StyleSheet.flatten(nav.props.style).position).toBe('absolute');
 await ReactTestRenderer.act(async()=>home().props.onScroll({nativeEvent:{contentOffset:{y:225}}}));
 await ReactTestRenderer.act(async()=>choose('我的').props.onPress());
 await ReactTestRenderer.act(async()=>{profile().props.onLayout({nativeEvent:{layout:{height:500}}});profile().props.onContentSizeChange(400,1100);});
 await ReactTestRenderer.act(async()=>profile().props.onScroll({nativeEvent:{contentOffset:{y:150}}}));
 await ReactTestRenderer.act(async()=>choose('首页').props.onPress());
 await ReactTestRenderer.act(async()=>{home().props.onLayout({nativeEvent:{layout:{height:600}}});home().props.onContentSizeChange(400,1400);});
 expect(scrollHome).toHaveBeenCalledWith({offset:225,animated:false});expect(tree.root.findAllByProps({accessibilityLabel:'回到顶部'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>choose('我的').props.onPress());
 await ReactTestRenderer.act(async()=>{profile().props.onLayout({nativeEvent:{layout:{height:500}}});profile().props.onContentSizeChange(400,1100);});expect(scroll).toHaveBeenCalledWith({y:150,animated:false});
 await ReactTestRenderer.act(async()=>choose('首页').props.onPress());
 await ReactTestRenderer.act(async()=>{home().props.onLayout({nativeEvent:{layout:{height:600}}});home().props.onContentSizeChange(400,1400);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'搜索'}).props.onPress());expect(tree.root.findAllByProps({testID:'home-bottom-navigation'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'‹ 返回'}).props.onPress());
 await ReactTestRenderer.act(async()=>{home().props.onLayout({nativeEvent:{layout:{height:600}}});home().props.onContentSizeChange(400,1400);});expect(scrollHome).toHaveBeenCalledWith({offset:225,animated:false});
 // 内容变短后不能一直等待旧高度，应限制到可滚动范围并继续记录后续用户滚动。
 await ReactTestRenderer.act(async()=>choose('我的').props.onPress());await ReactTestRenderer.act(async()=>choose('首页').props.onPress());
 await ReactTestRenderer.act(async()=>{home().props.onLayout({nativeEvent:{layout:{height:600}}});home().props.onContentSizeChange(400,700);});expect(scrollHome).toHaveBeenCalledWith({offset:100,animated:false});
 await ReactTestRenderer.act(async()=>home().props.onScroll({nativeEvent:{contentOffset:{y:75}}}));await ReactTestRenderer.act(async()=>choose('我的').props.onPress());await ReactTestRenderer.act(async()=>choose('首页').props.onPress());
 await ReactTestRenderer.act(async()=>{home().props.onLayout({nativeEvent:{layout:{height:600}}});home().props.onContentSizeChange(400,1400);});expect(scrollHome).toHaveBeenCalledWith({offset:75,animated:false});
 await ReactTestRenderer.act(async()=>tree.unmount());scroll.mockRestore();scrollHome.mockRestore();
});

test('仅有全部分类时搜索页仍显示分类选择',async()=>{
 mockHomeCategories.mockResolvedValue([]);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'搜索'}).props.onPress());
 const selected=tree.root.findAllByProps({accessibilityRole:'button'}).find(item=>item.props.accessibilityState?.selected===true&&item.findAllByType(Text).some(text=>text.props.children==='全部'));
 expect(selected).toBeDefined();await ReactTestRenderer.act(async()=>tree.unmount());
});

test('离开首页后不会继续发起排队中的分类请求',async()=>{
 mockHomeCategories.mockResolvedValue([{id:'movie',name:'电影'},...Array.from({length:30},(_,i)=>({id:String(i),name:`分类${i}`,parentId:'movie'}))]);
 const pending:((value:{items:never[];page:number;hasMore:boolean})=>void)[]=[];
 mockHomePage.mockImplementation(()=>new Promise(resolve=>pending.push(resolve)));
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 expect(mockHomePage).toHaveBeenCalledTimes(12);
 await ReactTestRenderer.act(async()=>tree.unmount());
 await ReactTestRenderer.act(async()=>{pending.forEach(resolve=>resolve({items:[],page:1,hasMore:false}));});
 expect(mockHomePage).toHaveBeenCalledTimes(12);
});

test.each([
 ['请求超时','默认视频源请求超时，请在视频源中执行连通性测试后重试'],
 ['站点返回 HTTP 503','默认视频源返回了访问错误，请检查 API 地址和站点状态'],
 ['站点分类响应格式不正确','默认视频源未返回兼容的 JSON 数据，请检查站点接口类型'],
 ['站点返回的不是有效 JSON','默认视频源未返回兼容的 JSON 数据，请检查站点接口类型'],
 ['Network request failed','默认视频源无法加载，请检查连通性和配置'],
])('首页加载失败按原版分类，并隐藏请求细节 %s',async(reason,prompt)=>{
 mockHomeCategories.mockRejectedValueOnce(Error(reason+' https://private.test/path'));
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 try{
  const feed=tree.root.findAllByType(FlatList).find(node=>node.props.testID==='home-feed')!;
  expect(feed.props.ListHeaderComponentStyle).toMatchObject({flexGrow:1});
  expect(feed.props.contentContainerStyle.paddingBottom).toBeUndefined();
  const state=tree.root.findByProps({testID:'home-content-state'});
  expect(state.findAllByType(Text).map(node=>node.props.children)).toEqual(['内容加载失败',prompt,'重新加载']);
  expect(tree.root.findAllByProps({accessibilityLabel:'正在刷新首页'})).toHaveLength(0);
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());}
});

test('片库复用已经加载的分类，单独打开搜索不复用片库的图片和结果',async()=>{
 let offline=false;
 mockPage.mockReset().mockImplementation(async(_source,options)=>{
  if(!options.categoryIds?.length)return {items:[],page:1,hasMore:false};
  if(offline)throw Error('offline');
  return {items:[demoMedia[0]],page:1,hasMore:false};
 });
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const control=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 const press=(label:string)=>ReactTestRenderer.act(async()=>control(label)!.props.onPress());
 const requests=()=>mockPage.mock.calls.filter(([,o])=>o.categoryIds?.length).length;
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());
 await press('剧集');
 expect(requests()).toBe(2);
 await press('全部');
 await press('剧集');
 expect(requests()).toBe(2);
 expect(control('国产剧 余晖计划')).toBeDefined();
 await press('搜索');
 offline=true;
 await press('剧集');
 expect(requests()).toBe(4);
 expect(control('国产剧 余晖计划')).toBeUndefined();
 expect(tree.root.findByProps({testID:'subcategory-error-国产剧'})).toBeDefined();
 await press('‹ 返回');
 expect(control('国产剧 余晖计划')).toBeDefined();
 expect(requests()).toBe(4);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('片库打开搜索时先清空旧网格，按实际视口提前 360 加载，空态铺满剩余空间',async()=>{
 let finish!:(value:unknown)=>void;
 const pending=new Promise(resolve=>{finish=resolve;});
 mockPage.mockReset().mockResolvedValueOnce({items:[demoMedia[0]],page:1,hasMore:false}).mockReturnValueOnce(pending as never);
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 const list=()=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'片库'}).props.onPress());
 expect(list().props.data).toHaveLength(1);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'搜索'}).props.onPress());
 expect(list().props.data).toHaveLength(0);
 await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:380,height:600}}}));
 expect(list().props.onEndReachedThreshold).toBeCloseTo(.6);
 await ReactTestRenderer.act(async()=>{finish({items:[],page:1,hasMore:false});await pending;});
 expect(list().props.contentContainerStyle.flexGrow).toBe(1);
 expect(list().props.ListHeaderComponentStyle.flexGrow).toBe(1);
 expect(tree.root.findAllByType(Text).some(t=>t.props.children==='这个分类还没有内容')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
