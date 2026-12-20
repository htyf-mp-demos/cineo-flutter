import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {StyleSheet,Text} from 'react-native';
import {SafeAreaInsetsContext} from 'react-native-safe-area-context';
import {DetailsScreen} from '../src/ui/CatalogScreens';
import {Catalog} from '../src/core/catalog';
import type {Media} from '../src/core/macCms';

const mockFavoriteChanged=jest.fn(),mockSetFavorite=jest.fn(),mockIsFavorite=jest.fn(()=>false);
jest.mock('../src/platform/hub',()=>({hubSession:{favoriteChanged:(...args:unknown[])=>mockFavoriteChanged(...args)}}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
let mockHistory:unknown[]=[],mockAdult=false,mockVisible=false,mockHideHistory=true,mockSourceReadFailure=false;
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>{if(mockSourceReadFailure)throw Error('来源不可读');return mockAdult?[{id:'adult',isAdult:true}]:[];}},sourcePreferences:{get:()=>undefined},mediaStore:{isFavorite:(...args:unknown[])=>mockIsFavorite(...args as []),history:()=>mockHistory,setFavorite:(...args:unknown[])=>mockSetFavorite(...args)},filterStore:{active:()=>undefined},sourceGroups:{list:()=>[]}}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>({visible:mockVisible,hideHistory:mockHideHistory})}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const mockDetails={id:2,mediaType:'movie',title:'元数据标题',originalTitle:'',overview:'元数据简介',posterUrl:'',backdropUrl:'',rating:8,genres:['剧情'],releaseDate:'',seasons:[],cast:[{id:1,name:'演员',character:'角色',profileUrl:''}],level:'enriched'};
let mockHasMetadata=true,mockPendingDetails:Promise<unknown>|undefined,mockPendingEnrichment:Promise<unknown>|undefined;
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadPreviewForMedia:async()=>mockHasMetadata?mockDetails:undefined,loadDetailsForMedia:async()=>mockPendingDetails??mockDetails,loadEnrichmentForMedia:async()=>mockPendingEnrichment??mockDetails}}));
const media={id:'a',sourceId:'',sourceName:'',remoteId:'',title:'源站标题',description:'源站简介',year:2024,kind:'movie',posterUrl:'',backdropUrl:'',genres:[],rating:0,durationMs:0,category:'',categoryId:'',playbackOptions:[],episodes:[]} as Media;
const navigation={goBack:jest.fn(),navigate:jest.fn()};
test('详情海报延伸到页面顶部，返回按钮保留系统安全区',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;mockHasMetadata=false;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SafeAreaInsetsContext.Provider value={{top:54,left:0,right:0,bottom:34}}><DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/></SafeAreaInsetsContext.Provider>);});
 expect(StyleSheet.flatten(tree.root.findByProps({testID:'details-root'}).props.style).paddingTop).toBeUndefined();
 expect(StyleSheet.flatten(tree.root.findByProps({testID:'details-back'}).props.style).top).toBe(58);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('隐藏成人历史时详情页恢复首条线路，不显示继续播放',async()=>{
 const first={id:'a',sourceId:'adult',label:'第一集',url:'https://example.test/1.m3u8',quality:'线路甲',isHls:true},second={...first,id:'b',label:'第二集',quality:'线路乙'},fixture={...media,sourceId:'adult',kind:'series',playbackOptions:[first,second]} as Media;
 const detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(fixture);mockAdult=true;mockVisible=true;mockHideHistory=true;mockHasMetadata=false;mockHistory=[{value:{mediaId:'a',episodeId:'b',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false}}];let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=()=> <DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});expect(tree.root.findAllByProps({accessibilityLabel:'继续播放'})).toHaveLength(0);expect(tree.root.findByProps({accessibilityLabel:'播放来源 线路甲'}).props.accessibilityState.selected).toBe(true);
 mockHideHistory=false;await ReactTestRenderer.act(async()=>tree.update(render()));expect(tree.root.findAllByProps({accessibilityLabel:'继续播放'}).length).toBeGreaterThan(0);expect(tree.root.findByProps({accessibilityLabel:'播放来源 线路乙'}).props.accessibilityState.selected).toBe(true);
 mockSourceReadFailure=true;mockHideHistory=true;await ReactTestRenderer.act(async()=>tree.update(render()));expect(tree.root.findAllByProps({accessibilityLabel:'继续播放'})).toHaveLength(0);
 mockSourceReadFailure=false;mockHideHistory=false;await ReactTestRenderer.act(async()=>tree.update(render()));expect(tree.root.findAllByProps({accessibilityLabel:'继续播放'}).length).toBeGreaterThan(0);
 mockHideHistory=true;await ReactTestRenderer.act(async()=>tree.update(render()));expect(tree.root.findAllByProps({accessibilityLabel:'继续播放'})).toHaveLength(0);expect(tree.root.findByProps({accessibilityLabel:'播放来源 线路甲'}).props.accessibilityState.selected).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());detail.mockRestore();mockAdult=false;mockVisible=false;mockHideHistory=true;mockSourceReadFailure=false;mockHistory=[];
});
test('详情优先展示可用的 TMDB 信息并保留源站兜底',async()=>{
 let tree:ReactTestRenderer.ReactTestRenderer;mockHasMetadata=true;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 const values=()=>tree!.root.findAllByType(Text).map(node=>node.props.children).flat().join(' ');
 expect(values()).toContain('元数据标题');expect(values()).toContain('演员');expect(values()).toContain('角色');
 await ReactTestRenderer.act(async()=>{tree!.unmount();});mockHasMetadata=false;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 expect(values()).toContain('源站标题');expect(values()).toContain('源站简介');await ReactTestRenderer.act(async()=>{tree!.unmount();});
});

