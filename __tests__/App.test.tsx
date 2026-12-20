jest.mock('react-native-webview',()=>({WebView:'WebView'}));
jest.mock('../src/platform/releases',()=>{const {ReleaseService,RELEASES_URL}=require('../src/core/releases');const releaseLoader=jest.fn(async()=>({version:'v1.3.5',url:RELEASES_URL,notes:'',publishedAt:null}));return {releaseService:new ReleaseService(releaseLoader),releaseLoader};});
const mockListPage=jest.fn(async()=>({items:[],page:1,pageCount:1,limit:0,total:0,hasMore:false}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({listPage:(...args:unknown[])=>mockListPage(...args as []),categories:async()=>[]}))}));
import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {AppState,Text,View} from 'react-native';
import App from '../src';

jest.mock('react-native-mmkv', () => ({createMMKV: () => {
  const data = new Map<string,string>();
  return {getString:(key:string)=>data.get(key),set:(key:string,value:string)=>data.set(key,value)};
}}));
jest.mock('react-native-video', () => {
  const React = require('react'); const {View} = require('react-native');
  return {__esModule:true, default: React.forwardRef((props: object, ref: unknown) => <View {...props} ref={ref} />)};
});
jest.mock('@htyf-mp/js-sdk', () => ({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
jest.mock('../src/platform/downloads', () => ({downloads:{initialize:jest.fn(),setBackgrounded:jest.fn(),list:()=>[],subscribe:()=>()=>{},getSettings:()=>({concurrency:5,allowBackground:false})}}));
let mockRetention=30;
jest.mock('../src/platform/tmdb', () => ({tmdbRetentionDays:()=>mockRetention,setTmdbRetentionDays:jest.fn((days:number)=>{mockRetention=days;}),tmdbCache:{stats:async()=>({totalBytes:1024,metadataCount:1,imageCount:0,overrideCount:0}),clearExpired:jest.fn(),clearAll:jest.fn()}}));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

test('后台启动时下载生命周期先提交后台状态，再初始化队列',async()=>{
 jest.useFakeTimers();const downloads=jest.requireMock('../src/platform/downloads').downloads,original=AppState.currentState;downloads.initialize.mockClear();downloads.setBackgrounded.mockClear();
 AppState.currentState='background';let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<App/>);});
 expect(downloads.setBackgrounded).toHaveBeenCalledWith(true);expect(downloads.initialize).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});AppState.currentState=original;jest.useRealTimers();
});

test('从首页添加视频源并在返回后保留', async () => {
  jest.useFakeTimers();
  let tree: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {tree=ReactTestRenderer.create(<App />);});
  expect(require('../src/core/storage').sourceStore.defaultSource()).toEqual(expect.objectContaining({id:'zy360',name:'360资源',baseUrl:'https://360zy.com/api.php/provide/vod',isAdult:false,isDefault:true}));
  expect(mockListPage).toHaveBeenCalledWith(expect.objectContaining({id:'zy360',baseUrl:'https://360zy.com/api.php/provide/vod'}),expect.anything());
  const press = async (title:string) => {
    const button = tree!.root.findAll(node=>node.props.accessibilityRole==='button'||node.props.accessibilityRole==='tab').find(node => node.props.accessibilityLabel===title||node.findAllByType(Text).some(text => text.props.children === title));
    expect(button).toBeDefined();
    await ReactTestRenderer.act(async () => {button!.props.onPress(); jest.runAllTimers();});
  };
  const mine=tree!.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='我的'));
  await ReactTestRenderer.act(async()=>{mine!.props.onPress();});
  await press('视频源管理');
  await press('添加视频源');
  const name = tree!.root.findByProps({accessibilityLabel:'名称'});
  const url = tree!.root.findByProps({accessibilityLabel:'地址'});
  await ReactTestRenderer.act(async () => {name.props.onChangeText('家庭媒体库'); url.props.onChangeText('https://example.test/video.m3u8');});
  await press('保存视频源');
  await press('普通源 2');
  expect(tree!.root.findAllByType(Text).some(node => Array.isArray(node.props.children) && node.props.children.includes('家庭媒体库'))).toBe(true);
  await press('家庭媒体库 收藏来源');
  await press('收藏源 1');
  expect(tree!.root.findAllByType(Text).some(node => Array.isArray(node.props.children) && node.props.children.includes('家庭媒体库'))).toBe(true);
  const search=tree!.root.findByProps({accessibilityLabel:'按名称搜索视频源'});
  await ReactTestRenderer.act(async()=>{search.props.onChangeText('不存在');});
  expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='还没有收藏来源')).toBe(true);
  await ReactTestRenderer.act(async()=>{search.props.onChangeText('家庭');});
  expect(tree!.root.findAllByType(Text).some(node=>Array.isArray(node.props.children)&&node.props.children.includes('家庭媒体库'))).toBe(true);
  await ReactTestRenderer.act(async () => {jest.runOnlyPendingTimers(); tree!.unmount();});
  jest.useRealTimers();
});

