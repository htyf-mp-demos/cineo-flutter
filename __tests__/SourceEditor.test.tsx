import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {BackHandler,DeviceEventEmitter,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SourceEditorScreen,sourceTypeMenuLayout} from '../src/ui/Sources';
import {SourceStore} from '../src/core/sourceStore';
import type {StoredSource} from '../src/core/sourceStore';

const mockValues=new Map<string,string>(),mockStore=new SourceStore({getString:key=>mockValues.get(key),set:(key,value)=>mockValues.set(key,value)});
let mockVisible=false;
jest.mock('../src/core/storage',()=>({get sourceStore(){return mockStore;},sourceGroups:{}}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({}))}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>({visible:mockVisible})}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const navigation={goBack:jest.fn(),navigate:jest.fn()};
const source:StoredSource={id:'a',name:'旧名称',baseUrl:'https://example.test/api',type:'macCmsApi',enabled:true,isFavorite:true,isDefault:true,coverMode:'landscape'};
const texts=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
const byLabel=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityLabel:label})[0];
async function mount(initial?:StoredSource){let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceEditorScreen navigation={navigation as never} route={{key:'SourceEditor',name:'SourceEditor',params:{source:initial}}}/>);});return tree;}
let measure:jest.SpyInstance,anchorY=250;
beforeEach(()=>{mockValues.clear();mockVisible=false;navigation.goBack.mockClear();anchorY=250;measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,callback){if(typeof callback!=='function')return;if(this.props.testID==='source-type-anchor')callback(32,anchorY,320,56);else if(this.props.testID==='source-editor-root')callback(0,0,390,800);});});
afterEach(()=>measure.mockRestore());

test('类型浮层对齐选中项并在小屏及胶囊附近保持可见',()=>{
 const anchor={x:32,y:250,width:320,height:56},viewport={width:390,height:800};
 expect(sourceTypeMenuLayout(anchor,viewport,1,null)).toEqual({left:32,top:198,width:320,height:160,scroll:0});
 const layout=sourceTypeMenuLayout({x:20,y:30,width:360,height:56},viewport,0,{left:290,right:380,top:10,bottom:70});expect(layout.top).toBeGreaterThanOrEqual(78);
 const compact=sourceTypeMenuLayout({x:10,y:60,width:300,height:56},{width:200,height:130},2,null);expect(compact.left).toBe(8);expect(compact.width).toBe(184);expect(compact.top+compact.height).toBeLessThanOrEqual(122);expect(compact.scroll).toBeGreaterThan(0);
});

test('校验名称、URL 和直链扩展名，切换类型后可保存 API 来源',async()=>{
 const tree=await mount();await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());expect(texts(tree)).toContain('请输入名称');expect(texts(tree)).toContain('请输入有效的 http 或 https 地址');expect(mockStore.list()).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{byLabel(tree,'名称').props.onChangeText('  新来源  ');byLabel(tree,'地址').props.onChangeText('https://example.test/api');});await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());expect(texts(tree)).toContain('直链地址需要以 .m3u8 或 .mp4 结尾');
 await ReactTestRenderer.act(async()=>byLabel(tree,'选择视频源类型').props.onPress());await ReactTestRenderer.act(async()=>byLabel(tree,'MacCMS 兼容 API').props.onPress());
 await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());expect(mockStore.list()).toEqual([expect.objectContaining({name:'新来源',baseUrl:'https://example.test/api',type:'macCmsApi',enabled:true})]);expect(navigation.goBack).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('编辑时保留期间完成的测速及其他来源配置',async()=>{
 mockStore.save(source);const tree=await mount(source);await ReactTestRenderer.act(async()=>byLabel(tree,'名称').props.onChangeText('新名称'));
 mockStore.save({...source,enabled:false,lastCheckedAt:123,lastLatencyMs:55,lastError:'测速失败'});
 await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());expect(mockStore.list()[0]).toEqual(expect.objectContaining({name:'新名称',enabled:false,lastCheckedAt:123,lastLatencyMs:55,lastError:'测速失败',isDefault:true,isFavorite:true,coverMode:'landscape'}));expect(navigation.goBack).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('已删除或新变为受保护的来源不会被旧编辑页重新写入',async()=>{
 mockStore.save(source);let tree=await mount(source);mockStore.remove(source.id);await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());expect(mockStore.list()).toHaveLength(0);expect(texts(tree)).toContain('视频源已不存在');expect(navigation.goBack).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());
 mockStore.save(source);tree=await mount(source);mockStore.save({...source,isAdult:true});await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());expect(mockStore.list()[0].isAdult).toBe(true);expect(texts(tree)).toContain('此视频源需要先解锁');expect(navigation.goBack).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('类型菜单打开时 Android 返回键只关闭菜单',async()=>{
 let handler:(()=>boolean)|undefined;const remove=jest.fn(),spy=jest.spyOn(BackHandler,'addEventListener').mockImplementation(((_event:string,callback:()=>boolean)=>{handler=callback;return {remove};}) as never);
 const tree=await mount();await ReactTestRenderer.act(async()=>byLabel(tree,'选择视频源类型').props.onPress());expect(byLabel(tree,'JSON API')).toBeDefined();await ReactTestRenderer.act(async()=>expect(handler!()).toBe(true));expect(tree.root.findAllByProps({accessibilityLabel:'JSON API'})).toHaveLength(0);expect(remove).toHaveBeenCalled();expect(navigation.goBack).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());spy.mockRestore();
});