test('空线路名和显式播放源归为同一线路，且可以切换到该线路',async()=>{
 const line=(id:string,quality:string)=>({id,sourceId:'',label:`条目 ${id}`,url:`https://example.test/${id}.m3u8`,quality,isHls:true});
 const fixture={...media,playbackOptions:[line('a','线路甲'),line('b','  '),line('c','播放源')]} as Media;mockHasMetadata=false;mockHistory=[];let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const source=tree.root.findByProps({accessibilityLabel:'播放来源 播放源'});expect(source.props.accessibilityState.selected).toBe(false);
 await ReactTestRenderer.act(async()=>source.props.onPress());expect(tree.root.findByProps({accessibilityLabel:'播放来源 播放源'}).props.accessibilityState.selected).toBe(true);
 expect(tree.root.findAllByProps({accessibilityLabel:'条目 b'}).length).toBeGreaterThan(0);expect(tree.root.findAllByProps({accessibilityLabel:'条目 c'}).length).toBeGreaterThan(0);expect(tree.root.findAllByProps({accessibilityLabel:'条目 a'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('旧历史只有剧集 ID 而非播放项 ID 时，保持首条线路及首个播放项',async()=>{
 const option=(id:string,quality:string)=>({id,sourceId:'',label:`${quality} · ${id}`,url:`https://example.test/${id}.m3u8`,quality,isHls:true});
 const first=option('a1','线路甲'),second=option('b1','线路乙'),fixture={...media,kind:'series',playbackOptions:[first,second],episodes:[{id:'episode-a',title:'甲',season:1,number:1,playbackOption:first},{id:'episode-b',title:'乙',season:2,number:1,playbackOption:second}]} as Media;
 mockHistory=[{value:{mediaId:fixture.id,episodeId:'episode-b',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false}}];mockHasMetadata=false;navigation.navigate.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'播放来源 线路甲'}).props.accessibilityState.selected).toBe(true);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'播放'}).props.onPress());expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({option:first}));
 await ReactTestRenderer.act(async()=>tree.unmount());mockHistory=[];
});

