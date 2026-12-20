import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,BackHandler,PanResponder,ScrollView,Switch,Text,View} from 'react-native';
import {FiltersScreen} from '../src/ui/Filters';
import {DEFAULT_FILTER_TEMPLATE,FilterStore} from '../src/core/m3u8Filter';

const mockValues=new Map<string,string>(),mockStore=new FilterStore({getString:key=>mockValues.get(key),set:(key,value)=>{mockValues.set(key,value);}});
jest.mock('../src/core/storage',()=>({get filterStore(){return mockStore;}}));
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const navigation={goBack:jest.fn(),navigate:jest.fn()};
const route={key:'Filters',name:'Filters' as const,params:undefined};
const control=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>child.props.children===label))!;
beforeEach(()=>{mockValues.clear();navigation.goBack.mockClear();});

test('新增预填原版模板，保存、切换、编辑与删除配置',async()=>{
 jest.useFakeTimers();jest.setSystemTime(100000);const measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,cb){if(typeof cb!=='function')return;if(this.props.testID==='filter-menu-anchor')cb(320,200,48,48);else if(this.props.testID==='filter-screen-root')cb(0,0,400,800);});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<FiltersScreen navigation={navigation as never} route={route}/>);});
 await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());
 const field=(label:string)=>tree.root.findAllByProps({accessibilityLabel:label})[0];
 expect(field('代理地址模板').props.value).toBe(DEFAULT_FILTER_TEMPLATE);
 await ReactTestRenderer.act(async()=>{field('配置名称').props.onChangeText('首选');tree.root.findAllByType(Switch).find(node=>node.props.accessibilityLabel==='启用此配置')!.props.onValueChange(true);});
 await ReactTestRenderer.act(async()=>control(tree,'保存配置').props.onPress());expect(mockStore.active()?.name).toBe('首选');
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(1);control(tree,'添加配置').props.onPress();});
 await ReactTestRenderer.act(async()=>{field('配置名称').props.onChangeText('备用');});await ReactTestRenderer.act(async()=>control(tree,'保存配置').props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findAllByType(Switch).find(node=>node.props.accessibilityLabel==='备用启用')!.props.onValueChange(true));expect(mockStore.active()?.name).toBe('备用');
 await ReactTestRenderer.act(async()=>control(tree,'备用 配置操作').props.onPress());expect(control(tree,'关闭配置操作')).toBeTruthy();await ReactTestRenderer.act(async()=>control(tree,'关闭配置操作').props.onPress());expect(mockStore.list()).toHaveLength(2);expect(tree.root.findAllByProps({accessibilityLabel:'关闭配置操作'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>control(tree,'备用 配置操作').props.onPress());await ReactTestRenderer.act(async()=>control(tree,'编辑').props.onPress());
 expect(field('配置名称').props.value).toBe('备用');await ReactTestRenderer.act(async()=>field('配置名称').props.onChangeText('更新后的备用'));await ReactTestRenderer.act(async()=>control(tree,'保存配置').props.onPress());expect(mockStore.active()?.name).toBe('更新后的备用');
 await ReactTestRenderer.act(async()=>control(tree,'更新后的备用 配置操作').props.onPress());await ReactTestRenderer.act(async()=>control(tree,'删除').props.onPress());
 expect(mockStore.list()).toHaveLength(2);await ReactTestRenderer.act(async()=>control(tree,'取消').props.onPress());expect(mockStore.list()).toHaveLength(2);
 await ReactTestRenderer.act(async()=>control(tree,'更新后的备用 配置操作').props.onPress());await ReactTestRenderer.act(async()=>control(tree,'删除').props.onPress());await ReactTestRenderer.act(async()=>control(tree,'删除').props.onPress());
 expect(mockStore.list().map(item=>item.name)).toEqual(['首选']);
 await ReactTestRenderer.act(async()=>{tree.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();measure.mockRestore();
});

test('无效表单保留输入并显示错误，取消不会创建配置',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<FiltersScreen navigation={navigation as never} route={route}/>);});
 await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());await ReactTestRenderer.act(async()=>control(tree,'保存配置').props.onPress());
 expect(tree.root.findAllByProps({accessibilityRole:'alert'}).some(node=>node.props.children==='请输入配置名称')).toBe(true);expect(mockStore.list()).toHaveLength(0);
 const field=(label:string)=>tree.root.findAllByProps({accessibilityLabel:label})[0];await ReactTestRenderer.act(async()=>{field('配置名称').props.onChangeText('测试');field('代理地址模板').props.onChangeText('https://example.test');});
 await ReactTestRenderer.act(async()=>control(tree,'保存配置').props.onPress());expect(mockStore.list()).toHaveLength(0);expect(field('配置名称').props.value).toBe('测试');
 await ReactTestRenderer.act(async()=>control(tree,'关闭过滤配置编辑').props.onPress());expect(mockStore.list()).toHaveLength(0);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('代理模板显示两至四行，长文本可内部滚动且缩短后收回',async()=>{
 const {StyleSheet}=require('react-native');let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<FiltersScreen navigation={navigation as never} route={route}/>);});
 await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());const input=()=>tree.root.findByProps({accessibilityLabel:'代理地址模板'}),height=()=>StyleSheet.flatten(input().props.style).height;
 expect(height()).toBe(44);expect(input().props.scrollEnabled).toBe(false);
 await ReactTestRenderer.act(async()=>input().props.onChangeText('one\ntwo\nthree\nfour\nfive'));expect(height()).toBe(88);expect(input().props.scrollEnabled).toBe(true);
 const oldLayout=tree.root.findByProps({testID:'filter-template-measure'}).props.onTextLayout,oldSize=input().props.onContentSizeChange;
 await ReactTestRenderer.act(async()=>input().props.onChangeText('short'));expect(height()).toBe(44);expect(input().props.scrollEnabled).toBe(false);
 await ReactTestRenderer.act(async()=>{oldLayout({nativeEvent:{lines:[{},{},{},{}]}});oldSize({nativeEvent:{contentSize:{height:88}}});});expect(height()).toBe(44);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({testID:'filter-template-measure'}).props.onTextLayout({nativeEvent:{lines:[{},{},{}]}}));expect(height()).toBe(66);
 await ReactTestRenderer.act(async()=>input().props.onContentSizeChange({nativeEvent:{contentSize:{height:200}}}));expect(height()).toBe(88);expect(input().props.scrollEnabled).toBe(true);
 await ReactTestRenderer.act(async()=>control(tree,'关闭过滤配置编辑').props.onPress());expect(mockStore.list()).toHaveLength(0);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('Android 返回键先关闭编辑弹层',async()=>{
 let handler:(()=>boolean)|undefined;const remove=jest.fn(),spy=jest.spyOn(BackHandler,'addEventListener').mockImplementation(((_event:string,callback:()=>boolean)=>{handler=callback;return {remove};}) as never);
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<FiltersScreen navigation={navigation as never} route={route}/>);});
 await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());expect(tree.root.findAllByProps({accessibilityLabel:'配置名称'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{expect(handler!()).toBe(true);});expect(tree.root.findAllByProps({accessibilityLabel:'配置名称'})).toHaveLength(0);expect(navigation.goBack).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());expect(remove).toHaveBeenCalled();spy.mockRestore();
});

