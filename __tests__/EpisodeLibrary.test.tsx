import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {FlatList,Image,StyleSheet,Text} from 'react-native';
import {EpisodeLibraryScreen,EpisodePreview} from '../src/ui/EpisodeLibrary';
import type {Episode,Media} from '../src/core/macCms';
import type {TmdbSeason} from '../src/core/tmdb';

let mockVisible=true,mockAdult=false,mockHideHistory=false;
const mockHistory=[{value:{mediaId:'movie',episodeId:'option-2',positionMs:50,durationMs:100,updatedAt:1,isHidden:false}}];
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/storage',()=>({mediaStore:{history:()=>mockHistory},sourceStore:{list:()=>[{id:'site',isAdult:mockAdult}]}}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>({visible:mockVisible,hideHistory:mockHideHistory})}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const option=(n:number)=>({id:`option-${n}`,sourceId:'site',label:`第${n}集`,url:`https://example.test/${n}.m3u8`,quality:'线路',isHls:true});
const episodes:Episode[]=[{id:'episode-2',title:'2',season:1,number:2,playbackOption:option(2)},{id:'episode-1',title:'1',season:1,number:1,playbackOption:option(1)},{id:'episode-3',title:'3',season:1,number:3}];
const media={id:'movie',sourceId:'site',sourceName:'站点',remoteId:'1',title:'剧集',description:'',year:2024,kind:'series',posterUrl:'poster',backdropUrl:'backdrop',genres:[],rating:0,durationMs:0,category:'剧集',categoryId:'',episodes,playbackOptions:[option(1),option(2)]} as Media;
const season:TmdbSeason={id:1,seasonNumber:1,name:'第一季',overview:'',posterUrl:'season-poster',episodes:[{id:2,seasonNumber:1,episodeNumber:2,name:'第二集标题',overview:'',stillUrl:'still-2',rating:8.5}]};
const navigation={goBack:jest.fn(),navigate:jest.fn()};
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(item=>item.props.accessibilityLabel===label)!;
const values=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(item=>item.props.children).flat(Infinity).join(' ');

