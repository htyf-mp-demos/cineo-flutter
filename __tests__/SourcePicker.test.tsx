import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,FlatList,Image,PanResponder,Text} from 'react-native';
import {SourcePicker} from '../src/ui/SourcePicker';
import {MediaImage} from '../src/ui/MediaImage';
import type {Media} from '../src/core/macCms';
import * as sourceSearch from '../src/core/sourceSearch';

const mockSources=jest.fn(()=>[{id:'other',name:'备用',type:'macCmsApi',enabled:true,baseUrl:'https://example.test'}]),mockPage=jest.fn(async()=>({items:[{id:'other:7',sourceId:'other',sourceName:'备用',title:'同名影片',posterUrl:''}]}));
jest.mock('../src/core/storage',()=>({sourceStore:{list:()=>mockSources()}}));
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({listPage:(...args:unknown[])=>mockPage(...args as [])}))}));
const current={id:'current:1',sourceId:'current',sourceName:'当前',title:'同名影片',posterUrl:''} as Media;
const text=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
beforeEach(()=>{mockSources.mockReset().mockReturnValue([{id:'other',name:'备用',type:'macCmsApi',enabled:true,baseUrl:'https://example.test'}]);mockPage.mockReset().mockResolvedValue({items:[{id:'other:7',sourceId:'other',sourceName:'备用',title:'同名影片',posterUrl:''}]});});

test('逐步显示来源并允许选择结果',async()=>{
 const selected=jest.fn(),close=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={current} onClose={close} onSelect={selected}/>);});
 expect(text(tree)).toContain('切换后会记住此剧集的最近选择');expect(text(tree)).toContain('查询完成');
 const currentButton=tree.root.findByProps({accessibilityLabel:'选择来源 当前 同名影片'}),button=tree.root.findByProps({accessibilityLabel:'选择来源 备用 同名影片'});expect(currentButton.props.accessibilityState.selected).toBe(true);
 await ReactTestRenderer.act(async()=>button.props.onPress());expect(selected).toHaveBeenCalledWith(expect.objectContaining({sourceId:'other'}));await ReactTestRenderer.act(async()=>tree.unmount());
});
test('播放器展示同集切换说明并优先使用当前影片海报',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;const media={...current,posterUrl:'https://example.test/current.jpg'};
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker variant="player" media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(text(tree)).toContain('切换后会自动定位到相同集数');expect(tree.root.findAllByType(Image).length).toBe(2);expect(tree.root.findAllByType(Image).every(image=>image.props.source.uri===media.posterUrl)).toBe(true);const posters=tree.root.findAllByType(MediaImage);expect(posters.map(item=>item.props.placeholder)).toEqual(['check','library']);expect(posters.every(item=>item.findAllByProps({testID:'media-image-loading'}).length>0)).toBe(true);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('来源名称缺失时详情使用来源 ID，播放器使用默认名称',async()=>{
 mockSources.mockReturnValue([]);const media={...current,sourceName:''};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'选择来源 current 同名影片'})).toBeDefined();await ReactTestRenderer.act(async()=>tree.unmount());
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker variant="player" media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(tree.root.findByProps({accessibilityLabel:'选择来源 资源站 同名影片'})).toBeDefined();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('当前影片没有来源 ID 且没有其他结果时不显示单来源提示',async()=>{
 mockSources.mockReturnValue([]);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={{...current,sourceId:''}} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(text(tree)).toContain('查询完成');expect(tree.root.findByType(FlatList).props.data).toHaveLength(0);expect(text(tree)).not.toContain('暂未找到其他匹配内容');await ReactTestRenderer.act(async()=>tree.unmount());
});
test('海报加载失败时保留来源卡片并显示占位图',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;const media={...current,posterUrl:'https://example.test/missing.jpg'};
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker variant="player" media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findAllByType(Image)[0].props.onError());expect(tree.root.findAllByType(Image)).toHaveLength(1);const card=tree.root.findByProps({accessibilityLabel:'选择来源 当前 同名影片'});expect(card.findAllByProps({testID:'media-image-placeholder'}).length).toBeGreaterThan(0);expect(card.findAllByProps({testID:'media-image-loading'})).toHaveLength(0);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('来源仓库不可读时结束搜索并给出可见错误',async()=>{
 mockSources.mockImplementationOnce(()=>{throw Error('损坏');});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={current} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(text(tree)).toContain('查询完成');expect(text(tree)).toContain('部分视频源查询失败');expect(text(tree)).not.toContain('正在查询普通源');expect(mockPage).not.toHaveBeenCalled();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('没有其他可搜索来源时显示完成和空结果',async()=>{
 mockSources.mockReturnValueOnce([]);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={current} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(text(tree)).toContain('查询完成');expect(text(tree)).toContain('暂未找到其他匹配内容');expect(tree.root.findByProps({accessibilityRole:'progressbar'}).props.accessibilityValue.now).toBe(100);await ReactTestRenderer.act(async()=>tree.unmount());
});

test('弹层打开后后台影片更新不重启搜索或混合不同影片的来源',async()=>{
 let finish!:(value:{items:Media[]})=>void;const pending=new Promise<{items:Media[]}>(resolve=>{finish=resolve;});mockPage.mockReturnValueOnce(pending as never);let tree!:ReactTestRenderer.ReactTestRenderer;
 const changed={...current,id:'changed:1',sourceId:'changed',sourceName:'新来源',title:'另一影片',posterUrl:'https://example.test/new.jpg'};
 const render=(media:Media)=><SourcePicker media={media} onClose={()=>{}} onSelect={()=>{}}/>;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(render(current));});expect(mockPage).toHaveBeenCalledTimes(1);expect(mockPage).toHaveBeenCalledWith(expect.objectContaining({id:'other'}),{query:'同名影片'});
 await ReactTestRenderer.act(async()=>tree.update(render(changed)));expect(mockPage).toHaveBeenCalledTimes(1);expect(tree.root.findByProps({accessibilityLabel:'选择来源 当前 同名影片'}).props.accessibilityState.selected).toBe(true);expect(tree.root.findAllByProps({accessibilityLabel:'选择来源 新来源 另一影片'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>{finish({items:[{...current,id:'other:7',sourceId:'other',sourceName:'备用'}]});await pending;});expect(tree.root.findByProps({accessibilityLabel:'选择来源 备用 同名影片'})).toBeDefined();expect(text(tree)).toContain('查询完成');
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('来源列表滚动时保留滚动，顶部及标题栏支持下拉关闭',async()=>{
 const configs:Array<Parameters<typeof PanResponder.create>[0]>=[],create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{configs.push(config);return create(config);});
 const animation={start:(callback?:(result:{finished:boolean})=>void)=>callback?.({finished:true}),stop:jest.fn(),reset:jest.fn()};const loop=jest.spyOn(Animated,'loop').mockReturnValue({start:jest.fn(),stop:jest.fn(),reset:jest.fn()}),timing=jest.spyOn(Animated,'timing').mockReturnValue(animation),spring=jest.spyOn(Animated,'spring').mockReturnValue(animation);
 const close=jest.fn(),select=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={current} onClose={close} onSelect={select}/>);});
 const [sheet,header]=configs,event={} as never,gesture=(dx:number,dy:number,vy=0)=>({dx,dy,vy} as never);tree.root.findAllByProps({testID:'source-picker-sheet'})[0].props.onLayout({nativeEvent:{layout:{height:300}}});
 tree.root.findByType(FlatList).props.onScroll({nativeEvent:{contentOffset:{y:60}}});expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);expect(header.onMoveShouldSetPanResponder!(event,gesture(0,30))).toBe(true);
 tree.root.findByType(FlatList).props.onScroll({nativeEvent:{contentOffset:{y:0}}});expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(true);expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(40,20))).toBe(false);
 await ReactTestRenderer.act(async()=>{sheet.onPanResponderRelease!(event,gesture(0,30));});expect(spring).toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{header.onPanResponderRelease!(event,gesture(0,160));});expect(close).toHaveBeenCalledTimes(1);expect(select).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();spring.mockRestore();loop.mockRestore();
});