test('类型菜单在表单上方显示，点击外部关闭且不改变类型',async()=>{
 const tree=await mount();await ReactTestRenderer.act(async()=>byLabel(tree,'选择视频源类型').props.onPress());
 expect(tree.root.findByProps({testID:'source-type-menu'})).toBeDefined();expect(byLabel(tree,'直链 HLS / MP4').props.accessibilityState.checked).toBe(true);
 await ReactTestRenderer.act(async()=>byLabel(tree,'关闭类型选择').props.onPress());
 expect(tree.root.findAllByProps({testID:'source-type-menu'})).toHaveLength(0);expect(texts(tree)).toContain('直链 HLS / MP4');await ReactTestRenderer.act(async()=>tree.unmount());
});

test('键盘收起或表单滚动后重新定位菜单，关闭后迟到滚动不再打开',async()=>{
 jest.useFakeTimers();const tree=await mount();
 await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillShow',{endCoordinates:{height:300}}));
 await ReactTestRenderer.act(async()=>byLabel(tree,'选择视频源类型').props.onPress());
 const top=()=>StyleSheet.flatten(tree.root.findByProps({testID:'source-type-menu'}).props.style).top;
 const before=top();anchorY=320;
 await ReactTestRenderer.act(async()=>{DeviceEventEmitter.emit('keyboardWillHide',{});jest.advanceTimersByTime(20);});expect(top()).toBeGreaterThan(before);
 const onScroll=tree.root.findByProps({testID:'source-editor-scroll'}).props.onScroll;anchorY=360;
 await ReactTestRenderer.act(async()=>onScroll({}));expect(top()).toBe(356);
 await ReactTestRenderer.act(async()=>byLabel(tree,'关闭类型选择').props.onPress());await ReactTestRenderer.act(async()=>onScroll({}));
 expect(tree.root.findAllByProps({testID:'source-type-menu'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());jest.useRealTimers();
});

test('iOS 软键盘出现时缩小来源编辑页的滚动区域，收起后恢复',async()=>{
 const tree=await mount();jest.useFakeTimers();const scroll=jest.spyOn(ScrollView.prototype,'scrollToEnd').mockImplementation(()=>{});const bottom=()=>StyleSheet.flatten(tree.root.findByProps({testID:'source-editor-scroll'}).props.style).marginBottom;
 expect(bottom()).toBe(0);await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillShow',{endCoordinates:{height:300}}));expect(bottom()).toBe(300);
 expect(scroll).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>byLabel(tree,'地址').props.onFocus());await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(20));expect(scroll).toHaveBeenCalledWith({animated:true});
 await ReactTestRenderer.act(async()=>byLabel(tree,'保存视频源').props.onPress());await ReactTestRenderer.act(async()=>jest.advanceTimersByTime(20));expect(scroll).toHaveBeenCalledTimes(2);expect(texts(tree)).toContain('请输入有效的 http 或 https 地址');
 await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillHide',{}));expect(bottom()).toBe(0);await ReactTestRenderer.act(async()=>tree.unmount());scroll.mockRestore();jest.useRealTimers();
});
