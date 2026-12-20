import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Animated,StyleSheet} from 'react-native';
import {IndeterminateLine} from '../src/ui/IndeterminateLine';

test('线形加载动画依次伸缩两段色带，尺寸变化后重新布局并在卸载时停止',async()=>{
 const stop=jest.fn(),loop=jest.spyOn(Animated,'loop').mockReturnValue({start:jest.fn(),stop,reset:jest.fn()});
 const timing=jest.spyOn(Animated,'timing');let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<IndeterminateLine label="正在加载"/>);});
 const track=tree.root.findByProps({accessibilityLabel:'正在加载'});
 expect(timing).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>track.props.onLayout({nativeEvent:{layout:{width:200}}}));
 const phase=timing.mock.calls[0][0] as Animated.Value;
 expect(timing.mock.calls[0][1]).toMatchObject({duration:1800,useNativeDriver:true});
 const bar=(id:string)=>StyleSheet.flatten(tree.root.findAllByProps({testID:id}).at(-1)!.props.style);
 const first='indeterminate-line-first',second='indeterminate-line-second';
 expect(bar(first).width).toBe(200);expect(bar(first).transform[1].scaleX).toBe(0);expect(bar(second).transform[1].scaleX).toBe(0);
 await ReactTestRenderer.act(async()=>phase.setValue(.25));expect(bar(first).transform[1].scaleX).toBeGreaterThan(.2);expect(bar(second).transform[1].scaleX).toBe(0);
 await ReactTestRenderer.act(async()=>phase.setValue(.75));expect(bar(first).transform[1].scaleX).toBe(0);expect(bar(second).transform[1].scaleX).toBeGreaterThan(.2);
 await ReactTestRenderer.act(async()=>track.props.onLayout({nativeEvent:{layout:{width:320}}}));expect(bar(second).width).toBe(320);
 expect(loop).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>track.props.onLayout({nativeEvent:{layout:{width:0}}}));
 expect(stop).toHaveBeenCalledTimes(1);
 expect(tree.root.findAllByProps({testID:first})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>track.props.onLayout({nativeEvent:{layout:{width:100}}}));
 expect(loop).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>tree.unmount());expect(stop).toHaveBeenCalledTimes(2);timing.mockRestore();loop.mockRestore();
});