test('详情恢复最近剧集并允许切换线路',async()=>{
 const option=(id:string,quality:string)=>({id,sourceId:'',label:`${quality} · ${id}`,url:'https://example.test/a.m3u8',quality,isHls:true});
 const a=option('a','线路甲'),b=option('b','线路乙'),fixture={...media,kind:'series',playbackOptions:[a,b]} as Media;
 mockHistory=[{value:{mediaId:'a',episodeId:'b',positionMs:1000,durationMs:10000,updatedAt:1,isHidden:false}}];mockHasMetadata=false;navigation.navigate.mockClear();
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const button=(label:string)=>tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 expect(tree!.root.findByProps({accessibilityLabel:'播放来源 线路乙'}).props.accessibilityState.selected).toBe(true);expect(button('线路乙 · b')).toBeDefined();
 await ReactTestRenderer.act(async()=>{button('线路甲')!.props.onPress();});expect(button('线路甲 · a')).toBeDefined();expect(button('线路乙 · b')).toBeUndefined();
 await ReactTestRenderer.act(async()=>{button('继续播放')!.props.onPress();});expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({option:b}));
 await ReactTestRenderer.act(async()=>{tree!.unmount();});mockHistory=[];
});


test('收藏成功后将变更通知同步协调器',async()=>{
 mockHasMetadata=false;mockFavoriteChanged.mockClear();mockSetFavorite.mockClear();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 const button=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel==='收藏')!;
 await ReactTestRenderer.act(async()=>{button.props.onPress();});expect(mockSetFavorite).toHaveBeenCalledWith(media,true);expect(mockFavoriteChanged).toHaveBeenCalledWith(media,true);
 await ReactTestRenderer.act(async()=>{tree!.unmount();});
});

test('远端详情未完成或失败时仍显示并可修改本地收藏',async()=>{
 let reject!:(error:Error)=>void;const pending=new Promise<Media|null>((_resolve,fail)=>{reject=fail;});const detail=jest.spyOn(Catalog.prototype,'detail').mockReturnValue(pending);
 mockHasMetadata=false;mockIsFavorite.mockReturnValue(true);mockSetFavorite.mockClear();mockFavoriteChanged.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'取消收藏'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'取消收藏'}).props.onPress());
 expect(mockSetFavorite).toHaveBeenCalledWith(media,false);expect(mockFavoriteChanged).toHaveBeenCalledWith(media,false);expect(tree.root.findByProps({accessibilityLabel:'收藏'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>{reject(Error('offline'));await pending.catch(()=>{});});expect(tree.root.findByProps({accessibilityLabel:'收藏'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>tree.unmount());detail.mockRestore();mockIsFavorite.mockReturnValue(false);
});

test('详情的当前线路预览和全部剧集入口保留集数、播放地址及观看进度',async()=>{
 const option=(id:string,quality:string)=>({id,sourceId:'',label:`${quality} · ${id}`,url:`https://example.test/${id}.m3u8`,quality,isHls:true});
 const a=option('a','线路甲'),b=option('b','线路甲'),c=option('c','线路乙');
 const episodes=[{id:'episode-a',title:'第一集',season:1,number:1,playbackOption:a},{id:'episode-b',title:'第二集',season:1,number:2,playbackOption:b},{id:'episode-c',title:'另一线路',season:1,number:1,playbackOption:c}];
 const fixture={...media,kind:'series',playbackOptions:[a,b,c],episodes} as Media;
 mockHistory=[{value:{mediaId:'a',episodeId:'b',positionMs:5000,durationMs:10000,updatedAt:1,isHidden:false}}];mockHasMetadata=false;navigation.navigate.mockClear();
 let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const button=(label:string)=>tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 expect(tree!.root.findAllByProps({accessibilityLabel:'观看进度 50%'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button('查看全部')!.props.onPress());
 expect(navigation.navigate).toHaveBeenCalledWith('EpisodeLibrary',expect.objectContaining({media:fixture,anchor:fixture,episodes:[episodes[0],episodes[1]]}));
 await ReactTestRenderer.act(async()=>button('播放第 2 集')!.props.onPress());
 expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({option:b,media:fixture}));
 await ReactTestRenderer.act(async()=>tree!.unmount());mockHistory=[];
});

test('详情只在当前影片或所选季含 HLS 时显示下载入口',async()=>{
 const option=(id:string,url:string,isHls=false)=>({id,sourceId:'',label:id,url,quality:'线路',isHls});
 const mp4=option('mp4','https://example.test/a.mp4'),hls=option('hls','https://example.test/a.m3u8');
 const render=(fixture:Media)=> <DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>;
 const button=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel==='缓存下载');
 mockHasMetadata=false;let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render({...media,playbackOptions:[mp4]}));});expect(button(tree!)).toBeUndefined();
 await ReactTestRenderer.act(async()=>tree!.unmount());
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render({...media,playbackOptions:[hls]}));});expect(button(tree!)).toBeDefined();
 await ReactTestRenderer.act(async()=>tree!.unmount());
});


