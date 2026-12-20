import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,BackHandler,PanResponder,Text} from 'react-native';
import {TmdbCacheOverlayHost,TmdbCacheSection} from '../src/ui/TmdbCacheSettings';

const mockStats=jest.fn(async()=>({totalBytes:2048,metadataCount:1,imageCount:2,overrideCount:1})),mockClearExpired=jest.fn(async(_maxAge:number)=>0),mockClearAll=jest.fn(async()=>{}),mockSetDays=jest.fn();
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/platform/tmdb',()=>({tmdbRetentionDays:()=>30,setTmdbRetentionDays:(days:number)=>mockSetDays(days),tmdbCache:{stats:()=>mockStats(),clearExpired:(age:number)=>mockClearExpired(age),clearAll:()=>mockClearAll()}}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const text=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>child.props.children===label))!;
beforeEach(()=>{mockStats.mockReset().mockResolvedValue({totalBytes:2048,metadataCount:1,imageCount:2,overrideCount:1});mockClearExpired.mockReset().mockResolvedValue(0);mockClearAll.mockReset().mockResolvedValue();mockSetDays.mockClear();});

test('统计显示文件数，清理串行且成功后刷新',async()=>{
 let resolve!:(value:number)=>void;mockClearExpired.mockReturnValueOnce(new Promise(done=>{resolve=done;}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbCacheOverlayHost><TmdbCacheSection/></TmdbCacheOverlayHost>);});expect(text(tree)).toContain('2.0 KB · 3 个文件');
 await ReactTestRenderer.act(async()=>{button(tree,'清理过期缓存').props.onPress();button(tree,'清理过期缓存').props.onPress();});expect(mockClearExpired).toHaveBeenCalledTimes(1);expect(mockClearExpired).toHaveBeenCalledWith(30*86400000);expect(tree.root.findAllByProps({accessibilityLabel:'正在管理 TMDB 缓存'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{resolve(1);});expect(tree.root.findAllByProps({accessibilityLabel:'正在管理 TMDB 缓存'})).toHaveLength(0);expect(text(tree)).toContain('过期 TMDB 缓存已清理');expect(mockStats).toHaveBeenCalledTimes(2);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('没有缓存文件时禁止清空，统计失败后可刷新恢复',async()=>{
 mockStats.mockRejectedValueOnce(Error('disk unavailable')).mockResolvedValue({totalBytes:0,metadataCount:0,imageCount:0,overrideCount:1});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbCacheOverlayHost><TmdbCacheSection/></TmdbCacheOverlayHost>);});expect(text(tree)).toContain('无法管理 TMDB 缓存');expect(button(tree,'清空全部').props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>button(tree,'刷新缓存统计').props.onPress());expect(text(tree)).toContain('0 B · 0 个文件');expect(button(tree,'清空全部').props.disabled).toBe(true);expect(mockClearAll).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('保留时间和清空确认在页内浮层显示，关闭不会执行操作',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbCacheOverlayHost><TmdbCacheSection/></TmdbCacheOverlayHost>);});
 await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());expect(text(tree)).toContain('选择缓存保留时间');expect(tree.root.findAllByProps({accessibilityViewIsModal:true}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>button(tree,'关闭保留时间选择').props.onPress());expect(text(tree)).not.toContain('选择缓存保留时间');expect(mockSetDays).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());const option=tree.root.findAllByProps({accessibilityRole:'radio'}).find(node=>node.props.accessibilityLabel==='3 个月')!;
 await ReactTestRenderer.act(async()=>option.props.onPress());expect(mockSetDays).toHaveBeenCalledWith(90);expect(text(tree)).not.toContain('选择缓存保留时间');
 await ReactTestRenderer.act(async()=>button(tree,'清空全部').props.onPress());expect(text(tree)).toContain('清空 TMDB 缓存？');
 await ReactTestRenderer.act(async()=>button(tree,'关闭清空缓存确认').props.onPress());expect(mockClearAll).not.toHaveBeenCalled();expect(text(tree)).not.toContain('清空 TMDB 缓存？');
 await ReactTestRenderer.act(async()=>button(tree,'清空全部').props.onPress());await ReactTestRenderer.act(async()=>button(tree,'确认清空').props.onPress());expect(mockClearAll).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('系统返回键先关闭缓存设置浮层',async()=>{
 let back:Parameters<typeof BackHandler.addEventListener>[1]=()=>false;const remove=jest.fn();const listener=jest.spyOn(BackHandler,'addEventListener').mockImplementation((_,handler)=>{back=handler;return {remove};});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbCacheOverlayHost><TmdbCacheSection/></TmdbCacheOverlayHost>);});await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());
 await ReactTestRenderer.act(async()=>{expect(back({} as never)).toBe(true);});expect(text(tree)).not.toContain('选择缓存保留时间');expect(mockSetDays).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>button(tree,'清空全部').props.onPress());await ReactTestRenderer.act(async()=>{expect(back({} as never)).toBe(true);});expect(text(tree)).not.toContain('清空 TMDB 缓存？');expect(mockClearAll).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());expect(remove).toHaveBeenCalled();listener.mockRestore();
});
test('保留时间面板只在列表顶部响应下拉，短拖回弹，长拖和快速下滑关闭',async()=>{
 let handlers!:Parameters<typeof PanResponder.create>[0];const create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{handlers=config;return create(config);});
 const animation={start:(callback?:(result:{finished:boolean})=>void)=>callback?.({finished:true}),stop:jest.fn(),reset:jest.fn()};const timing=jest.spyOn(Animated,'timing').mockReturnValue(animation),spring=jest.spyOn(Animated,'spring').mockReturnValue(animation);
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbCacheOverlayHost><TmdbCacheSection/></TmdbCacheOverlayHost>);});await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());
 const gesture=(dx:number,dy:number,vy=0)=>({dx,dy,vy} as never),event={} as never;
 tree.root.findAllByProps({testID:'tmdb-retention-sheet'})[0].props.onLayout({nativeEvent:{layout:{height:300}}});
 tree.root.findAllByProps({testID:'tmdb-retention-scroll'})[0].props.onScroll({nativeEvent:{contentOffset:{y:50}}});expect(handlers.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);
 tree.root.findAllByProps({testID:'tmdb-retention-scroll'})[0].props.onScroll({nativeEvent:{contentOffset:{y:0}}});expect(handlers.onMoveShouldSetPanResponderCapture!(event,gesture(40,20))).toBe(false);expect(handlers.onMoveShouldSetPanResponderCapture!(event,gesture(2,30))).toBe(true);
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderMove!(event,gesture(0,30));handlers.onPanResponderRelease!(event,gesture(0,30));});expect(text(tree)).toContain('选择缓存保留时间');expect(spring).toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderRelease!(event,gesture(0,160));});expect(text(tree)).not.toContain('选择缓存保留时间');expect(mockSetDays).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());await ReactTestRenderer.act(async()=>{handlers.onPanResponderRelease!(event,gesture(0,20,0.8));});expect(text(tree)).not.toContain('选择缓存保留时间');expect(mockSetDays).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();spring.mockRestore();
});
test('旧的关闭动画回调不会关闭重新打开的面板',async()=>{
 let handlers!:Parameters<typeof PanResponder.create>[0],finish:((result:{finished:boolean})=>void)|undefined;const create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{handlers=config;return create(config);});
 const timing=jest.spyOn(Animated,'timing').mockReturnValue({start:callback=>{finish=callback;},stop:jest.fn(),reset:jest.fn()});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbCacheOverlayHost><TmdbCacheSection/></TmdbCacheOverlayHost>);});await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());
 await ReactTestRenderer.act(async()=>{handlers.onPanResponderRelease!({} as never,{dy:160,vy:0} as never);});expect(finish).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree,'关闭保留时间选择').props.onPress());await ReactTestRenderer.act(async()=>button(tree,'1 个月').props.onPress());
 await ReactTestRenderer.act(async()=>finish!({finished:true}));expect(text(tree)).toContain('选择缓存保留时间');expect(mockSetDays).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();
});
