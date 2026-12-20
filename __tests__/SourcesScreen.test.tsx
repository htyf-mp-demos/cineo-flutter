import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {SourceImportScreen,SourcesScreen} from '../src/ui/Sources';
import {SourceStore} from '../src/core/sourceStore';
import {SourceGroupStore} from '../src/core/sourceGroups';
const mockValues=new Map<string,string>(),mockStorage={getString:(key:string)=>mockValues.get(key),set:(key:string,value:string)=>{mockValues.set(key,value);}},mockStore=new SourceStore(mockStorage),mockGroups=new SourceGroupStore(mockStorage),mockProbe=jest.fn();
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({probe:(...args:unknown[])=>mockProbe(...args)}))}));
jest.mock('../src/core/storage',()=>({get sourceStore(){return mockStore;},get sourceGroups(){return mockGroups;}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
test('读取来源失败时显示重试界面，恢复后显示实际列表',async()=>{
 mockValues.clear();mockStore.save({id:'site',name:'测试站',baseUrl:'https://example.test/api',type:'macCmsApi',enabled:true});
 const read=jest.spyOn(mockStore,'list').mockImplementationOnce(()=>{throw new Error('本地存储不可读');});
 const Text=require('react-native').Text;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 const text=()=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
 expect(text()).toContain('视频源加载失败');expect(text()).not.toContain('还没有收藏来源');expect(tree.root.findAllByProps({accessibilityLabel:'按名称搜索视频源'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'重新加载视频源'}).props.onPress());
 expect(text()).toContain('普通源 1');expect(text()).not.toContain('视频源加载失败');
 read.mockImplementationOnce(()=>{throw new Error('读取失败');});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'刷新视频源'}).props.onPress());
 expect(text()).toContain('视频源加载失败');expect(text()).not.toContain('普通源 1');
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'重新加载视频源'}).props.onPress());expect(text()).toContain('普通源 1');
 await ReactTestRenderer.act(async()=>tree.unmount());read.mockRestore();
});
test('站点测速可并发，完成后保留用户更改且忽略旧地址结果',async()=>{
 jest.useFakeTimers();mockValues.clear();mockProbe.mockReset();const source=(id:string)=>({id,name:`源${id}`,baseUrl:`https://${id}.example.test`,type:'macCmsApi' as const,enabled:true});mockStore.save(source('a'));mockStore.save(source('b'));
 const pending=new Map<string,(value:unknown)=>void>();mockProbe.mockImplementation((s:{id:string})=>new Promise(resolve=>pending.set(s.id,resolve)));
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 const tab=tree!.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(require('react-native').Text).some(text=>text.props.children==='普通源 2'))!;
 await ReactTestRenderer.act(async()=>{tab.props.onPress();});const button=(label:string)=>tree!.root.findAllByProps({accessibilityLabel:label})[0];
 await ReactTestRenderer.act(async()=>{button('源a 连通性测试 / 测速').props.onPress();button('源b 连通性测试 / 测速').props.onPress();});expect(mockProbe).toHaveBeenCalledTimes(2);expect(tree!.root.findByProps({testID:'source-probe-a'})).toBeDefined();expect(button('源a 连通性测试 / 测速').props.accessibilityState.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>{button('源a启用').props.onPress();});const b=mockStore.list().find(item=>item.id==='b')!;mockStore.save({...b,baseUrl:'https://new.example.test'});
 await ReactTestRenderer.act(async()=>{pending.get('a')!({isReachable:true,latencyMs:12});pending.get('b')!({isReachable:false,error:'旧结果'});await Promise.resolve();});
 expect(tree!.root.findAllByProps({testID:'source-probe-a'})).toHaveLength(0);const updated=mockStore.list();expect(updated.find(item=>item.id==='a')).toEqual(expect.objectContaining({enabled:false,lastLatencyMs:12}));expect(updated.find(item=>item.id==='b')?.lastError).toBeUndefined();
 await ReactTestRenderer.act(async()=>{tree!.unmount();jest.runOnlyPendingTimers();});jest.useRealTimers();
});