test('剧集预览按集数排列，展示元数据和播放进度并使用对应地址',async()=>{
 const play=jest.fn();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodePreview episodes={episodes} season={season} poster="poster" history={mockHistory.map(item=>item.value)} onPlay={play}/>);});
 expect(tree!.root.findByType(FlatList).props.data.map((item:Episode)=>item.number)).toEqual([1,2,3]);
 expect(values(tree!)).toContain('第二集标题');
 expect(tree!.root.findAllByType(Image).some(image=>image.props.source.uri==='still-2')).toBe(true);
 expect(tree!.root.findAllByProps({accessibilityLabel:'观看进度 50%'}).length).toBeGreaterThan(0);
 expect(button(tree!,'播放第 3 集').props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>button(tree!,'播放第 2 集').findByType(Image).props.onError());
 expect(button(tree!,'播放第 2 集').findAllByProps({testID:'media-image-placeholder'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button(tree!,'播放第 2 集').props.onPress());
 expect(play).toHaveBeenCalledWith(option(2));
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('全部剧集支持正倒序、播放、返回顶部并在撤销成人授权时隐藏内容',async()=>{
 mockVisible=true;mockAdult=true;navigation.navigate.mockClear();let tree:ReactTestRenderer.ReactTestRenderer;
 const render=()=> <EpisodeLibraryScreen navigation={navigation as never} route={{key:'EpisodeLibrary',name:'EpisodeLibrary',params:{media,anchor:media,episodes,season,poster:'poster'}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 const list=()=>tree!.root.findByType(FlatList);
 expect(list().props.data.map((item:Episode)=>item.number)).toEqual([1,2,3]);
 expect(values(tree!)).toContain('第1季 · 全部剧集');expect(values(tree!)).toContain('第二集标题');
 expect(tree!.root.findAllByProps({accessibilityLabel:'观看进度 50%'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button(tree!,'切换为倒序').props.onPress());
 expect(list().props.data.map((item:Episode)=>item.number)).toEqual([3,2,1]);
 await ReactTestRenderer.act(async()=>button(tree!,'播放第 2 集').props.onPress());
 expect(navigation.navigate).toHaveBeenCalledWith('Player',{media,anchor:media,option:option(2)});
 await ReactTestRenderer.act(async()=>list().props.onScroll({nativeEvent:{contentOffset:{y:80}}}));
 expect(button(tree!,'返回顶部')).toBeDefined();
 mockVisible=false;await ReactTestRenderer.act(async()=>tree!.update(render()));
 expect(values(tree!)).toContain('此视频源需要先解锁');expect(values(tree!)).not.toContain('第二集标题');expect(tree!.root.findAllByType(FlatList)).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree!.unmount());mockAdult=false;mockVisible=true;
});

test('空白季海报按原应用回退到详情海报和背景图',async()=>{
 const noSeasonPoster={...season,posterUrl:'   ',episodes:[]};let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(poster:string)=><EpisodeLibraryScreen navigation={navigation as never} route={{key:'EpisodeLibrary',name:'EpisodeLibrary',params:{media,anchor:media,episodes:[episodes[0]],season:noSeasonPoster,poster}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render('  poster  '));});
 expect(tree.root.findByType(Image).props.source.uri).toBe('poster');
 await ReactTestRenderer.act(async()=>{tree.update(render('  '));});
 expect(tree.root.findByType(Image).props.source.uri).toBe('backdrop');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('零进度记录在全部剧集显示轨道，详情预览不显示进度条',async()=>{
 mockHistory[0].value.positionMs=0;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodePreview episodes={episodes} season={season} poster="poster" history={mockHistory.map(item=>item.value)} onPlay={jest.fn()}/>);});
 expect(tree.root.findAllByProps({accessibilityLabel:'观看进度 0%'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodeLibraryScreen navigation={navigation as never} route={{key:'EpisodeLibrary',name:'EpisodeLibrary',params:{media,anchor:media,episodes,season,poster:'poster'}}}/>);});
 expect(tree.root.findAllByProps({accessibilityLabel:'观看进度 0%'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.unmount());mockHistory[0].value.positionMs=50;
});

test('隐藏成人历史时剧集列表不展示旧进度，普通来源不受影响',async()=>{
 mockVisible=true;mockAdult=true;mockHideHistory=false;let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=()=><EpisodeLibraryScreen navigation={navigation as never} route={{key:'EpisodeLibrary',name:'EpisodeLibrary',params:{media,anchor:media,episodes,season,poster:'poster'}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});expect(tree.root.findAllByProps({accessibilityLabel:'观看进度 50%'}).length).toBeGreaterThan(0);
 mockHideHistory=true;await ReactTestRenderer.act(async()=>tree.update(render()));expect(tree.root.findAllByProps({accessibilityLabel:'观看进度 50%'})).toHaveLength(0);
 mockAdult=false;mockHideHistory=false;await ReactTestRenderer.act(async()=>tree.update(render()));mockHideHistory=true;await ReactTestRenderer.act(async()=>tree.update(render()));expect(tree.root.findAllByProps({accessibilityLabel:'观看进度 50%'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.unmount());mockAdult=false;mockHideHistory=false;
});

test('不满行的剧集网格仅在相邻两行之间保留间距',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;const seven=Array.from({length:7},(_,index)=>({id:`ep-${index+1}`,title:'',season:1,number:index+1,playbackOption:option(index+1)}));
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodeLibraryScreen navigation={navigation as never} route={{key:'EpisodeLibrary',name:'EpisodeLibrary',params:{media,anchor:media,episodes:seven,season,poster:'poster'}}}/>);});
 expect(StyleSheet.flatten(button(tree,'播放第 1 集').props.style).marginBottom).toBe(18);
 expect(StyleSheet.flatten(button(tree,'播放第 2 集').props.style).marginBottom).toBe(18);
 expect(StyleSheet.flatten(button(tree,'播放第 7 集').props.style).marginBottom).toBe(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('剧集网格按页面实际宽度而非设备窗口宽度选择列数',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodeLibraryScreen navigation={navigation as never} route={{key:'EpisodeLibrary',name:'EpisodeLibrary',params:{media,anchor:media,episodes,season,poster:'poster'}}}/>);});
 const resize=async(width:number)=>ReactTestRenderer.act(async()=>tree.root.findByProps({testID:'episode-library-root'}).props.onLayout({nativeEvent:{layout:{width}}}));
 const list=()=>tree.root.findByType(FlatList),cardWidth=()=>StyleSheet.flatten(button(tree,'播放第 1 集').props.style).width;
 await resize(800);expect(list().props.numColumns).toBe(4);expect(cardWidth()).toBe(183);
 await resize(600);expect(list().props.numColumns).toBe(3);expect(cardWidth()).toBeCloseTo(544/3);
 await resize(380);expect(list().props.numColumns).toBe(2);expect(cardWidth()).toBe(168);
 await resize(0);expect(list().props.numColumns).toBe(2);expect(cardWidth()).toBe(168);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