test('缓存设置可更改保留时间且清空前需要确认',async()=>{
  jest.useFakeTimers();mockRetention=30;
  const tmdb=jest.requireMock('../src/platform/tmdb');tmdb.tmdbCache.clearAll.mockClear();tmdb.setTmdbRetentionDays.mockClear();
  let tree:ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<App/>);});
  const press=async(title:string)=>{const button=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===title||node.findAllByType(Text).some(text=>text.props.children===title));expect(button).toBeDefined();await ReactTestRenderer.act(async()=>{button!.props.onPress();jest.runAllTimers();});};
  const mine=tree!.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='我的'));
  await ReactTestRenderer.act(async()=>{mine!.props.onPress();});
  await press('通用设置');
  const settingSearch=tree!.root.findByProps({accessibilityLabel:'搜索设置'});
  await ReactTestRenderer.act(async()=>{settingSearch.props.onChangeText('TMDB');});
  expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='下载设置')).toBe(false);
  await press('TMDB 数据增强');await press('1 个月');const option=tree!.root.findByProps({accessibilityRole:'radio',accessibilityLabel:'3 个月'});await ReactTestRenderer.act(async()=>option.props.onPress());expect(tmdb.setTmdbRetentionDays).toHaveBeenCalledWith(90);
  await press('清空全部');await press('取消');expect(tmdb.tmdbCache.clearAll).not.toHaveBeenCalled();
  await press('清空全部');await press('确认清空');expect(tmdb.tmdbCache.clearAll).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('首页、片库、我的与搜索入口可切换和返回',async()=>{
 jest.useFakeTimers();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<App/>);});
 const find=(role:string,label:string)=>tree!.root.findAllByProps({accessibilityRole:role}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
 const click=async(role:string,label:string)=>{const target=find(role,label);expect(target).toBeDefined();await ReactTestRenderer.act(async()=>{target!.props.onPress();jest.runAllTimers();});};
 await click('tab','片库');expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='片库')).toBe(true);
 await click('button','图片尺寸：3:4');await click('radio','16:9');expect(find('button','图片尺寸：16:9')).toBeDefined();
 await click('button','搜索');expect(tree!.root.findAllByProps({accessibilityLabel:'搜索影视'}).length).toBeGreaterThan(0);
 await click('button','‹ 返回');expect(find('tab','片库')).toBeDefined();
 await click('tab','我的');expect(find('button','视频源管理')).toBeDefined();
 await click('tab','首页');expect(find('button','搜索')).toBeDefined();
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('启动检查与版本页共享状态，原应用更新提示不误认为小程序更新',async()=>{
 jest.useFakeTimers();const {releaseService,releaseLoader}=jest.requireMock('../src/platform/releases'),initialize=jest.spyOn(releaseService,'initialize');let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<App/>);});expect(initialize).toHaveBeenCalled();releaseLoader.mockResolvedValueOnce({version:'v1.4.0',url:'https://github.com/benson-singapore/cineo-flutter/releases',notes:'新版',publishedAt:null});await ReactTestRenderer.act(async()=>{await releaseService.check();});expect(tree!.root.findAllByType(View).filter(node=>node.props.testID==='release-nav-badge')).toHaveLength(1);
 const mine=tree!.root.findByProps({accessibilityRole:'tab',accessibilityLabel:'我的，原应用有新版本'});await ReactTestRenderer.act(async()=>{mine.props.onPress();});expect(tree!.root.findAllByType(View).filter(node=>node.props.testID==='release-profile-badge')).toHaveLength(1);expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='原应用发现新版本')).toBe(true);
 const calls=releaseLoader.mock.calls.length,entry=tree!.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='原应用发现新版本'));await ReactTestRenderer.act(async()=>{entry!.props.onPress();jest.runAllTimers();});expect(releaseLoader.mock.calls.length).toBe(calls);expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='原应用发现新版本 v1.4.0')).toBe(true);expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='上述版本和下载页属于 Cineo 原应用。小程序更新由红糖云服检查。')).toBe(true);
 await ReactTestRenderer.act(async()=>{jest.runOnlyPendingTimers();tree!.unmount();});initialize.mockRestore();jest.useRealTimers();
});