test('直链测速遵循源应用的协议和路径规则，不访问网络',async()=>{
 mockValues.clear();mockProbe.mockReset();const Text=require('react-native').Text;
 for(const [id,baseUrl] of [['good','https://example.test/video.M3U8?token=abc'],['bad','ftp://example.test/video.m3u8'],['invalid','不是地址']])mockStore.save({id,name:id,baseUrl,type:'direct',enabled:true});
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='普通源 3'))!.props.onPress());
 const run=async(id:string)=>ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:`${id} 连通性测试 / 测速`}).props.onPress());
 const text=()=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
 await run('good');expect(text()).toContain('连通性测试通过');
 await run('bad');expect(text()).toContain('连通性测试未通过，请检查视频源配置');
 await run('invalid');expect(text()).toContain('连通性测试未通过，请检查视频源配置');expect(mockProbe).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('删除后重新导入同一站点保留分类筛选，重新同步后仍生效',async()=>{
 mockValues.clear();mockStore.save({id:'site',name:'测试站',baseUrl:'https://example.test/api',type:'macCmsApi',enabled:true});
 mockGroups.refresh('site',[{id:'movie',name:'电影'},{id:'action',name:'动作',parentId:'movie'},{id:'drama',name:'剧情',parentId:'movie'}],1);mockGroups.setEnabled('site',new Set(['action']),false,2);
 let tree!:ReactTestRenderer.ReactTestRenderer;const navigation={goBack:jest.fn(),navigate:jest.fn()};const Text=require('react-native').Text;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={navigation as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='普通源 1'))!.props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'测试站 删除'}).props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'确认删除'}).props.onPress());
 expect(mockStore.list()).toHaveLength(0);expect(mockGroups.list('site').find(item=>item.categoryId==='action')?.enabled).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceImportScreen navigation={navigation as never} route={{key:'SourceImport',name:'SourceImport',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'配置 JSON'}).props.onChangeText(JSON.stringify({api_site:{site:{name:'测试站',api:'https://example.test/api'}}})));
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='导入'))!.props.onPress());
 expect(mockStore.list().map(item=>item.id)).toEqual(['site']);
 mockGroups.refresh('site',[{id:'movie',name:'电影'},{id:'action',name:'动作',parentId:'movie'},{id:'drama',name:'剧情',parentId:'movie'}],3);
 expect(mockGroups.list('site').find(item=>item.categoryId==='action')?.enabled).toBe(false);expect(mockGroups.list('site').find(item=>item.categoryId==='drama')?.enabled).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('列表内导入后立即刷新来源，逐条显示被跳过的配置',async()=>{
 mockValues.clear();mockProbe.mockClear();const Text=require('react-native').Text;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'导入资源站配置'}).props.onPress());
 const config={api_site:{good:{name:'有效源',api:'https://valid.example/api'},plain:{name:'HTTP 源',api:'http://plain.example/api'},bad:{name:'错误源',api:'file:///tmp/source'}}};
 await ReactTestRenderer.act(async()=>{tree.root.findByProps({accessibilityLabel:'配置 JSON'}).props.onChangeText(JSON.stringify(config));tree.root.findByProps({accessibilityLabel:'允许 HTTP 站点'}).props.onPress();});
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children===label))!;
 await ReactTestRenderer.act(async()=>button('导入').props.onPress());
 expect(mockStore.list().map(item=>item.id)).toEqual(['good']);expect(mockProbe).not.toHaveBeenCalled();expect(tree.root.findAllByProps({accessibilityLabel:'配置 JSON'})).toHaveLength(0);
 expect(tree.root.findAllByType(Text).some(node=>node.props.children==='导入提示')).toBe(true);expect(tree.root.findAllByType(Text).some(node=>JSON.stringify(node.props.children).includes('plain'))).toBe(true);
 await ReactTestRenderer.act(async()=>button('知道了').props.onPress());expect(tree.root.findAllByType(Text).some(node=>node.props.children==='导入提示')).toBe(false);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='普通源 1')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('加载默认 JSON 并在列表内导入后设置 360 为默认源',async()=>{
 mockValues.clear();mockStore.ensureBuiltInSource();mockProbe.mockClear();const Text=require('react-native').Text;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'导入资源站配置'}).props.onPress());
 const button=(label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children===label))!;
 await ReactTestRenderer.act(async()=>button('加载默认配置').props.onPress());await ReactTestRenderer.act(async()=>button('导入').props.onPress());
 expect(mockStore.list()).toHaveLength(20);expect(mockStore.defaultSource()?.id).toBe('zy360');expect(mockProbe).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('手动导入相同的 360 配置不重复创建来源或取消默认选择',async()=>{
 mockValues.clear();mockStore.ensureBuiltInSource();mockProbe.mockClear();const Text=require('react-native').Text;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceImportScreen navigation={{goBack:jest.fn()} as never} route={{key:'SourceImport',name:'SourceImport',params:undefined}}/>);});
 const config={api_site:{zy360:{api:'https://360zy.com/api.php/provide/vod',name:'360资源',is_adult:false}}};
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'配置 JSON'}).props.onChangeText(JSON.stringify(config)));
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='导入'))!.props.onPress());
 expect(mockStore.list()).toHaveLength(1);expect(mockStore.defaultSource()).toEqual(expect.objectContaining({id:'zy360',name:'360资源',isAdult:false,isDefault:true}));expect(mockProbe).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());
});

