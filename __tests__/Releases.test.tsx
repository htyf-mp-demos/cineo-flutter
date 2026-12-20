import React from 'react';import ReactTestRenderer from 'react-test-renderer';import {Image,Text} from 'react-native';import {ReleasesScreen,ReleaseWebScreen} from '../src/ui/Releases';
import {WebView} from 'react-native-webview';
import {ReleaseMarkdown} from '../src/ui/ReleaseMarkdown';
jest.mock('react-native-webview',()=>({WebView:'WebView'}));import {RELEASES_URL} from '../src/core/releases';
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const navigation={goBack:jest.fn()},route={key:'Releases',name:'Releases',params:undefined};
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(text=>text.props.children===label));
test('查看原应用日志、展开链接并打开下载页',async()=>{const open=jest.fn(async()=>{}),load=jest.fn(async()=>({version:'v1.4.0',url:RELEASES_URL,notes:'# 新版\n- [详情](https://example.test)\n一\n二\n三\n四\n五',publishedAt:null}));let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleasesScreen navigation={navigation as never} route={route as never} load={load} openUrl={open}/>);});expect(load).toHaveBeenCalledTimes(1);expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='原应用发现新版本 v1.4.0')).toBe(true);
 await ReactTestRenderer.act(async()=>{button(tree!,'查看全部')!.props.onPress();});await ReactTestRenderer.act(async()=>{tree!.root.findByProps({accessibilityRole:'link'}).props.onPress();});expect(open).toHaveBeenCalledWith('https://example.test');
 await ReactTestRenderer.act(async()=>{button(tree!,'打开原应用版本下载页')!.props.onPress();});expect(open).toHaveBeenCalledWith(RELEASES_URL);await ReactTestRenderer.act(async()=>{tree!.unmount();});});
test('网络失败可重新检查',async()=>{const load=jest.fn().mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce({version:'v1.3.5',url:RELEASES_URL,notes:'',publishedAt:null});let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleasesScreen navigation={navigation as never} route={route as never} load={load} openUrl={jest.fn()}/>);});expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='检查更新失败')).toBe(true);await ReactTestRenderer.act(async()=>{button(tree!,'检查更新')!.props.onPress();});expect(load).toHaveBeenCalledTimes(2);expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='原应用版本信息')).toBe(true);await ReactTestRenderer.act(async()=>{tree!.unmount();});});

test('下载页在小程序内导航并阻止自定义协议',async()=>{const nav={goBack:jest.fn(),navigate:jest.fn()},load=async()=>({version:'v1.3.5',url:RELEASES_URL,notes:'',publishedAt:null});let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleasesScreen navigation={nav as never} route={route as never} load={load}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'打开原应用版本下载页')!.props.onPress();});expect(nav.navigate).toHaveBeenCalledWith('ReleaseWeb',{url:RELEASES_URL});await ReactTestRenderer.act(async()=>{tree!.unmount();});
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleaseWebScreen navigation={nav as never} route={{key:'ReleaseWeb',name:'ReleaseWeb',params:{url:RELEASES_URL}} as never}/>);});const web=tree!.root.findByType(WebView);expect(web.props.source.uri).toBe(RELEASES_URL);expect(web.props.onShouldStartLoadWithRequest({url:'https://github.com/test'})).toBe(true);expect(web.props.onShouldStartLoadWithRequest({url:'custom:action'})).toBe(false);await ReactTestRenderer.act(async()=>{web.props.onError();});expect(tree!.root.findAllByProps({accessibilityRole:'alert'}).length).toBeGreaterThan(0);await ReactTestRenderer.act(async()=>{tree!.unmount();});});
test('打开发布页失败不会误报版本检查失败',async()=>{const load=async()=>({version:'v1.3.5',url:RELEASES_URL,notes:'',publishedAt:null});let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleasesScreen navigation={navigation as never} route={route as never} load={load} openUrl={async()=>{throw Error('unavailable');}}/>);});await ReactTestRenderer.act(async()=>{button(tree!,'打开原应用版本下载页')!.props.onPress();});expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='无法打开版本下载页面')).toBe(true);expect(tree!.root.findAllByType(Text).some(node=>node.props.children==='原应用版本信息')).toBe(true);await ReactTestRenderer.act(async()=>{tree!.unmount();});});

