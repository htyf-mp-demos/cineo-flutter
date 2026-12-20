import React from 'react';import ReactTestRenderer from 'react-test-renderer';import {Switch,Text,TextInput} from 'react-native';
import {AppLockService} from '../src/core/appLock';import {AppLockController} from '../src/core/appLockController';import {AdultSettingsStore} from '../src/core/adultSettings';import {AppLockGate} from '../src/ui/AppLock';import {AdultAccessProvider} from '../src/ui/AdultAccess';import {SettingsScreen,LibraryScreen,DetailsScreen,PlayerView,HomeScreen,CategoryBrowseScreen} from '../src/ui/CatalogScreens';import {SourcesScreen} from '../src/ui/Sources';import {sourceStore,mediaStore,filterStore} from '../src/core/storage';import {downloads} from '../src/platform/downloads';import {tmdbMetadata} from '../src/platform/tmdb';import {demoMedia} from '../src/core/demo';import {Catalog} from '../src/core/catalog';import {MacCmsClient} from '../src/core/macCms';
jest.mock('react-native-mmkv',()=>({createMMKV:()=>{const data=new Map<string,string>();return {getString:(key:string)=>data.get(key),set:(key:string,value:string)=>data.set(key,value)};}}));
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/hub',()=>({hubSession:null}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{loadPreviewForMedia:async()=>undefined,loadDetailsForMedia:async()=>undefined,loadEnrichmentForMedia:async()=>undefined}}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{},getSettings:jest.fn(()=>({concurrency:3,allowBackground:true}))}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const protectedSource={id:'protected',name:'受保护来源',type:'macCmsApi',enabled:true,isAdult:true,baseUrl:'https://adult.example'} as const;
const normalSource={id:'normal',name:'普通来源',type:'macCmsApi',enabled:true,isAdult:false,baseUrl:'https://normal.example'} as const;
const protectedMedia={...demoMedia[0],id:'protected:1',sourceId:'protected',sourceName:'受保护来源',remoteId:'1',title:'受保护记录'};
const navigation={goBack:jest.fn(),navigate:jest.fn()};
function fixture(){const values=new Map<string,string>(),secrets=new Map<string,string>(),storage={getString:(key:string)=>values.get(key),set:(key:string,value:string)=>{values.set(key,value);}},secure={get:async(key:string)=>secrets.get(key)??null,set:async(key:string,value:string)=>{secrets.set(key,value);},remove:async(key:string)=>{secrets.delete(key);}},crypto={randomSalt:()=>'salt',derive:async(pin:string,salt:string)=>`${salt}:${pin}`,equals:(a:string,b:string)=>a===b};return {values,secrets,settings:new AdultSettingsStore(storage),controller:new AppLockController(new AppLockService(secure,storage,crypto)),crypto};}
const text=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat().join(' ');
const control=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAll(node=>node.props.accessibilityRole==='button'||node.props.accessibilityRole==='tab').find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>[child.props.children].flat(Infinity).join('').includes(label)));
const enter=async(tree:ReactTestRenderer.ReactTestRenderer,pin:string)=>{for(const digit of pin)await ReactTestRenderer.act(async()=>{tree.root.findAllByProps({accessibilityRole:'button',accessibilityLabel:digit})[0].props.onPress();});};
const toggle=async(tree:ReactTestRenderer.ReactTestRenderer,label:string,value:boolean)=>{const item=tree.root.findAllByProps({accessibilityLabel:label}).find(node=>node.type===Switch)!;await ReactTestRenderer.act(async()=>{item.props.onValueChange(value);});};
function screen(ctx:ReturnType<typeof fixture>){return <AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><SettingsScreen navigation={navigation as never} route={{key:'Settings',name:'Settings',params:undefined}}/><SourcesScreen navigation={navigation as never} route={{key:'Sources',name:'Sources',params:undefined}}/><LibraryScreen navigation={navigation as never} route={{key:'Library',name:'Library',params:{initialMode:'history'}}}/></AdultAccessProvider></AppLockGate>;}
test('启用成人来源必须先设置并验证 PIN，历史隐藏开关独立生效',async()=>{jest.useFakeTimers();jest.setSystemTime(100000);sourceStore.save(normalSource);sourceStore.save(protectedSource);mediaStore.saveProgress({mediaId:protectedMedia.id,positionMs:20,durationMs:100,updatedAt:100,isHidden:false},protectedMedia);const ctx=fixture();let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(screen(ctx));});expect(text(tree!)).not.toContain('成人源 1');expect(text(tree!)).not.toContain('受保护记录');await toggle(tree!,'显示成人标记的视频源',true);expect(text(tree!)).toContain('请先设置 PIN');await ReactTestRenderer.act(async()=>{await ctx.controller.setupPin('123456');});await toggle(tree!,'显示成人标记的视频源',true);expect(text(tree!)).toContain('验证 PIN');await enter(tree!,'000000');expect(text(tree!)).toContain('PIN 不正确');expect(ctx.settings.read().showAdultSources).toBe(false);await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(2100);});await enter(tree!,'123456');expect(ctx.settings.read().showAdultSources).toBe(true);expect(text(tree!)).toContain('成人源 1');expect(text(tree!)).not.toContain('受保护记录');await toggle(tree!,'隐藏成人源播放历史',false);expect(text(tree!)).toContain('受保护记录');await ReactTestRenderer.act(async()=>{control(tree!,'成人源 1')!.props.onPress();});expect(text(tree!)).toContain('受保护来源');await toggle(tree!,'显示成人标记的视频源',false);expect(text(tree!)).not.toContain('成人源 1');expect(text(tree!)).not.toContain('受保护记录');expect(text(tree!)).not.toContain('受保护来源');await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();});
test('关闭 PIN 验证后迟到的正确结果不能启用来源',async()=>{jest.useFakeTimers();jest.setSystemTime(100000);const ctx=fixture();await ctx.controller.initialize();await ctx.controller.setupPin('123456');let release:(value:string)=>void=()=>{};ctx.crypto.derive=async(pin,salt)=>new Promise(resolve=>{release=resolve;});let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(screen(ctx));});await toggle(tree!,'显示成人标记的视频源',true);await enter(tree!,'123456');await ReactTestRenderer.act(async()=>{control(tree!,'取消 PIN 验证')!.props.onPress();});await ReactTestRenderer.act(async()=>{release('salt:123456');await Promise.resolve();});expect(ctx.settings.read().showAdultSources).toBe(false);expect(text(tree!)).not.toContain('成人源 1');await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();});
test('失去授权后已经打开的成人详情不会展示内容或继续请求',async()=>{sourceStore.save(protectedSource);const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:protectedMedia}}}/></AdultAccessProvider></AppLockGate>);});expect(text(tree!)).toContain('受保护记录');await ReactTestRenderer.act(async()=>{ctx.settings.setVisible(false);});expect(text(tree!)).not.toContain('受保护记录');expect(text(tree!)).toContain('此视频源需要先解锁');await ReactTestRenderer.act(async()=>{tree!.unmount();});});

