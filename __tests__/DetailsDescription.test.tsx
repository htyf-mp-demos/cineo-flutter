import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Image,Text} from 'react-native';
import {CastSection,DescriptionSection} from '../src/ui/DetailsDescription';
import {MediaImage} from '../src/ui/MediaImage';

const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label);
const texts=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
const actions={onMatch:jest.fn(),onDownload:jest.fn(),onFavorite:jest.fn()};
const description=(value:string,canDownload=false,matching=false)=> <DescriptionSection description={value} favorite={false} canDownload={canDownload} matching={matching} {...actions}/>;

test('简介安全格式化，超长或五个换行可展开并收起',async()=>{
 let tree:ReactTestRenderer.ReactTestRenderer;const long='<p>'+('片'.repeat(201))+'</p><script>hidden()</script>';
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(description(long,true));});
 expect(texts(tree!)).not.toContain('hidden()');expect(button(tree!,'缓存下载')).toBeDefined();
 let content=tree!.root.findAllByType(Text).find(node=>node.props.children==='片'.repeat(201))!;expect(content.props.numberOfLines).toBe(5);
 await ReactTestRenderer.act(async()=>button(tree!,'展开简介')!.props.onPress());
 content=tree!.root.findAllByType(Text).find(node=>node.props.children==='片'.repeat(201))!;expect(content.props.numberOfLines).toBeUndefined();expect(button(tree!,'收起简介')).toBeDefined();
 await ReactTestRenderer.act(async()=>button(tree!,'收起简介')!.props.onPress());expect(button(tree!,'展开简介')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree!.update(description('第一行\n二\n三\n四\n五\n六')));expect(button(tree!,'展开简介')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree!.update(description('   ',false,true)));expect(texts(tree!)).toContain('暂无简介');expect(button(tree!,'展开简介')).toBeUndefined();expect(button(tree!,'缓存下载')).toBeUndefined();expect(button(tree!,'手动匹配')!.props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>tree!.unmount());
});

test('演员显示头像与角色，图片失败后降级，换图后可重新加载',async()=>{
 let tree:ReactTestRenderer.ReactTestRenderer;
 const member={id:1,name:'演员甲',character:'角色甲',profileUrl:'https://example.test/a.jpg'};
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<CastSection cast={[member,{id:2,name:'演员乙',character:'',profileUrl:''}]}/>);});
 expect(texts(tree!)).toContain('演员甲');expect(texts(tree!)).toContain('角色甲');expect(tree!.root.findAllByType(Image)).toHaveLength(1);
 expect(tree!.root.findAllByType(MediaImage)).toHaveLength(2);expect(tree!.root.findAllByType(MediaImage)[0].findAllByProps({testID:'media-image-placeholder'}).length).toBeGreaterThan(0);expect(tree!.root.findAllByType(MediaImage)[0].findAllByProps({testID:'media-image-loading'}).length).toBeGreaterThan(0);expect(tree!.root.findAllByType(MediaImage)[1].findAllByProps({testID:'media-image-placeholder'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree!.root.findByType(Image).props.onError());
 expect(tree!.root.findAllByType(MediaImage)[0].findAllByProps({testID:'media-image-placeholder'}).length).toBeGreaterThan(0);expect(tree!.root.findAllByProps({testID:'media-image-loading'})).toHaveLength(0);expect(tree!.root.findAllByType(Image)).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree!.update(<CastSection cast={[{...member,profileUrl:'https://example.test/b.jpg'}]}/>));
 expect(tree!.root.findByType(Image).props.source.uri).toBe('https://example.test/b.jpg');expect(tree!.root.findAllByProps({testID:'media-image-loading'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree!.root.findByType(Image).props.onLoad());expect(tree!.root.findAllByProps({testID:'media-image-placeholder'})).toHaveLength(0);
 await ReactTestRenderer.act(async()=>tree!.update(<CastSection cast={[]}/>));expect(texts(tree!)).not.toContain('演员甲');
 await ReactTestRenderer.act(async()=>tree!.unmount());
});
