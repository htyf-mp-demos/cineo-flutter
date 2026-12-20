import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {FlatList,ScrollView} from 'react-native';
import {HomeScreen} from '../src/ui/CatalogScreens';
import {MediaImage} from '../src/ui/MediaImage';
import {demoMedia} from '../src/core/demo';

const mockNavigate=jest.fn(),mockCategories=jest.fn(),mockRailPage=jest.fn();
const mockSource={id:'site',enabled:true,baseUrl:'https://example.test'};
const media=(id:string)=>({...demoMedia[0],id,sourceId:'site',title:id});
const mockFavorites=Array.from({length:100},(_,i)=>media(`favorite-${i}`));
const mockContinued=Array.from({length:100},(_,i)=>({media:media(`continue-${i}`),value:{mediaId:`continue-${i}`,positionMs:5000,durationMs:10000,updatedAt:i,isHidden:false},railProgress:.5}));
const categories=[{id:'movie',name:'电影'},{id:'tv',name:'电视剧'},{id:'cn',name:'国产剧',parentId:'tv'},{id:'kr',name:'韩国剧',parentId:'tv'},{id:'animation',name:'国产动漫'},{id:'short',name:'短剧'}];
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/catalog',()=>({Catalog:jest.fn().mockImplementation(()=>({page:async()=>({items:[],page:1,hasMore:false})}))}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({categories:()=>mockCategories(),listPage:(...args:unknown[])=>mockRailPage(...args)}))}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>[mockSource],defaultSource:()=>mockSource},sourceGroups:{list:()=>[]},homeRailCache:{read:()=>[],save:()=>{}},mediaStore:{homeSnapshot:()=>({searches:[],continued:mockContinued,favorites:mockFavorites})}}));
jest.mock('../src/ui/CircularLoadingIndicator',()=>({CircularLoadingIndicator:()=>null}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadCachedForMedia:async()=>undefined}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

beforeEach(()=>{
 jest.useFakeTimers();mockNavigate.mockReset();mockCategories.mockReset().mockResolvedValue(categories);
 mockRailPage.mockReset().mockImplementation(async(_source,{category})=>({items:Array.from({length:100},(_,i)=>media(`${category}-${i}`)),page:1,hasMore:false}));
});
afterEach(()=>jest.useRealTimers());

test('首页数据到达后只挂载附近栏目，滚动到底部仍能浏览全部内容',async()=>{
 let finish!:(value:typeof categories)=>void;
 mockCategories.mockReturnValueOnce(new Promise(resolve=>{finish=resolve;}));
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeScreen navigation={{navigate:mockNavigate} as never} route={{key:'Home',name:'Home'}}/>);});
 try{
  await ReactTestRenderer.act(async()=>{finish(categories);});
  expect(mockRailPage).toHaveBeenCalled();
  // 两个首批栏目各挂载四张卡片，加一张精选海报；屏幕外图片不应开始加载。
  expect(tree.root.findAllByType(MediaImage).length).toBeLessThanOrEqual(9);
  const feed=()=>tree.root.findAllByType(FlatList).find(node=>node.props.testID==='home-feed')!;
  expect(feed().props.data).toHaveLength(7);
  expect(tree.root.findAllByProps({accessibilityLabel:'短剧 short-0'})).toHaveLength(0);
  await ReactTestRenderer.act(async()=>{
   tree.root.findByProps({testID:'home-feed-header'}).props.onLayout({nativeEvent:{layout:{height:600}}});
  });
  const scroll=()=>tree.root.findAllByType(ScrollView).find(node=>node.props.testID==='home-feed')!;
  await ReactTestRenderer.act(async()=>{
   scroll().props.onLayout({nativeEvent:{layout:{width:400,height:600}}});
   scroll().props.onContentSizeChange(400,3644);
   scroll().props.onScroll({timeStamp:100,nativeEvent:{contentOffset:{x:0,y:3000},contentSize:{width:400,height:3644},layoutMeasurement:{width:400,height:600}}});
  });
  await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(200);});
  const last=tree.root.findAllByProps({accessibilityLabel:'短剧 short-0'})[0];
  expect(last).toBeDefined();
  await ReactTestRenderer.act(async()=>last.props.onPress());
  expect(mockNavigate).toHaveBeenCalledWith('Details',{media:expect.objectContaining({id:'short-0'})});
  const horizontal=tree.root.findAllByType(FlatList).find(node=>node.props.horizontal&&node.props.data[0]?.id==='short-0')!;
  await ReactTestRenderer.act(async()=>{
   horizontal.findAllByType(ScrollView)[0].props.onScroll({timeStamp:200,nativeEvent:{contentOffset:{x:1540,y:0},contentSize:{width:15428,height:322},layoutMeasurement:{width:400,height:322}}});
   scroll().props.onScroll({timeStamp:300,nativeEvent:{contentOffset:{x:0,y:0},contentSize:{width:400,height:3644},layoutMeasurement:{width:400,height:600}}});
  });
  await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(200);});
  expect(tree.root.findAllByType(FlatList).filter(node=>node.props.horizontal&&node.props.data[0]?.id==='short-0')).toHaveLength(0);
  await ReactTestRenderer.act(async()=>{
   scroll().props.onScroll({timeStamp:500,nativeEvent:{contentOffset:{x:0,y:3000},contentSize:{width:400,height:3644},layoutMeasurement:{width:400,height:600}}});
  });
  await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(200);});
  const restored=tree.root.findAllByType(FlatList).find(node=>node.props.horizontal&&node.props.data[0]?.id==='short-0')!;
  expect(restored.props.contentOffset).toEqual({x:1540,y:0});
  expect(tree.root.findAllByProps({accessibilityLabel:'短剧 short-10'}).length).toBeGreaterThan(0);
 }finally{await ReactTestRenderer.act(async()=>tree.unmount());}
});