test('隐藏成人来源后关闭受保护的悬浮播放器',async()=>{jest.useFakeTimers();sourceStore.save(protectedSource);const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');const close=jest.fn(),option={id:'ep',sourceId:'protected',label:'第1集',url:'https://adult.example/video.m3u8',quality:'线路',isHls:true};let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><PlayerView mini onCloseMini={close} navigation={navigation as never} route={{key:'Player',name:'Player',params:{media:protectedMedia,option}}}/></AdultAccessProvider></AppLockGate>);});expect(tree!.root.findAllByProps({testID:'player-root'}).length).toBeGreaterThan(0);await ReactTestRenderer.act(async()=>{ctx.settings.setVisible(false);});expect(close).toHaveBeenCalledTimes(1);expect(tree!.root.findAllByProps({testID:'player-root'})).toHaveLength(0);expect(text(tree!)).not.toContain('受保护记录');await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();});

test('撤销授权后首页不保留成人来源的搜索结果或推荐',async()=>{jest.useFakeTimers();sourceStore.save(protectedSource);sourceStore.setDefault('protected',true);const categories=jest.spyOn(MacCmsClient.prototype,'categories').mockResolvedValue([{id:'1',name:'分类'}]);const rails=jest.spyOn(MacCmsClient.prototype,'listPage').mockResolvedValue({items:[protectedMedia],page:1,pageCount:1,limit:1,total:1,hasMore:false});const page=jest.spyOn(Catalog.prototype,'page').mockImplementation(async source=>({items:source?.id==='protected'?[protectedMedia]:[],page:1,pageCount:1,limit:1,total:1,hasMore:false}));const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><HomeScreen navigation={navigation as never} route={{key:'Home',name:'Home',params:undefined}}/></AdultAccessProvider></AppLockGate>);});expect(text(tree!)).toContain('受保护记录');await ReactTestRenderer.act(async()=>{ctx.settings.setVisible(false);});expect(text(tree!)).not.toContain('受保护记录');expect(sourceStore.defaultSource()).toBeUndefined();await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});categories.mockRestore();rails.mockRestore();page.mockRestore();jest.useRealTimers();});

