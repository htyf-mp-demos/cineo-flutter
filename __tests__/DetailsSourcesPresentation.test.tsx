import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {StyleSheet,Text} from 'react-native';
import {DetailsSources} from '../src/ui/DetailsSourceInfo';
import {DetailsPlaybackList} from '../src/ui/DetailsEpisodes';
import type {Media} from '../src/core/macCms';

const media={sourceId:'source',sourceName:'站点'} as Media;

test('没有播放线路时展示带背景的空状态卡片',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsSources media={media} lines={[]} onOpen={jest.fn()} onSelect={jest.fn()}/>);});
 const message=tree.root.findAllByType(Text).find(item=>item.props.children==='暂无可用播放来源')!;
 expect(StyleSheet.flatten(message.parent!.props.style)).toMatchObject({backgroundColor:'#1C1C1E',padding:18});
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('播放地址的长标题和来源说明可以换行且仍可打开',async()=>{
 const play=jest.fn(),option={id:'a',sourceId:'source',label:'很长的播放地址标题'.repeat(8),url:'https://example.test/a.m3u8',quality:'很长的来源名称'.repeat(8),isHls:true};let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<DetailsPlaybackList options={[option]} onPlay={play}/>);});
 const title=tree.root.findAllByType(Text).find(item=>item.props.children===option.label)!;
 const subtitle=tree.root.findAllByType(Text).find(item=>item.props.children===`HLS · ${option.quality}`)!;
 expect(title.props.numberOfLines).toBeUndefined();expect(subtitle.props.numberOfLines).toBeUndefined();expect(StyleSheet.flatten(subtitle.props.style).color).toBe('#ACA9A4');
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'button',accessibilityLabel:option.label}).props.onPress());expect(play).toHaveBeenCalledWith(option);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
