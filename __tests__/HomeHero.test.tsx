import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';
import {HomeHero} from '../src/ui/HomeHero';
import {MediaImage} from '../src/ui/MediaImage';
import {demoMedia} from '../src/core/demo';

test('精选区回退到背景图并以独立项目展示时长与评分',async()=>{
 const media={...demoMedia[0],posterUrl:'   ',backdropUrl:'https://example.test/backdrop.jpg',durationMs:7260000,rating:8.5};
 const open=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<HomeHero media={media} resumeAvailable busy={false} onPress={open}/>);});
 expect(tree.root.findByType(MediaImage).props.uri).toBe(media.backdropUrl);
 const entries=tree.root.findByProps({testID:'home-hero-meta'}).findAllByType(Text).map(node=>node.props.children);
 expect(entries).toEqual([String(media.year),'·',media.kind==='series'?'剧集':'电影','·','2小时1分钟','·','评分 8.5']);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({testID:'home-hero-action'}).props.onPress());expect(open).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
