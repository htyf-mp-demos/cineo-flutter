import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,FlatList,PanResponder} from 'react-native';
import {EpisodePicker} from '../src/ui/EpisodePicker';

test('当前选项不在列表时展示第一集标题，但不误标记为播放中',async()=>{
 const options=[{id:'one',sourceId:'s',label:'第1集',url:'https://example.test/1.m3u8',quality:'线路',isHls:true},{id:'two',sourceId:'s',label:'第2集',url:'https://example.test/2.m3u8',quality:'线路',isHls:true}];
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodePicker options={options} activeId="missing" onClose={()=>{}} onSelect={()=>{}}/>);});
 const text=tree.root.findAllByType(require('react-native').Text).map(node=>node.props.children).flat(Infinity).join('');
 expect(text).toContain('2 集 · 正在播放 第1集');
 expect(tree.root.findAllByProps({accessibilityRole:'button',accessibilityState:{selected:true}})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('长剧集列表按需渲染、定位当前集并支持选择末集',async()=>{
 jest.useFakeTimers();
 const options=Array.from({length:500},(_,i)=>({id:String(i),sourceId:'s',label:`线路 · 第${i+1}集`,url:'https://example.test/video.m3u8',quality:'线路',isHls:true}));
 const select=jest.fn();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodePicker options={options} activeId="249" onClose={()=>{}} onSelect={select}/>);});
 const list=tree!.root.findByType(FlatList);
 expect(list.props.data).toHaveLength(500);expect(list.props.initialScrollIndex).toBe(248);expect(list.props.initialNumToRender).toBeLessThan(500);
 expect(list.props.getItemLayout(null,499).offset).toBe(12+499*62);
 const lastElement=list.props.renderItem({item:options[499],index:499});let lastTree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{lastTree=ReactTestRenderer.create(lastElement);});
 await ReactTestRenderer.act(async()=>{lastTree!.root.findAllByProps({accessibilityLabel:'第500集'})[0].props.onPress();});expect(select).toHaveBeenCalledWith(options[499]);
 await ReactTestRenderer.act(async()=>{list.props.onScroll({nativeEvent:{contentOffset:{y:0}}});});
 expect(tree!.root.findAllByProps({accessibilityLabel:'定位当前集'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>{lastTree!.unmount();jest.runOnlyPendingTimers();tree!.unmount();});jest.useRealTimers();
});

test('选集面板只在列表顶部接管下拉，标题栏始终可拖动关闭',async()=>{
 const options=[{id:'one',sourceId:'s',label:'第1集',url:'https://example.test/1.m3u8',quality:'线路',isHls:true}];
 const configs:Array<Parameters<typeof PanResponder.create>[0]>=[],create=PanResponder.create.bind(PanResponder),pan=jest.spyOn(PanResponder,'create').mockImplementation(config=>{configs.push(config);return create(config);});
 const animation={start:(callback?:(result:{finished:boolean})=>void)=>callback?.({finished:true}),stop:jest.fn(),reset:jest.fn()};const timing=jest.spyOn(Animated,'timing').mockReturnValue(animation),spring=jest.spyOn(Animated,'spring').mockReturnValue(animation);
 const close=jest.fn(),select=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodePicker options={options} activeId="one" onClose={close} onSelect={select}/>);});
 const [sheet,header]=configs,gesture=(dx:number,dy:number,vy=0)=>({dx,dy,vy} as never),event={} as never;
 tree.root.findAllByProps({testID:'episode-picker-sheet'})[0].props.onLayout({nativeEvent:{layout:{height:300}}});
 tree.root.findByType(FlatList).props.onScroll({nativeEvent:{contentOffset:{y:60}}});
 expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(false);expect(header.onMoveShouldSetPanResponder!(event,gesture(0,30))).toBe(true);
 tree.root.findByType(FlatList).props.onScroll({nativeEvent:{contentOffset:{y:0}}});expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(0,30))).toBe(true);expect(sheet.onMoveShouldSetPanResponderCapture!(event,gesture(40,20))).toBe(false);
 await ReactTestRenderer.act(async()=>{sheet.onPanResponderRelease!(event,gesture(0,30));});expect(spring).toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{header.onPanResponderRelease!(event,gesture(0,160));});expect(close).toHaveBeenCalledTimes(1);expect(select).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.unmount());pan.mockRestore();timing.mockRestore();spring.mockRestore();
});

test('超长当前剧集标题限制为一行',async()=>{
 const options=[{id:'one',sourceId:'s',label:'特别篇'.repeat(30),url:'https://example.test/1.m3u8',quality:'线路',isHls:true}];let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<EpisodePicker options={options} activeId="one" onClose={()=>{}} onSelect={()=>{}}/>);});
 const subtitle=tree.root.findAllByType(require('react-native').Text).find(node=>Array.isArray(node.props.children)&&node.props.children.flat(Infinity).join('').includes('正在播放'))!;
 expect(subtitle.props.numberOfLines).toBe(1);await ReactTestRenderer.act(async()=>tree.unmount());
});