test('受保护来源首页展示原生分类，撤销授权后隐藏分类及内容',async()=>{
 jest.useFakeTimers();sourceStore.save(protectedSource);sourceStore.setDefault('protected',true);
 const categories=jest.spyOn(MacCmsClient.prototype,'categories').mockResolvedValue([{id:'group1',name:'测试分类甲'},{id:'group2',name:'测试分类乙'}]);
 const page=jest.spyOn(Catalog.prototype,'page').mockResolvedValue({items:[],page:1,pageCount:1,limit:0,total:0,hasMore:false});
 const list=jest.spyOn(MacCmsClient.prototype,'listPage').mockResolvedValue({items:[protectedMedia],page:1,pageCount:1,limit:1,total:1,hasMore:false});
 const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><HomeScreen navigation={navigation as never} route={{key:'Home',name:'Home',params:undefined}}/></AdultAccessProvider></AppLockGate>);});
 expect(text(tree!)).toContain('测试分类甲');expect(text(tree!)).toContain('受保护记录');expect(list).toHaveBeenCalledTimes(1);expect(list.mock.calls[0][1]).toEqual({category:'group1'});
 await ReactTestRenderer.act(async()=>{ctx.settings.setVisible(false);});expect(text(tree!)).not.toContain('测试分类甲');expect(text(tree!)).not.toContain('受保护记录');
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});categories.mockRestore();page.mockRestore();list.mockRestore();jest.useRealTimers();
});

test('受保护来源设为默认时详情不会自动向 TMDB 查询标题',async()=>{
 sourceStore.save(protectedSource);sourceStore.setDefault('protected',true);
 const detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(protectedMedia),preview=jest.spyOn(tmdbMetadata,'loadPreviewForMedia');
 const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:protectedMedia}}}/></AdultAccessProvider></AppLockGate>);});
 expect(text(tree!)).toContain('受保护记录');expect(preview).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree!.unmount());detail.mockRestore();preview.mockRestore();
});

test('受保护的默认来源被隐藏时也保持原版的自动 TMDB 禁用规则',async()=>{
 sourceStore.save(normalSource);sourceStore.save(protectedSource);sourceStore.setDefault('protected',true);
 const normalMedia={...demoMedia[0],sourceId:'normal'},detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(normalMedia),preview=jest.spyOn(tmdbMetadata,'loadPreviewForMedia');
 const ctx=fixture();await ctx.controller.initialize();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:normalMedia}}}/></AdultAccessProvider></AppLockGate>);});
 expect(text(tree!)).toContain(normalMedia.title);expect(preview).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree!.unmount());detail.mockRestore();preview.mockRestore();
});

