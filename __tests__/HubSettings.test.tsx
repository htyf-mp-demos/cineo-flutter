import React from 'react';import ReactTestRenderer from 'react-test-renderer';import {Text,View} from 'react-native';
import {HubSettingsScreen} from '../src/ui/HubSettings';
jest.mock('../src/platform/hub',()=>({hubSession:null}));
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const navigation={goBack:jest.fn()},route={key:'HubSettings',name:'HubSettings',params:undefined};
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.findAllByType(Text).some(text=>text.props.children===label));
test('安全存储不可用时清楚显示状态且不展示绑定表单',async()=>{
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HubSettingsScreen navigation={navigation as never} route={route as never} session={null}/>);});
 expect(tree!.root.findAllByProps({accessibilityLabel:'8 位 PIN'})).toHaveLength(0);expect(tree!.root.findAllByType(Text).some(node=>typeof node.props.children==='string'&&node.props.children.includes('系统安全存储'))).toBe(true);await ReactTestRenderer.act(async()=>{tree!.unmount();});
});
test('绑定需要 8 位 PIN，解绑必须二次确认',async()=>{
 let bound=false;const session={status:jest.fn(async()=>({bound,hubUrl:bound?'https://hub.test':null,revoked:false,resyncPending:false,staleOutboxCount:0,lastError:'',cursor:0,generation:0})),progressInterval:()=>10,bind:jest.fn(async()=>{bound=true;}),unbind:jest.fn(async()=>{bound=false;})};
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HubSettingsScreen navigation={navigation as never} route={route as never} session={session as never}/>);});
 const input=tree!.root.findByProps({accessibilityLabel:'8 位 PIN'}),url=tree!.root.findByProps({accessibilityLabel:'Hub 地址'});expect(button(tree!,'绑定设备')!.props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>{url.props.onChangeText('https://hub.test');input.props.onChangeText('12a3456789');});expect(input.props.value).toBe('12345678');expect(button(tree!,'绑定设备')!.props.disabled).toBe(false);
 await ReactTestRenderer.act(async()=>{button(tree!,'绑定设备')!.props.onPress();});expect(session.bind).toHaveBeenCalledWith('https://hub.test','12345678');expect(tree!.root.findAllByProps({accessibilityLabel:'8 位 PIN'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{button(tree!,'解除本机绑定')!.props.onPress();});expect(session.unbind).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{button(tree!,'取消')!.props.onPress();});expect(session.unbind).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{button(tree!,'解除本机绑定')!.props.onPress();});await ReactTestRenderer.act(async()=>{button(tree!,'解除绑定')!.props.onPress();});expect(session.unbind).toHaveBeenCalledTimes(1);expect(tree!.root.findAllByProps({accessibilityLabel:'8 位 PIN'}).length).toBeGreaterThan(0);await ReactTestRenderer.act(async()=>{tree!.unmount();});
});
test('重建需明确确认并在完成后同步',async()=>{
 const session={status:jest.fn(async()=>({bound:true,hubUrl:'https://hub.test',revoked:false,resyncPending:true,staleOutboxCount:3,lastError:'',cursor:1,generation:2})),progressInterval:()=>10,resolveResync:jest.fn(async()=>true),syncNow:jest.fn(async()=>({}))};
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HubSettingsScreen navigation={navigation as never} route={route as never} session={session as never}/>);});
 await ReactTestRenderer.act(async()=>{button(tree!,'从当前本机记录重新生成并同步')!.props.onPress();});expect(session.resolveResync).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>{button(tree!,'重建并同步')!.props.onPress();});expect(session.resolveResync).toHaveBeenCalledTimes(1);expect(session.syncNow).toHaveBeenCalledTimes(1);await ReactTestRenderer.act(async()=>{tree!.unmount();});
});

test('分别保留推送和拉取结果，失败时不显示原始异常',async()=>{
 const session={status:jest.fn(async()=>({bound:true,hubUrl:'https://hub.test',revoked:false,resyncPending:false,staleOutboxCount:0,lastError:'',cursor:0,generation:0})),progressInterval:()=>10,pushAll:jest.fn(async(onProgress:(sent:number,total:number)=>void)=>{onProgress(2,2);return {accepted:1,ignored:1,failed:0,blocked:null};}),pullNow:jest.fn(async()=>({})),syncNow:jest.fn(async()=>({}))};
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HubSettingsScreen navigation={navigation as never} route={route as never} session={session as never}/>);});
 const text=()=>tree.root.findAllByType(Text).map(node=>typeof node.props.children==='string'?node.props.children:'');
 await ReactTestRenderer.act(async()=>button(tree,'推送全部')!.props.onPress());expect(text()).toContain('最近推送：成功 1 条 · 忽略 1 条 · 失败 0 条');
 await ReactTestRenderer.act(async()=>button(tree,'立即拉取')!.props.onPress());expect(text()).toContain('最近推送：成功 1 条 · 忽略 1 条 · 失败 0 条');expect(text().some(value=>/^最近拉取：拉取成功 · \d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3}$/.test(value))).toBe(true);
 session.pushAll.mockRejectedValueOnce(Error('private-token'));await ReactTestRenderer.act(async()=>button(tree,'推送全部')!.props.onPress());expect(text()).toContain('最近推送：推送失败：同步操作未完成，请检查连接和安全存储后重试');expect(text().join(' ')).not.toContain('private-token');expect(text().some(value=>value.startsWith('最近拉取：拉取成功'))).toBe(true);
 session.pullNow.mockRejectedValueOnce(Error('private-address'));await ReactTestRenderer.act(async()=>button(tree,'立即拉取')!.props.onPress());expect(text()).toContain('最近拉取：拉取失败：同步操作未完成，请检查连接和安全存储后重试');expect(text().join(' ')).not.toContain('private-address');
 await ReactTestRenderer.act(async()=>button(tree,'推送并拉取')!.props.onPress());expect(text()).toContain('最近拉取：推送并拉取完成');expect(text().some(value=>value.startsWith('最近推送：推送失败'))).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('推送间隔菜单可关闭并保存选择，持久化失败会提示',async()=>{
 const measure=jest.spyOn(View.prototype,'measureInWindow').mockImplementation(function(this:React.Component<{testID?:string}>,cb){if(typeof cb!=='function')return;if(this.props.testID==='hub-interval-anchor')cb(30,280,100,48);else if(this.props.testID==='hub-screen-root')cb(0,0,400,800);});
 const session={status:jest.fn(async()=>({bound:true,hubUrl:'https://hub.test',revoked:false,resyncPending:false,staleOutboxCount:0,lastError:'',cursor:1,generation:2})),progressInterval:()=>10,setProgressInterval:jest.fn()};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HubSettingsScreen navigation={navigation as never} route={route as never} session={session as never}/>);});
 const open=()=>tree.root.findByProps({accessibilityLabel:'进度推送间隔'}).props.onPress();
 await ReactTestRenderer.act(async()=>open());expect(tree.root.findByProps({accessibilityLabel:'10 秒'}).props.accessibilityState.checked).toBe(true);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'关闭推送间隔'}).props.onPress());expect(session.setProgressInterval).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>open());await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'30 秒'}).props.onPress());expect(session.setProgressInterval).toHaveBeenCalledWith(30);
 session.setProgressInterval.mockImplementationOnce(()=>{throw Error('storage');});await ReactTestRenderer.act(async()=>open());await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'60 秒'}).props.onPress());expect(tree.root.findByProps({accessibilityRole:'alert'}).props.children).toBe('更新推送间隔失败，请重试');
 await ReactTestRenderer.act(async()=>tree.unmount());measure.mockRestore();
});
