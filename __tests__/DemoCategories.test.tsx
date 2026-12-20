import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {FlatList,Keyboard,Text} from 'react-native';
import {HomeScreen} from '../src/ui/CatalogScreens';
import {demoMedia} from '../src/core/demo';

jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[],defaultSource:()=>undefined},sourceGroups:{list:()=>[]},homeRailCache:{read:()=>[],save:()=>{}},mediaStore:{homeSnapshot:()=>({searches:[],continued:[],favorites:[]}),searches:()=>[],addSearch:()=>{},continueWatching:()=>[],favorites:()=>[]}}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({}))}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>String(child.props.children).replace(/^✓ /,'')===label));
const tab=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.props.accessibilityLabel===label)!;
const list=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(FlatList).find(node=>node.props.keyboardShouldPersistTaps==='handled')!;

test('无默认源时片库和搜索显示原版演示分类并保留演示目录查询',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tab(tree,'片库').props.onPress());
 for(const label of ['全部','电影','剧集'])expect(button(tree,label)).toBeDefined();
 expect(button(tree,'全部')!.props.accessibilityState.selected).toBe(true);
 await ReactTestRenderer.act(async()=>button(tree,'电影')!.props.onPress());
 expect(button(tree,'电影')!.props.accessibilityState.selected).toBe(true);expect(button(tree,'全部')!.props.accessibilityState.selected).toBe(false);
 expect(list(tree).props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(demoMedia.map(item=>item.id));
 await ReactTestRenderer.act(async()=>button(tree,'搜索')!.props.onPress());
 for(const label of ['全部','电影','剧集'])expect(button(tree,label)).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree,'剧集')!.props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'搜索影视'})[0].props.onChangeText('雾城'));
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'搜索影视'})[0].props.onSubmitEditing());
 expect(list(tree).props.data.flatMap((row:{items:{id:string}[]})=>row.items).map((item:{id:string})=>item.id)).toEqual(['city-of-mist']);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('提交搜索后显示纵向结果、摘要及数量，重复点击不重复打开详情',async()=>{
 const dismiss=jest.spyOn(Keyboard,'dismiss');const navigate=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'搜索')!.props.onPress());
 const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});await ReactTestRenderer.act(async()=>input.props.onChangeText('雾城'));await ReactTestRenderer.act(async()=>input.props.onSubmitEditing());
 expect(list(tree).props.numColumns).toBe(1);expect(dismiss).toHaveBeenCalled();
 const text=tree.root.findAllByType(Text).map(item=>item.props.children).flat(Infinity).join(' ');expect(text).toContain('“雾城”的搜索结果 · 1');expect(text).toContain(demoMedia[1].description);expect(text).toContain('9.1 分');
 const result=button(tree,'打开 雾城档案')!;await ReactTestRenderer.act(async()=>{result.props.onPress();result.props.onPress();});
 expect(navigate).toHaveBeenCalledTimes(1);expect(navigate).toHaveBeenCalledWith('Details',{media:demoMedia[1]});expect(button(tree,'打开 雾城档案')!.props.accessibilityState.busy).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());dismiss.mockRestore();
});