test('自动预览请求期间切换到受保护默认源，不继续请求 TMDB 详情',async()=>{
 sourceStore.save(normalSource);sourceStore.save(protectedSource);sourceStore.setDefault('normal',true);
 const normalMedia={...demoMedia[0],sourceId:'normal'},detail=jest.spyOn(Catalog.prototype,'detail').mockResolvedValue(normalMedia);
 let finish!:(value:never)=>void;const pending=new Promise<never>(resolve=>{finish=resolve;});
 const preview=jest.spyOn(tmdbMetadata,'loadPreviewForMedia').mockReturnValue(pending),details=jest.spyOn(tmdbMetadata,'loadDetailsForMedia');
 const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><DetailsScreen navigation={navigation as never} route={{key:'Details',name:'Details',params:{media:normalMedia}}}/></AdultAccessProvider></AppLockGate>);});
 expect(preview).toHaveBeenCalled();sourceStore.setDefault('protected',true);
 await ReactTestRenderer.act(async()=>{finish({id:1,title:'过期元数据'} as never);await pending;});expect(details).not.toHaveBeenCalled();expect(text(tree!)).not.toContain('过期元数据');
 await ReactTestRenderer.act(async()=>tree!.unmount());detail.mockRestore();preview.mockRestore();details.mockRestore();
});

test('撤销授权后分类页隐藏标题及已加载的来源内容',async()=>{jest.useFakeTimers();sourceStore.save(protectedSource);sourceStore.setDefault('protected',true);const page=jest.spyOn(Catalog.prototype,'page').mockResolvedValue({items:[protectedMedia],page:1,pageCount:1,limit:1,total:1,hasMore:false});const ctx=fixture();ctx.settings.setVisible(true);await ctx.controller.initialize();await ctx.controller.setupPin('123456');let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<AppLockGate controller={ctx.controller} requiredWithoutBridge={false}><AdultAccessProvider settings={ctx.settings}><CategoryBrowseScreen navigation={navigation as never} route={{key:'CategoryBrowse',name:'CategoryBrowse',params:{title:'受保护分类',sourceId:'protected',categoryIds:['1'],initialItems:[protectedMedia]}}}/></AdultAccessProvider></AppLockGate>);});expect(text(tree!)).toContain('受保护分类');await ReactTestRenderer.act(async()=>{ctx.settings.setVisible(false);});expect(text(tree!)).not.toContain('受保护分类');expect(text(tree!)).not.toContain('受保护记录');expect(text(tree!)).toContain('此视频源需要先解锁');await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});page.mockRestore();jest.useRealTimers();});


test('设置搜索可清除，并在重新进入后显示最新下载和过滤配置',async()=>{
 const setting=downloads.getSettings as jest.Mock;
 const active=jest.spyOn(filterStore,'active').mockReturnValue(undefined);
 let tree:ReactTestRenderer.ReactTestRenderer;
 const render=()=> <SettingsScreen navigation={navigation as never} route={{key:'Settings',name:'Settings',params:undefined}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 expect(text(tree!)).toContain('3 个任务同时下载 · 允许后台下载');
 await ReactTestRenderer.act(async()=>{tree!.root.findByType(TextInput).props.onChangeText('成人标记');});
 expect(text(tree!)).toContain('显示成人标记的视频源');
 expect(text(tree!)).not.toContain('下载设置');
 await ReactTestRenderer.act(async()=>{tree!.root.findByType(TextInput).props.onChangeText('没有此项');});
 expect(text(tree!)).toContain('没有匹配的设置项');
 await ReactTestRenderer.act(async()=>{tree!.root.findByProps({accessibilityLabel:'清除设置搜索'}).props.onPress();});
 expect(text(tree!)).toContain('下载设置');
 expect(text(tree!)).not.toContain('没有匹配的设置项');
 await ReactTestRenderer.act(async()=>{tree!.unmount();});
 setting.mockReturnValue({concurrency:5,allowBackground:false});
 active.mockReturnValue({id:'test',name:'家庭代理',enabled:true,baseUrl:'https://example.test'} as never);
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render());});
 expect(text(tree!)).toContain('5 个任务同时下载 · 后台下载已关闭');
 expect(text(tree!)).toContain('已启用：家庭代理');
 await ReactTestRenderer.act(async()=>{tree!.unmount();});
 active.mockRestore();setting.mockReset();setting.mockReturnValue({concurrency:3,allowBackground:true});
});