test('iOS 键盘出现时导入弹层避让，关闭后恢复',async()=>{
 mockValues.clear();const {DeviceEventEmitter,StyleSheet,Platform}=require('react-native');expect(Platform.OS).toBe('ios');let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'导入资源站配置'}).props.onPress());
 const bottom=()=>StyleSheet.flatten(tree.root.findByProps({testID:'source-import-keyboard'}).props.style).marginBottom;
 expect(StyleSheet.flatten(tree.root.findByProps({accessibilityViewIsModal:true}).props.style).bottom).toBe(0);expect(bottom()).toBe(0);await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillShow',{endCoordinates:{height:300}}));expect(bottom()).toBe(300);
 await ReactTestRenderer.act(async()=>DeviceEventEmitter.emit('keyboardWillHide',{}));expect(bottom()).toBe(0);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('导入配置框随内容增长并在上限后允许内部滚动',async()=>{
 mockValues.clear();const {StyleSheet}=require('react-native');let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'导入资源站配置'}).props.onPress());
 const input=()=>tree.root.findByProps({accessibilityLabel:'配置 JSON'}),height=()=>StyleSheet.flatten(tree.root.findByProps({testID:'source-import-input-box'}).props.style).height;
 expect(height()).toBe(184);expect(input().props.scrollEnabled).toBe(false);
 await ReactTestRenderer.act(async()=>input().props.onContentSizeChange({nativeEvent:{contentSize:{height:220,width:200}}}));expect(height()).toBe(244);
 await ReactTestRenderer.act(async()=>input().props.onContentSizeChange({nativeEvent:{contentSize:{height:600,width:200}}}));expect(height()).toBe(304);expect(input().props.scrollEnabled).toBe(true);
 await ReactTestRenderer.act(async()=>input().props.onContentSizeChange({nativeEvent:{contentSize:{height:20,width:200}}}));expect(height()).toBe(184);expect(input().props.scrollEnabled).toBe(false);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'加载默认配置'}).props.onPress());expect(height()).toBe(304);expect(input().props.scrollEnabled).toBe(true);
 await ReactTestRenderer.act(async()=>input().props.onContentSizeChange({nativeEvent:{contentSize:{height:20,width:200}}}));expect(height()).toBe(304);
 await ReactTestRenderer.act(async()=>input().props.onChangeText('{}'));expect(height()).toBe(184);expect(input().props.scrollEnabled).toBe(false);
 await ReactTestRenderer.act(async()=>input().props.onChangeText('x'.repeat(400)));
 const oldMeasure=tree.root.findByProps({testID:'source-import-measure'}).props.onTextLayout;
 const oldContentSizeChange=input().props.onContentSizeChange;
 await ReactTestRenderer.act(async()=>oldMeasure({nativeEvent:{lines:Array(12).fill({})}}));expect(height()).toBe(264);
 await ReactTestRenderer.act(async()=>input().props.onChangeText('{}'));expect(height()).toBe(184);
 await ReactTestRenderer.act(async()=>oldMeasure({nativeEvent:{lines:Array(14).fill({})}}));expect(height()).toBe(184);
 await ReactTestRenderer.act(async()=>oldContentSizeChange({nativeEvent:{contentSize:{height:600,width:200}}}));expect(height()).toBe(184);expect(input().props.scrollEnabled).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('来源筛选无匹配时保留当前标签的原应用空状态',async()=>{
 mockValues.clear();mockStore.save({id:'site',name:'测试站',baseUrl:'https://example.test/api',type:'macCmsApi',enabled:true});
 const Text=require('react-native').Text;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 const text=()=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
 expect(text()).toContain('还没有收藏来源');expect(text()).toContain('点按来源卡片上的星标');
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'按名称搜索视频源'}).props.onChangeText('无匹配'));
 expect(text()).toContain('还没有收藏来源');
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(item=>item.props.children==='普通源 0'))!.props.onPress());
 expect(text()).toContain('还没有视频源');expect(text()).toContain('添加你有权访问的 HLS、MP4 或 JSON API 地址');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('删除来源先显示确认弹窗，取消或关闭不会删除',async()=>{
 mockValues.clear();mockStore.save({id:'site',name:'保留站',baseUrl:'https://example.test/api',type:'macCmsApi',enabled:true});
 const Text=require('react-native').Text;let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(item=>item.props.children==='普通源 1'))!.props.onPress());
 const open=async()=>ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'保留站 删除'}).props.onPress());
 await open();expect(tree.root.findAllByType(Text).some(item=>item.props.children==='删除视频源？')).toBe(true);expect(mockStore.list()).toHaveLength(1);
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(item=>item.props.children==='取消'))!.props.onPress());
 expect(mockStore.list()).toHaveLength(1);expect(tree.root.findAllByProps({accessibilityLabel:'确认删除'})).toHaveLength(0);
 await open();await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'关闭删除确认'}).props.onPress());expect(mockStore.list()).toHaveLength(1);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('测速期间来源类型改变时不把旧结果写入新配置',async()=>{
 mockValues.clear();mockProbe.mockReset();const source={id:'site',name:'测试站',baseUrl:'https://example.test/video.m3u8',type:'macCmsApi' as const,enabled:true};mockStore.save(source);
 let finish!:(value:unknown)=>void;mockProbe.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcesScreen navigation={{goBack:jest.fn(),navigate:jest.fn()} as never} route={{key:'Sources',name:'Sources',params:undefined}}/>);});
 const Text=require('react-native').Text;await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'tab'}).find(node=>node.findAllByType(Text).some(text=>text.props.children==='普通源 1'))!.props.onPress());
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'测试站 连通性测试 / 测速'}).props.onPress());
 mockStore.save({...source,type:'direct'});
 await ReactTestRenderer.act(async()=>{finish({isReachable:false,error:'旧 API 失败',latencyMs:123});await Promise.resolve();});
 const latest=mockStore.list()[0];expect(latest.type).toBe('direct');expect(latest.lastCheckedAt).toBeUndefined();expect(latest.lastError).toBeUndefined();
 expect(tree.root.findAllByType(Text).some(node=>String(node.props.children).includes('旧 API 失败'))).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