test('异步元数据更新后简介和演员同步刷新',async()=>{
 let resolve:(value:unknown)=>void=()=>{};mockHasMetadata=true;mockPendingDetails=new Promise(value=>{resolve=value;});
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 const values=()=>tree!.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
 expect(values()).toContain('元数据简介');expect(values()).toContain('角色');
 await ReactTestRenderer.act(async()=>{resolve({...mockDetails,overview:'更新后的简介',cast:[{id:2,name:'新演员',character:'新角色',profileUrl:''}]});await mockPendingDetails;});
 expect(values()).toContain('更新后的简介');expect(values()).toContain('新演员');expect(values()).toContain('新角色');expect(values()).not.toContain('元数据简介');
 await ReactTestRenderer.act(async()=>tree!.unmount());mockPendingDetails=undefined;
});

test('自动加载 TMDB 时显示进度，详情阶段禁用手动匹配，增强阶段允许匹配',async()=>{
 let finishDetails!:(value:unknown)=>void,finishEnrichment!:(value:unknown)=>void;
 mockHasMetadata=true;mockPendingDetails=new Promise(resolve=>{finishDetails=resolve;});mockPendingEnrichment=new Promise(resolve=>{finishEnrichment=resolve;});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 const progress=()=>tree.root.findAllByProps({accessibilityRole:'progressbar',accessibilityLabel:'正在匹配'});
 const match=()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'手动匹配'});
 expect(progress().length).toBeGreaterThan(0);expect(match().props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>{finishDetails({...mockDetails,level:'base'});await mockPendingDetails;});
 expect(progress().length).toBeGreaterThan(0);expect(match().props.disabled).toBe(false);
 await ReactTestRenderer.act(async()=>{finishEnrichment(mockDetails);await mockPendingEnrichment;});expect(progress()).toHaveLength(0);expect(match().props.disabled).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());mockPendingDetails=undefined;mockPendingEnrichment=undefined;
});

test('切换影片后旧 TMDB 请求完成不会清除新影片的加载状态',async()=>{
 let finishOld!:(value:unknown)=>void,finishNew!:(value:unknown)=>void;
 const oldRequest=new Promise(resolve=>{finishOld=resolve;}),newRequest=new Promise(resolve=>{finishNew=resolve;});
 mockHasMetadata=true;mockPendingDetails=oldRequest;let tree!:ReactTestRenderer.ReactTestRenderer;
 const render=(item:Media)=><DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:item}}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(media));});
 mockPendingDetails=newRequest;await ReactTestRenderer.act(async()=>tree.update(render({...media,id:'other',title:'另一部影片'})));
 const progress=()=>tree.root.findAllByProps({accessibilityRole:'progressbar',accessibilityLabel:'正在匹配'});
 await ReactTestRenderer.act(async()=>{finishOld(mockDetails);await oldRequest;});expect(progress().length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{finishNew(mockDetails);await newRequest;});expect(progress()).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());mockPendingDetails=undefined;
});

test('自动 TMDB 请求失败后隐藏进度并恢复手动匹配',async()=>{
 let reject!:(reason:Error)=>void;mockHasMetadata=true;mockPendingDetails=new Promise((_resolve,fail)=>{reject=fail;});const pending=mockPendingDetails;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 await ReactTestRenderer.act(async()=>{reject(Error('offline'));await pending.catch(()=>{});});
 expect(tree.root.findAllByProps({accessibilityRole:'progressbar',accessibilityLabel:'正在匹配'})).toHaveLength(0);expect(tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:'手动匹配'}).props.disabled).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());mockPendingDetails=undefined;
});

