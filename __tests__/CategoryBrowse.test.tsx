import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {FlatList} from 'react-native';
import {CategoryBrowseScreen} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';
import {sourceGroups} from '../src/core/storage';

const mockPage=jest.fn();let mockCardFocus:(()=>void)|undefined;
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(()=>{mockCardFocus=callback;return callback();},[callback])};});
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({page:(...args:unknown[])=>mockPage(...args)}))}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[],defaultSource:()=>({id:'s',baseUrl:'https://example.test'})},sourceGroups:{list:()=>[]}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

test('完整分类滚动超过 360 后可回到顶部',async()=>{
 mockPage.mockReset();mockPage.mockResolvedValue({items:demoMedia,page:1,hasMore:false});
 const scroll=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 const list=()=>tree.root.findByType(FlatList),button=()=>tree.root.findAllByProps({accessibilityLabel:'回到顶部'});
 await ReactTestRenderer.act(async()=>list().props.onScroll({nativeEvent:{contentOffset:{y:360}}}));expect(button()).toHaveLength(0);
 await ReactTestRenderer.act(async()=>list().props.onScroll({nativeEvent:{contentOffset:{y:361}}}));expect(button().length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button()[0].props.onPress());expect(scroll).toHaveBeenCalledWith({offset:0,animated:true});
 await ReactTestRenderer.act(async()=>list().props.onScroll({nativeEvent:{contentOffset:{y:0}}}));expect(button()).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());scroll.mockRestore();
});

test('分类配置不可读时仍按请求的分类加载影片',async()=>{
 const broken=jest.spyOn(sourceGroups,'list').mockImplementation(()=>{throw Error('分类配置数据损坏');});mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 expect(mockPage).toHaveBeenCalledWith(expect.objectContaining({id:'s'}),expect.objectContaining({categoryIds:['1']}));expect(tree.root.findByType(FlatList).props.data).toEqual([demoMedia[0]]);
 await ReactTestRenderer.act(async()=>tree.unmount());broken.mockRestore();
});