test('弹层卸载后旧关闭动画不能再次调用关闭',async()=>{
 const configs:Array<Parameters<typeof PanResponder.create>[0]>=[],create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{configs.push(config);return create(config);});let finish:((result:{finished:boolean})=>void)|undefined;
 const loop=jest.spyOn(Animated,'loop').mockReturnValue({start:jest.fn(),stop:jest.fn(),reset:jest.fn()}),timing=jest.spyOn(Animated,'timing').mockReturnValue({start:callback=>{finish=callback;},stop:jest.fn(),reset:jest.fn()}),close=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={current} onClose={close} onSelect={()=>{}}/>);});
 await ReactTestRenderer.act(async()=>{configs[1].onPanResponderRelease!({} as never,{dy:160,vy:0} as never);});expect(finish).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());await ReactTestRenderer.act(async()=>{finish!({finished:true});});expect(close).not.toHaveBeenCalled();pan.mockRestore();timing.mockRestore();loop.mockRestore();
});

test('播放器来源名称允许换行，副标题和图标按原卡片顶部对齐',async()=>{
 const media={...current,sourceName:'很长的资源站名称'.repeat(5)};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker variant="player" media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 const title=tree.root.findAllByType(Text).find(node=>node.props.children===media.sourceName)!;
 const subtitle=tree.root.findAllByType(Text).find(node=>node.props.children===media.title)!;
 expect(title.props.numberOfLines).toBeUndefined();expect(subtitle.props.numberOfLines).toBe(1);
 expect(subtitle.props.style.fontSize).toBe(13);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('来源总数尚未确定时显示动态进度，完成后切换为确定进度',async()=>{
 const search=jest.spyOn(sourceSearch,'searchOtherSources');
 let finish!:(value:void)=>void,report!:(progress:{searched:number;total:number;matches:Media[];isComplete:boolean})=>void;
 search.mockImplementation((_media,_sources,_load,onProgress)=>{report=onProgress;return new Promise<void>(resolve=>{finish=resolve;});});
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourcePicker media={current} onClose={()=>{}} onSelect={()=>{}}/>);});
 expect(tree.root.findAllByProps({accessibilityLabel:'正在查询视频源'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{report({searched:0,total:0,matches:[],isComplete:true});finish();});
 expect(tree.root.findAllByProps({accessibilityLabel:'正在查询视频源'})).toHaveLength(0);
 expect(tree.root.findByProps({accessibilityRole:'progressbar'}).props.accessibilityValue.now).toBe(100);
 await ReactTestRenderer.act(async()=>tree.unmount());search.mockRestore();
});