test('播放和全部剧集使用匹配后的海报及背景，保留原始来源锚点',async()=>{
 const option={id:'ep1',sourceId:'',label:'线路 · 第1集',url:'https://example.test/one.m3u8',quality:'线路',isHls:true};
 const fixture={...media,kind:'series',posterUrl:'https://source.test/poster',backdropUrl:'https://source.test/backdrop',playbackOptions:[option],episodes:[{id:'ep1',title:'第一集',season:1,number:1,playbackOption:option}]} as Media;
 mockHasMetadata=true;mockPendingDetails=Promise.resolve({...mockDetails,mediaType:'tv',matchedSeason:2,posterUrl:'https://tmdb.test/poster',backdropUrl:'https://tmdb.test/backdrop',seasons:[{id:2,seasonNumber:2,name:'第二季',overview:'',posterUrl:'https://tmdb.test/season',episodes:[]}]});navigation.navigate.mockClear();
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label))!;
 const enriched=expect.objectContaining({id:fixture.id,posterUrl:'https://tmdb.test/season',backdropUrl:'https://tmdb.test/backdrop'});
 await ReactTestRenderer.act(async()=>button('播放').props.onPress());expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({media:enriched,option,anchor:fixture}));
 await ReactTestRenderer.act(async()=>button('播放第 1 集').props.onPress());expect(navigation.navigate).toHaveBeenLastCalledWith('Player',expect.objectContaining({media:enriched,option,anchor:fixture}));
 await ReactTestRenderer.act(async()=>button('查看全部').props.onPress());expect(navigation.navigate).toHaveBeenLastCalledWith('EpisodeLibrary',expect.objectContaining({media:enriched,anchor:fixture}));
 expect(fixture.posterUrl).toBe('https://source.test/poster');await ReactTestRenderer.act(async()=>tree.unmount());mockPendingDetails=undefined;
});

test('缺少海报时播放记录使用源站背景作为海报',async()=>{
 const option={id:'movie',sourceId:'',label:'正片',url:'https://example.test/movie.m3u8',quality:'线路',isHls:true};
 const fixture={...media,posterUrl:'',backdropUrl:'https://source.test/backdrop',playbackOptions:[option]} as Media;
 mockHasMetadata=false;navigation.navigate.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'播放'})[0].props.onPress());
 expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({media:expect.objectContaining({posterUrl:fixture.backdropUrl,backdropUrl:fixture.backdropUrl}),anchor:fixture,option}));
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('源站海报缺失时优先用 TMDB 背景，并只显示 TMDB 评分',async()=>{
 const option={id:'movie',sourceId:'',label:'正片',url:'https://example.test/movie.m3u8',quality:'线路',isHls:true};
 const fixture={...media,rating:9.7,posterUrl:'',backdropUrl:'https://source.test/backdrop',playbackOptions:[option]} as Media;
 mockHasMetadata=true;mockPendingDetails=Promise.resolve({...mockDetails,rating:0,posterUrl:'',backdropUrl:'https://tmdb.test/backdrop'});navigation.navigate.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const values=tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');expect(values).not.toContain('9.7 分');
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityLabel:'播放'})[0].props.onPress());
 expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({media:expect.objectContaining({posterUrl:'https://tmdb.test/backdrop',backdropUrl:'https://tmdb.test/backdrop'}),option}));
 await ReactTestRenderer.act(async()=>tree.unmount());mockPendingDetails=undefined;
});

test('连续点击收藏时按点击顺序保存并通知同步',async()=>{
 mockHasMetadata=false;mockIsFavorite.mockReturnValue(false);mockSetFavorite.mockClear();mockFavoriteChanged.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 const favorite=tree.root.findByProps({accessibilityLabel:'收藏'});await ReactTestRenderer.act(async()=>{favorite.props.onPress();favorite.props.onPress();});
 expect(mockSetFavorite.mock.calls).toEqual([[media,true],[media,false]]);expect(mockFavoriteChanged.mock.calls).toEqual([[media,true],[media,false]]);expect(tree.root.findByProps({accessibilityLabel:'收藏'})).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('收藏写入失败保留原状态，存储恢复后可重试',async()=>{
 mockHasMetadata=false;mockIsFavorite.mockReturnValue(false);mockSetFavorite.mockReset().mockImplementationOnce(()=>{throw Error('写入失败');});mockFavoriteChanged.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 const favorite=()=>tree.root.findByProps({accessibilityLabel:'收藏'});await ReactTestRenderer.act(async()=>favorite().props.onPress());expect(favorite()).toBeDefined();expect(mockFavoriteChanged).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>favorite().props.onPress());expect(mockSetFavorite).toHaveBeenLastCalledWith(media,true);expect(mockFavoriteChanged).toHaveBeenCalledWith(media,true);expect(tree.root.findByProps({accessibilityLabel:'取消收藏'})).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());mockSetFavorite.mockReset();
});