test('过滤编辑面板支持下拉关闭，输入框与滚动列表优先处理各自手势',async()=>{
 const configs:Array<Parameters<typeof PanResponder.create>[0]>=[],create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{configs.push(config);return create(config);});
 let finish:((result:{finished:boolean})=>void)|undefined;const timing=jest.spyOn(Animated,'timing').mockReturnValue({start:callback=>{finish=callback;},stop:jest.fn(),reset:jest.fn()}),spring=jest.spyOn(Animated,'spring').mockReturnValue({start:jest.fn(),stop:jest.fn(),reset:jest.fn()});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<FiltersScreen navigation={navigation as never} route={route}/>);});
 await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());const [sheet,header]=configs,event={} as never,gesture=(dx:number,dy:number,vy=0)=>({dx,dy,vy} as never);
 tree.root.findByProps({testID:'filter-editor-sheet'}).props.onLayout({nativeEvent:{layout:{height:400}}});const scroll=tree.root.findAllByType(ScrollView).find(node=>node.props.onScroll)!;
 scroll.props.onScroll({nativeEvent:{contentOffset:{y:40}}});expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);expect(header.onMoveShouldSetPanResponder!(event,gesture(0,30))).toBe(true);
 scroll.props.onScroll({nativeEvent:{contentOffset:{y:0}}});await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'代理地址模板'}).props.onFocus());expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'代理地址模板'}).props.onBlur());expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(true);expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(40,20))).toBe(false);
 await ReactTestRenderer.act(async()=>{sheet.onPanResponderRelease!(event,gesture(0,60));});expect(spring).toHaveBeenCalled();expect(tree.root.findByProps({testID:'filter-editor-sheet'})).toBeDefined();
 await ReactTestRenderer.act(async()=>{sheet.onPanResponderRelease!(event,gesture(0,240));});const oldFinish=finish!;await ReactTestRenderer.act(async()=>control(tree,'关闭过滤配置编辑').props.onPress());await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());
 await ReactTestRenderer.act(async()=>oldFinish({finished:true}));expect(tree.root.findByProps({testID:'filter-editor-sheet'})).toBeDefined();await ReactTestRenderer.act(async()=>{header.onPanResponderRelease!(event,gesture(0,20,.9));});await ReactTestRenderer.act(async()=>finish!({finished:true}));expect(tree.root.findAllByProps({testID:'filter-editor-sheet'})).toHaveLength(0);expect(mockStore.list()).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();spring.mockRestore();
});

test('键盘打开时表单错误和操作保留在避让区域，关闭后恢复',async()=>{
 const {DeviceEventEmitter,StyleSheet,Platform}=require('react-native');expect(Platform.OS).toBe('ios');let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<FiltersScreen navigation={navigation as never} route={route}/>);});
 await ReactTestRenderer.act(async()=>control(tree,'添加配置').props.onPress());
 await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillShow',{endCoordinates:{height:300}}));
 expect(StyleSheet.flatten(tree.root.findByProps({accessibilityViewIsModal:true}).props.style).bottom).toBe(0);expect(StyleSheet.flatten(tree.root.findByProps({testID:'filter-editor-sheet'}).props.style).marginBottom).toBe(300);
 await ReactTestRenderer.act(async()=>control(tree,'保存配置').props.onPress());expect(tree.root.findByProps({accessibilityRole:'alert'}).props.children).toBe('请输入配置名称');expect(control(tree,'关闭过滤配置编辑')).toBeTruthy();
 await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillHide',{}));expect(StyleSheet.flatten(tree.root.findByProps({testID:'filter-editor-sheet'}).props.style).marginBottom).toBe(0);
 await ReactTestRenderer.act(async()=>control(tree,'关闭过滤配置编辑').props.onPress());await ReactTestRenderer.act(async()=>tree.unmount());
});
