import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {SearchResultCard} from '../src/ui/SearchResultCard';
import {demoMedia} from '../src/core/demo';

test('搜索结果封面失败后展示占位，更换图片时重新请求',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 const media={...demoMedia[0],posterUrl:'https://example.test/a.jpg'};
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SearchResultCard media={media} opening={false} onPress={()=>{}}/>);});
 expect(tree.root.findAllByProps({testID:'search-poster-error'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.root.findByProps({testID:'search-poster'}).props.onError());
 expect(tree.root.findByProps({testID:'search-poster-error'})).toBeTruthy();
 await ReactTestRenderer.act(async()=>tree.update(<SearchResultCard media={{...media,posterUrl:'https://example.test/b.jpg'}} opening={false} onPress={()=>{}}/>));
 expect(tree.root.findByProps({testID:'search-poster'}).props.source.uri).toBe('https://example.test/b.jpg');
 expect(tree.root.findAllByProps({testID:'search-poster-error'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree.unmount());
});
