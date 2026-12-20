import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Circle} from 'react-native-svg';
import {CircularLoadingIndicator} from '../src/ui/CircularLoadingIndicator';
import {DetailsEpisodesLoading} from '../src/ui/DetailsEpisodes';

test('剧集加载标题和骨架使用原页各自的圆环尺寸及颜色',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsEpisodesLoading/>);});
 const indicators=tree.root.findAllByType(CircularLoadingIndicator);
 expect(indicators).toHaveLength(4);
 expect(indicators[0].props).toMatchObject({size:18,strokeWidth:2});
 for(const indicator of indicators.slice(1)){
  expect(indicator.props.strokeWidth).toBe(2);
  const circle=indicator.findByType(Circle);expect(circle.props.r).toBe(18);expect(circle.props.stroke).toBe('#FFA13A');
 }
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('默认加载圆环使用 36 点尺寸和 4 点线宽',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CircularLoadingIndicator/>);});
 const circle=tree.root.findByType(Circle);expect(circle.props.r).toBe(18);expect(circle.props.strokeWidth).toBe(4);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('圆环独立旋转使用原生驱动，弧长动画和旋转均在卸载时停止',async()=>{
 const {Animated}=require('react-native'),configs:Record<string,unknown>[]=[],values:{setValue:(value:number)=>void}[]=[],animations:{start:jest.Mock;stop:jest.Mock;reset:jest.Mock}[]=[];
 const timing=jest.spyOn(Animated,'timing').mockImplementation((...args:unknown[])=>{values.push(args[0] as {setValue:(value:number)=>void});configs.push(args[1] as Record<string,unknown>);const animation={start:jest.fn(),stop:jest.fn(),reset:jest.fn()};animations.push(animation);return animation;});
 const loop=jest.spyOn(Animated,'loop').mockImplementation((animation:unknown)=>animation);
 let tree!:ReactTestRenderer.ReactTestRenderer;
 try{
  await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CircularLoadingIndicator testID="loading"/>);});
  expect(configs).toHaveLength(2);expect(configs[0]).toMatchObject({duration:1333,useNativeDriver:false});expect(configs[1]).toMatchObject({duration:2222,useNativeDriver:true});
  expect(animations.every(animation=>animation.start.mock.calls.length===1)).toBe(true);
  await ReactTestRenderer.act(async()=>{values[0].setValue(.5);values[1].setValue(.25);});
  const views=tree.root.findAllByType(Animated.View),outer=views[0].props.style,inner=views[1].props.style;
  expect(outer[outer.length-1].transform[0].rotate.__getValue()).toBe('90deg');expect(inner.transform[0].rotate.__getValue()).toBe('45deg');
  await ReactTestRenderer.act(async()=>{values[0].setValue(.75);values[1].setValue(.9);});
  const {Easing}=require('react-native'),phaseDegrees=parseFloat(inner.transform[0].rotate.__getValue()),rotationDegrees=parseFloat(outer[outer.length-1].transform[0].rotate.__getValue());
  expect(phaseDegrees+rotationDegrees).toBeCloseTo(.75*90+Easing.bezier(.4,0,.2,1)(.5)*270+.9*360,4);
  await ReactTestRenderer.act(async()=>tree.unmount());expect(animations.every(animation=>animation.stop.mock.calls.length===1)).toBe(true);
 }finally{timing.mockRestore();loop.mockRestore();}
});