test('展开日志保留嵌套列表、强调、代码和带下划线及实体的链接',async()=>{
 const open=jest.fn(),notes='# 更新\n\n- **重要** [查看说明](https://example.test/release_notes?a=1&amp;b=two_words)\n  - 嵌套项目\n\n> 引用内容\n\n`a &amp; b`\n\n```text\nkeep_this_value\n```\n\n不安全 [链接](javascript:alert(1))';let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleaseMarkdown notes={notes} open={open}/>);});
 const texts=tree.root.findAllByType(Text);expect(texts.some(node=>node.props.style?.fontWeight==='700'&&node.findAllByType(Text).some(child=>child.props.children==='重要'))).toBe(true);
 expect(texts.some(node=>node.props.children==='keep_this_value')).toBe(true);expect(texts.some(node=>node.props.children==='a &amp; b')).toBe(true);expect(texts.some(node=>node.props.children==='嵌套项目')).toBe(true);expect(texts.some(node=>node.props.children==='引用内容')).toBe(true);
 const links=tree.root.findAllByType(Text).filter(node=>node.props.accessibilityRole==='link');expect(links).toHaveLength(1);await ReactTestRenderer.act(async()=>links[0].props.onPress());expect(open).toHaveBeenCalledWith('https://example.test/release_notes?a=1&b=two_words');
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('日志表格和远程图片可展示，图片失败时显示替代文字',async()=>{
 const notes='| 版本 | 状态 |\n|---|---|\n| v1 | 完成 |\n\n![预览](https://example.test/preview.png)';let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleaseMarkdown notes={notes} open={jest.fn()}/>);});
 const texts=tree.root.findAllByType(Text);expect(texts.some(node=>node.props.children==='版本')).toBe(true);expect(texts.some(node=>node.props.children==='完成')).toBe(true);
 const picture=tree.root.findByType(Image);expect(picture.props.source.uri).toBe('https://example.test/preview.png');
 await ReactTestRenderer.act(async()=>picture.props.onError());expect(tree.root.findAllByType(Image)).toHaveLength(0);expect(tree.root.findAllByType(Text).some(node=>node.props.children==='预览')).toBe(true);
 await ReactTestRenderer.act(async()=>tree.unmount());
});


test('版本检查和打开下载页时显示原页大小的加载圆环',async()=>{
 let finishLoad!:(value:{version:string;url:string;notes:string;publishedAt:null})=>void,finishOpen!:()=>void;
 const load=()=>new Promise<{version:string;url:string;notes:string;publishedAt:null}>(resolve=>{finishLoad=resolve;}),open=()=>new Promise<void>(resolve=>{finishOpen=resolve;});let tree!:ReactTestRenderer.ReactTestRenderer;
 const indicator=require('../src/ui/CircularLoadingIndicator').CircularLoadingIndicator;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<ReleasesScreen navigation={navigation as never} route={route as never} load={load} openUrl={open}/>);});
 expect(tree.root.findByType(indicator).props).toMatchObject({size:20,strokeWidth:2});
 await ReactTestRenderer.act(async()=>{finishLoad({version:'v1.3.5',url:RELEASES_URL,notes:'',publishedAt:null});await Promise.resolve();});
 await ReactTestRenderer.act(async()=>{button(tree,'打开原应用版本下载页')!.props.onPress();});
 expect(tree.root.findByType(indicator).props).toMatchObject({size:18,strokeWidth:2,color:'#251300'});
 await ReactTestRenderer.act(async()=>{finishOpen();await Promise.resolve();});expect(tree.root.findAllByType(indicator)).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