test('详情信息只显示有效年份和分类，线路切换暴露选中状态',async()=>{
 const line=(id:string,quality:string)=>({id,sourceId:'source',label:`${quality} · 第1集`,url:'https://example.test/a.m3u8',quality,isHls:true});
 const fixture={...media,year:0,category:'',sourceId:'source',sourceName:'',playbackOptions:[line('a','线路甲'),line('b','线路乙')]} as Media;
 mockHasMetadata=false;mockHistory=[];let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const badgeTexts=tree.root.findByProps({testID:'details-metadata'}).findAllByType(Text).map(node=>node.props.children);
 expect(badgeTexts).toEqual(['电影']);expect(tree.root.findByProps({accessibilityLabel:'当前资源站'}).findAllByType(Text).map(node=>node.props.children)).toEqual(['资源站','source']);
 const first=()=>tree.root.findByProps({accessibilityLabel:'播放来源 线路甲'}),second=()=>tree.root.findByProps({accessibilityLabel:'播放来源 线路乙'});
 expect(first().props.accessibilityState.selected).toBe(true);expect(second().props.accessibilityState.selected).toBe(false);
 await ReactTestRenderer.act(async()=>second().props.onPress());expect(first().props.accessibilityState.selected).toBe(false);expect(second().props.accessibilityState.selected).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('详情信息展示有效 TMDB 评分、年份和资源站分类',async()=>{
 mockHasMetadata=true;mockHistory=[];mockPendingDetails=Promise.resolve({...mockDetails,year:2025,rating:8.4});const fixture={...media,year:2024,category:'剧情'};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 expect(tree.root.findByProps({testID:'details-metadata'}).findAllByType(Text).map(node=>node.props.children)).toEqual(['8.4 分','2025','电影','剧情']);
 await ReactTestRenderer.act(async()=>tree.unmount());mockPendingDetails=undefined;
});

test('详情请求未完成时展示剧集占位，不提前显示空结果',async()=>{
 let finish!:(value:Media)=>void;const pending=new Promise<Media>(resolve=>finish=resolve),spy=jest.spyOn(Catalog.prototype,'detail').mockReturnValueOnce(pending);mockHasMetadata=false;mockHistory=[];let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media}}}/>);});
 expect(tree.root.findByProps({testID:'episodes-loading'})).toBeDefined();expect(tree.root.findAllByType(Text).some(node=>node.props.children==='当前季暂无可播放剧集')).toBe(false);
 await ReactTestRenderer.act(async()=>{finish(media);await pending;});expect(tree.root.findAllByProps({testID:'episodes-loading'})).toHaveLength(0);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='当前季暂无可播放剧集')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());spy.mockRestore();
});

test('无剧集模型时展示直接播放列表并保留线路和 HLS 格式',async()=>{
 const option={id:'movie',sourceId:'',label:'线路 · 正片',url:'https://example.test/stream.m3u8',quality:'线路',isHls:true},fixture={...media,playbackOptions:[option]};mockHasMetadata=false;mockHistory=[];navigation.navigate.mockClear();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:fixture}}}/>);});
 const entry=tree.root.findByProps({accessibilityLabel:'线路 · 正片'});expect(entry.findAllByType(Text).map(node=>node.props.children)).toEqual(expect.arrayContaining(['线路 · 正片','HLS · 线路']));
 await ReactTestRenderer.act(async()=>entry.props.onPress());expect(navigation.navigate).toHaveBeenCalledWith('Player',expect.objectContaining({option}));
 await ReactTestRenderer.act(async()=>tree.unmount());
});