test('接近底部多次触发时只请求一次下一页',async()=>{
 jest.useFakeTimers();
 const first={...demoMedia[0],id:'one'},second={...demoMedia[1],id:'two'};
 mockPage.mockReset();mockPage.mockResolvedValueOnce({items:[first],page:1,hasMore:true});
 let release:(value:unknown)=>void=()=>{};const next=new Promise(resolve=>{release=resolve;});mockPage.mockReturnValueOnce(next);
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 const list=tree!.root.findByType(FlatList);
 expect(tree!.root.findAllByProps({testID:'browse-pagination-footer'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{list.props.onEndReached();list.props.onEndReached();});
 expect(tree!.root.findAllByProps({testID:'browse-pagination-footer'}).length).toBeGreaterThan(0);
 expect(tree!.root.findAllByProps({accessibilityRole:'alert'}).map(node=>node.props.children)).toEqual([]);
 expect(mockPage).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>{release({items:[second],page:2,hasMore:false});await next;});
 expect(tree!.root.findByType(FlatList).props.data.map((item:{id:string})=>item.id)).toEqual(['one','two']);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('首次请求不把旧预览伪装成成功，失败后可重试',async()=>{
 let reject:(error:Error)=>void=()=>{};const pending=new Promise((_resolve,fail)=>{reject=fail;});mockPage.mockReset();mockPage.mockReturnValueOnce(pending);let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[{...demoMedia[0],id:'stale'}]}}}/>);});
 expect(tree!.root.findByType(FlatList).props.data).toEqual([]);
 await ReactTestRenderer.act(async()=>{reject(Error('offline'));await pending.catch(()=>{});});
 expect(tree!.root.findByType(FlatList).props.data).toEqual([]);expect(tree!.root.findAllByProps({accessibilityRole:'alert'}).some(node=>node.props.children==='资源加载失败，请稍后重试')).toBe(true);
 mockPage.mockResolvedValueOnce({items:[{...demoMedia[1],id:'fresh'}],page:1,hasMore:false});
 const retry=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(require('react-native').Text).some(child=>child.props.children==='重试'))!;
 await ReactTestRenderer.act(async()=>retry.props.onPress());expect(tree!.root.findByType(FlatList).props.data.map((item:{id:string})=>item.id)).toEqual(['fresh']);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('下拉刷新保留旧内容并使迟到的下一页失效',async()=>{
 const first={...demoMedia[0],id:'first'},stale={...demoMedia[1],id:'stale'},fresh={...demoMedia[2],id:'fresh'};
 let finishPage:(value:unknown)=>void=()=>{},finishRefresh:(value:unknown)=>void=()=>{};
 const page=new Promise(resolve=>{finishPage=resolve;}),refresh=new Promise(resolve=>{finishRefresh=resolve;});mockPage.mockReset();mockPage.mockResolvedValueOnce({items:[first],page:1,hasMore:true}).mockReturnValueOnce(page).mockReturnValueOnce(refresh);let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 const list=()=>tree!.root.findByType(FlatList);
 await ReactTestRenderer.act(async()=>list().props.onEndReached());
 await ReactTestRenderer.act(async()=>list().props.onRefresh());expect(list().props.refreshing).toBe(true);expect(list().props.data.map((item:{id:string})=>item.id)).toEqual(['first']);
 await ReactTestRenderer.act(async()=>{finishPage({items:[stale],page:2,hasMore:false});await page;});expect(list().props.data.map((item:{id:string})=>item.id)).toEqual(['first']);
 await ReactTestRenderer.act(async()=>{finishRefresh({items:[fresh],page:1,hasMore:false});await refresh;});expect(list().props.refreshing).toBe(false);expect(list().props.data.map((item:{id:string})=>item.id)).toEqual(['fresh']);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('刷新失败时保留现有分类内容，分页失败可单独重试',async()=>{
 const first={...demoMedia[0],id:'first'},second={...demoMedia[1],id:'second'};mockPage.mockReset();mockPage.mockResolvedValueOnce({items:[first],page:1,hasMore:true}).mockRejectedValueOnce(Error('offline')).mockRejectedValueOnce(Error('page failed')).mockResolvedValueOnce({items:[second],page:2,hasMore:false});let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 const list=()=>tree!.root.findByType(FlatList);await ReactTestRenderer.act(async()=>list().props.onRefresh());expect(list().props.data.map((item:{id:string})=>item.id)).toEqual(['first']);expect(list().props.refreshing).toBe(false);expect(tree!.root.findAllByProps({accessibilityRole:'alert'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>list().props.onEndReached());
 const retry=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(require('react-native').Text).some(child=>child.props.children==='下一页加载失败，重试'))!;
 expect(retry).toBeDefined();await ReactTestRenderer.act(async()=>retry.props.onPress());expect(list().props.data.map((item:{id:string})=>item.id)).toEqual(['first','second']);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('分类海报连点只打开一次，返回后可再次打开',async()=>{
 const navigate=jest.fn();mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 const card=()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:`打开 ${demoMedia[0].title}`});
 await ReactTestRenderer.act(async()=>{card().props.onPress();card().props.onPress();});expect(navigate).toHaveBeenCalledTimes(1);expect(card().props.accessibilityState.busy).toBe(true);expect(card().findByProps({testID:'card-opening-overlay'})).toBeDefined();
 await ReactTestRenderer.act(async()=>mockCardFocus!());expect(card().props.accessibilityState.busy).toBe(false);
 await ReactTestRenderer.act(async()=>card().props.onPress());expect(navigate).toHaveBeenCalledTimes(2);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('打开详情失败时解除海报的加载状态并可重试',async()=>{
 const navigate=jest.fn().mockImplementationOnce(()=>{throw Error('跳转失败');});mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
 const card=()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:`打开 ${demoMedia[0].title}`});await ReactTestRenderer.act(async()=>card().props.onPress());
 expect(card().props.accessibilityState.busy).toBe(false);expect(tree.root.findByProps({accessibilityRole:'alert'}).props.children).toBe('跳转失败');
 await ReactTestRenderer.act(async()=>card().props.onPress());expect(navigate).toHaveBeenCalledTimes(2);await ReactTestRenderer.act(async()=>tree.unmount());
});

test.each([
 ['默认竖屏','portrait' as const,undefined,.47],
 ['默认横屏','landscape' as const,undefined,1.18],
 ['用户选定比例','portrait' as const,3/4,undefined],
])('%s 网格保留原版海报与文本的尺寸关系',async(_name,coverMode,imageAspectRatio,cellRatio)=>{
 mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[],coverMode,imageAspectRatio}}}/>);});
 const list=tree.root.findByType(FlatList),poster=tree.root.findByProps({testID:'browse-card-poster'}),{width,height}=poster.props.style;
 expect(height).toBeCloseTo(imageAspectRatio?width/imageAspectRatio:width/cellRatio!-49);expect(tree.root.findByProps({testID:'category-fixed-header'})).toBeDefined();expect(list.findAllByProps({testID:'category-fixed-header'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test.each([
 ['搜索分类',undefined],
 ['片库分类',16/9],
])('%s 的列表和详情分别使用各自的图片比例',async(_name,detailImageAspectRatio)=>{
 const navigate=jest.fn();mockPage.mockReset().mockResolvedValue({items:[demoMedia[0]],page:1,hasMore:false});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'剧集',categoryIds:['1'],initialItems:[],imageAspectRatio:3/4,detailImageAspectRatio}}}/>);});
 const poster=tree.root.findByProps({testID:'browse-card-poster'}).props.style;expect(poster.height).toBeCloseTo(poster.width/(3/4));
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:`打开 ${demoMedia[0].title}`}).props.onPress());
 expect(navigate).toHaveBeenCalledWith('Details',{media:demoMedia[0],imageAspectRatio:detailImageAspectRatio});await ReactTestRenderer.act(async()=>tree.unmount());
});