test('无结果时展示搜索提示，清除后恢复浏览网格',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>button(tree,'搜索')!.props.onPress());const input=tree.root.findByProps({accessibilityLabel:'搜索影视'});
 await ReactTestRenderer.act(async()=>input.props.onChangeText('没有这个片名'));await ReactTestRenderer.act(async()=>input.props.onSubmitEditing());
 const text=()=>tree.root.findAllByType(Text).map(item=>item.props.children).flat(Infinity).join(' ');expect(text()).toContain('没有找到相关内容');expect(text()).toContain('换个关键词试试');expect(list(tree).props.numColumns).toBe(1);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'清除搜索'}).props.onPress());expect(list(tree).props.data.flatMap((row:{items:unknown[]})=>row.items)).toHaveLength(demoMedia.length);expect(text()).not.toContain('没有找到相关内容');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('片库海报防止重复打开并显示加载状态',async()=>{
 const navigate=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate} as never} route={{key:'Home',name:'Home'}}/>);});
 await ReactTestRenderer.act(async()=>tab(tree,'片库').props.onPress());const card=()=>button(tree,`打开 ${demoMedia[0].title}`)!;
 await ReactTestRenderer.act(async()=>{card().props.onPress();card().props.onPress();});expect(navigate).toHaveBeenCalledTimes(1);expect(card().props.accessibilityState).toEqual(expect.objectContaining({disabled:true,busy:true}));expect(card().findByProps({testID:'card-opening-overlay'})).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('414 点屏宽的片库与搜索使用各自的原版列数',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:414},screen:{...screen,width:414}});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
  await ReactTestRenderer.act(async()=>tab(tree!,'片库').props.onPress());expect(list(tree!).props.data[0].items).toHaveLength(3);
  await ReactTestRenderer.act(async()=>button(tree!,'搜索')!.props.onPress());expect(list(tree!).props.data[0].items).toHaveLength(2);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('片库网格末行不额外添加行间距',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:390},screen:{...screen,width:390}});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});await ReactTestRenderer.act(async()=>tab(tree!,'片库').props.onPress());
  expect(demoMedia.map(media=>button(tree!,`打开 ${media.title}`)!.props.style.marginBottom)).toEqual([18,18,18,18,0]);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test('片库网格跟随页面实际宽度而非设备窗口宽度',async()=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen');let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:414},screen:{...screen,width:414}});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});await ReactTestRenderer.act(async()=>tab(tree!,'片库').props.onPress());expect(list(tree!).props.data[0].items).toHaveLength(3);
  await ReactTestRenderer.act(async()=>list(tree!).props.onLayout({nativeEvent:{layout:{width:320,height:600}}}));expect(list(tree!).props.data[0].items).toHaveLength(2);expect(tree!.root.findAllByProps({testID:'browse-card-poster'})[0].props.style.width).toBe(134);
  await ReactTestRenderer.act(async()=>list(tree!).props.onLayout({nativeEvent:{layout:{width:414,height:600}}}));expect(list(tree!).props.data[0].items).toHaveLength(3);
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());Dimensions.set({window,screen});}
});

test.each(['片库','搜索'])('%s 列数变化后恢复滚动位置',async(mode)=>{
 const {Dimensions}=require('react-native');const window=Dimensions.get('window'),screen=Dimensions.get('screen'),scroll=jest.spyOn(FlatList.prototype,'scrollToOffset').mockImplementation(()=>{});let tree:ReactTestRenderer.ReactTestRenderer|undefined;
 try{Dimensions.set({window:{...window,width:414},screen:{...screen,width:414}});
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:jest.fn()} as never} route={{key:'Home',name:'Home'}}/>);});
  if(mode==='片库')await ReactTestRenderer.act(async()=>tab(tree!,'片库').props.onPress());else await ReactTestRenderer.act(async()=>button(tree!,'搜索')!.props.onPress());
  await ReactTestRenderer.act(async()=>{list(tree!).props.onLayout({nativeEvent:{layout:{width:414,height:600}}});list(tree!).props.onContentSizeChange(414,1800);});scroll.mockClear();
  await ReactTestRenderer.act(async()=>list(tree!).props.onScroll({nativeEvent:{contentOffset:{y:500}}}));
  await ReactTestRenderer.act(async()=>list(tree!).props.onLayout({nativeEvent:{layout:{width:200,height:600}}}));
  await ReactTestRenderer.act(async()=>{list(tree!).props.onScroll({nativeEvent:{contentOffset:{y:0}}});list(tree!).props.onLayout({nativeEvent:{layout:{width:200,height:600}}});list(tree!).props.onContentSizeChange(200,1800);});expect(scroll).toHaveBeenCalledWith({offset:500,animated:false});
 }finally{if(tree)await ReactTestRenderer.act(async()=>tree!.unmount());scroll.mockRestore();Dimensions.set({window,screen});}
});
