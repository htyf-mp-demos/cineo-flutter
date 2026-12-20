import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Image} from 'react-native';
import {Circle} from 'react-native-svg';
import {MediaImage} from '../src/ui/MediaImage';

test('空地址、加载中和失败显示占位；换地址后可重新加载',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<MediaImage uri=""/>);});
 expect(tree.root.findAllByProps({testID:'media-image-placeholder'})).not.toHaveLength(0);
 expect(tree.root.findAllByProps({testID:'media-image-loading'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.update(<MediaImage uri="https://example.test/a.jpg"/>));
 expect(tree.root.findAllByProps({testID:'media-image-loading'})).not.toHaveLength(0);
 const old=tree.root.findByType(Image);await ReactTestRenderer.act(async()=>old.props.onError());
 expect(tree.root.findAllByType(Image)).toHaveLength(0);expect(tree.root.findAllByProps({testID:'media-image-placeholder'})).not.toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.update(<MediaImage uri="https://example.test/b.jpg"/>));
 const next=tree.root.findByType(Image);expect(next.props.source.uri).toBe('https://example.test/b.jpg');
 await ReactTestRenderer.act(async()=>next.props.onLoad());expect(tree.root.findAllByProps({testID:'media-image-placeholder'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.update(<MediaImage uri="file:///cache/poster.jpg"/>));
 expect(tree.root.findAllByProps({testID:'media-image-loading'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.root.findByType(Image).props.onError());expect(tree.root.findAllByProps({testID:'media-image-placeholder'})).not.toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});


test('网络图片有总大小时显示确定进度，完成或地址改变后清除',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<MediaImage uri="https://example.test/a.jpg"/>);});
 expect(tree.root.findAllByProps({testID:'media-image-loading'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.root.findByType(Image).props.onProgress({nativeEvent:{loaded:25,total:100}}));
 const indicator=tree.root.findByProps({testID:'media-image-progress'});expect(indicator).toBeDefined();const dash=indicator.findByType(Circle).props.strokeDasharray.split(' ').map(Number);expect(dash[0]/dash[1]).toBeCloseTo(.25);expect(tree.root.findAllByProps({testID:'media-image-loading'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.root.findByType(Image).props.onProgress({nativeEvent:{loaded:25,total:0}}));expect(tree.root.findAllByProps({testID:'media-image-loading'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.root.findByType(Image).props.onProgress({nativeEvent:{loaded:70,total:100}}));await ReactTestRenderer.act(async()=>tree.root.findByType(Image).props.onLoad());expect(tree.root.findAllByProps({testID:'media-image-progress'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.update(<MediaImage uri="https://example.test/b.jpg"/>));expect(tree.root.findAllByProps({testID:'media-image-progress'})).toHaveLength(0);expect(tree.root.findAllByProps({testID:'media-image-loading'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('加载中的占位使用 20 点圆弧，卸载后结束动画',async()=>{
 const {Animated}=require('react-native');const stop=jest.fn(),loop=jest.spyOn(Animated,'loop').mockReturnValue({start:jest.fn(),stop,reset:jest.fn()});let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<MediaImage uri="https://example.test/pending.jpg"/>);});
 const loading=tree.root.findAllByProps({testID:'media-image-loading'})[0],arc=loading.findByType(Circle);
 expect(arc.props.r).toBe(10);expect(arc.props.strokeWidth).toBe(2);expect(arc.props.strokeLinecap).toBe('square');expect(arc.props.stroke).toBe('#FFA13A');
 await ReactTestRenderer.act(async()=>tree.root.findByType(Image).props.onLoad());expect(stop).toHaveBeenCalledTimes(2);
 await ReactTestRenderer.act(async()=>tree.unmount());loop.mockRestore();
});

test('加载圆弧的长度随时间伸缩',async()=>{
 jest.useFakeTimers();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<MediaImage uri="https://example.test/pending.jpg"/>);});
 const arc=tree.root.findAllByProps({testID:'media-image-loading'})[0].findByType(Circle);
 const value=()=>arc.props.strokeDashoffset;
 const first=value();await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(400);});const middle=value();expect(middle).toBeLessThan(first);
 await ReactTestRenderer.act(async()=>{jest.advanceTimersByTime(600);});expect(value()).toBeGreaterThan(middle);
 await ReactTestRenderer.act(async()=>tree.unmount());jest.useRealTimers();
});