test('414 点屏宽下普通分类两列，自选比例分类按原版为三列',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 const render=(imageAspectRatio?:number)=><CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[],imageAspectRatio}}}/>;
 try{Dimensions.set({window:{...window,width:414},screen:{...screen,width:414}});mockPage.mockReset().mockResolvedValue({items:demoMedia,page:1,hasMore:false});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});expect(tree!.root.findByType(FlatList).props.numColumns).toBe(2);
  await ReactTestRenderer.act(async()=>tree!.update(render(3/4)));expect(tree!.root.findByType(FlatList).props.numColumns).toBe(3);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('分类网格保留行间距但最后一行后不额外加间距',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:390},screen:{...screen,width:390}});mockPage.mockReset().mockResolvedValue({items:demoMedia.slice(0,3),page:1,hasMore:false});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
  expect(demoMedia.slice(0,3).map(media=>tree!.root.findByProps({accessibilityLabel:`打开 ${media.title}`}).props.style.marginBottom)).toEqual([18,18,0]);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('分类网格按页面可用宽度而非窗口宽度计算列数和海报宽度',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:414},screen:{...screen,width:414}});mockPage.mockReset().mockResolvedValue({items:demoMedia.slice(0,3),page:1,hasMore:false});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
  const list=()=>tree!.root.findByType(FlatList);expect(list().props.numColumns).toBe(2);
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}}));expect(list().props.numColumns).toBe(1);expect(tree!.root.findAllByProps({testID:'browse-card-poster'})[0].props.style.width).toBe(160);
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:414,height:600}}}));expect(list().props.numColumns).toBe(2);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('分类网格列数变化后恢复滚动位置，内容变短时限制到可滚动范围',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen'),scroll=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:390},screen:{...screen,width:390}});mockPage.mockReset().mockResolvedValue({items:demoMedia,page:1,hasMore:false});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});
  const list=()=>tree!.root.findByType(FlatList);
  await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}});list().props.onScroll({nativeEvent:{contentOffset:{y:500}}});});
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}}));expect(list().props.numColumns).toBe(1);
  await ReactTestRenderer.act(async()=>{list().props.onScroll({nativeEvent:{contentOffset:{y:0}}});list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}});list().props.onContentSizeChange(200,1800);});expect(scroll).toHaveBeenLastCalledWith({offset:500,animated:false});
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}}));
  await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}});list().props.onContentSizeChange(390,700);});expect(scroll).toHaveBeenLastCalledWith({offset:100,animated:false});
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());scroll.mockRestore();Dimensions.set({window,screen});}
});

test('列数变化后用户先手动滚动时，不再跳回旧位置',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen'),scroll=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:390},screen:{...screen,width:390}});mockPage.mockReset().mockResolvedValue({items:demoMedia,page:1,hasMore:false});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CategoryBrowseScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'电影',categoryIds:['1'],initialItems:[]}}}/>);});const list=()=>tree!.root.findByType(FlatList);
  await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}});list().props.onScroll({nativeEvent:{contentOffset:{y:500}}});});await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}}));
  await ReactTestRenderer.act(async()=>{list().props.onScrollBeginDrag();list().props.onScroll({nativeEvent:{contentOffset:{y:150}}});list().props.onLayout({nativeEvent:{layout:{width:200,height:600}}});list().props.onContentSizeChange(200,1800);});expect(scroll).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async()=>list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}}));await ReactTestRenderer.act(async()=>{list().props.onLayout({nativeEvent:{layout:{width:390,height:600}}});list().props.onContentSizeChange(390,1800);});expect(scroll).toHaveBeenCalledWith({offset:150,animated:false});
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());scroll.mockRestore();Dimensions.set({window,screen});}
});
