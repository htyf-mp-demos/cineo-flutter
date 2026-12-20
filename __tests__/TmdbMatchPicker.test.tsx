import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text} from 'react-native';
import {TmdbMatchPicker} from '../src/ui/TmdbMatchPicker';
import type {Media} from '../src/core/macCms';
import type {TmdbDetails,TmdbMatch} from '../src/core/tmdb';

const mockMatch:TmdbMatch={id:3,mediaType:'tv',title:'匹配剧集',originalTitle:'',overview:'',posterUrl:'',backdropUrl:'',rating:8};
const mockDetail=(match:TmdbMatch):TmdbDetails=>({...match,seasons:[{id:1,seasonNumber:1,name:'第一季',overview:'',posterUrl:'',episodes:[]}],cast:[],genres:[],releaseDate:'',level:'base'});
const mockSearch=jest.fn(async():Promise<TmdbMatch[]>=>[mockMatch]),mockLoad=jest.fn(async(match:TmdbMatch):Promise<TmdbDetails|undefined>=>mockDetail(match));
jest.mock('../src/platform/tmdb',()=>({tmdbConfigured:async()=>true,tmdbMetadata:{search:(...args:unknown[])=>mockSearch(...args as []),loadMatchDetails:(match:TmdbMatch)=>mockLoad(match)}}));
const media={id:'a',title:'源站剧',kind:'series',year:2024} as Media;
const button=(tree:ReactTestRenderer.ReactTestRenderer,title:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===title||node.findAllByType(Text).some(text=>text.props.children===title))!;
const press=async(tree:ReactTestRenderer.ReactTestRenderer,title:string)=>{const target=button(tree,title);expect(target).toBeDefined();await ReactTestRenderer.act(async()=>target.props.onPress());};
const values=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
beforeEach(()=>{mockSearch.mockReset().mockResolvedValue([mockMatch]);mockLoad.mockReset().mockImplementation(async match=>mockDetail(match));});

test('搜索后选择剧集季并确认匹配',async()=>{
 const selected=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} onClose={()=>{}} onSelect={selected}/>);});
 expect(button(tree,'确认匹配').props.disabled).toBe(true);await press(tree,'搜索匹配项');await press(tree,'选择匹配 匹配剧集');await press(tree,'选择 TMDB 季数');
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityRole:'radio',accessibilityLabel:'第1季 · 第一季'}).props.onPress());await press(tree,'确认匹配');expect(selected).toHaveBeenCalledWith(expect.objectContaining({id:3,matchedSeason:1}));
 await ReactTestRenderer.act(async()=>tree.unmount());
});
test('季数排除第零季、按季号排序并可选择不指定',async()=>{
 const details=mockDetail(mockMatch);details.seasons=[{...details.seasons[0],seasonNumber:2,name:'第二季'},{...details.seasons[0],seasonNumber:0,name:'特别篇'},details.seasons[0]];mockLoad.mockResolvedValueOnce(details);
 const selected=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} initial={{...details,matchedSeason:0}} onClose={()=>{}} onSelect={selected}/>);});
 await press(tree,'搜索匹配项');await press(tree,'选择匹配 匹配剧集');await press(tree,'选择 TMDB 季数');const choices=tree.root.findAllByProps({accessibilityRole:'radio'});expect([...new Set(choices.map(item=>item.props.accessibilityLabel))]).toEqual(['不指定季数','第1季 · 第一季','第2季 · 第二季']);
 await ReactTestRenderer.act(async()=>choices[0].props.onPress());await press(tree,'确认匹配');expect(selected.mock.calls[0][0].matchedSeason).toBeUndefined();await ReactTestRenderer.act(async()=>tree.unmount());
});
test('连续选择剧集时，先前请求迟到不能覆盖当前选择',async()=>{
 const second={...mockMatch,id:4,title:'第二个剧集'},pending=new Map<number,(value:TmdbDetails)=>void>();mockSearch.mockResolvedValueOnce([mockMatch,second]);mockLoad.mockImplementation(match=>new Promise(resolve=>pending.set(match.id,resolve)));
 const selected=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} onClose={()=>{}} onSelect={selected}/>);});
 await press(tree,'搜索匹配项');await press(tree,'选择匹配 匹配剧集');await press(tree,'选择匹配 第二个剧集');
 await ReactTestRenderer.act(async()=>pending.get(4)!(mockDetail(second)));await ReactTestRenderer.act(async()=>pending.get(3)!(mockDetail(mockMatch)));
 await press(tree,'确认匹配');expect(selected).toHaveBeenCalledWith(expect.objectContaining({id:4}));await ReactTestRenderer.act(async()=>tree.unmount());
});
test('搜索过程中重复提交不会重复请求，季数加载失败时不可确认',async()=>{
 let resolve!:(value:TmdbMatch[])=>void;mockSearch.mockReturnValueOnce(new Promise(done=>{resolve=done;}));mockLoad.mockRejectedValueOnce(Error('offline'));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 await ReactTestRenderer.act(async()=>{const input=tree.root.findByProps({accessibilityLabel:'影片或剧集名称'});input.props.onSubmitEditing();input.props.onSubmitEditing();});expect(mockSearch).toHaveBeenCalledTimes(1);expect(button(tree,'选择匹配类型').props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>resolve([mockMatch]));await press(tree,'选择匹配 匹配剧集');expect(values(tree)).toContain('无法加载该剧集的季数，请重试');expect(button(tree,'确认匹配').props.disabled).toBe(true);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('输入校验和无有效季数时保持可用的不指定季数匹配',async()=>{
 const details=mockDetail(mockMatch);details.seasons=[{...details.seasons[0],seasonNumber:0,name:'特别篇'}];mockLoad.mockResolvedValueOnce(details);mockSearch.mockResolvedValueOnce([{...mockMatch,matchedSeason:2}]);const selected=jest.fn();let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} onClose={()=>{}} onSelect={selected}/>);});
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'影片或剧集名称'}).props.onChangeText(' '));await press(tree,'搜索匹配项');expect(values(tree)).toContain('请输入影片或剧集名称');expect(mockSearch).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree.root.findByProps({accessibilityLabel:'影片或剧集名称'}).props.onChangeText('源站剧');tree.root.findByProps({accessibilityLabel:'年份（可选）'}).props.onChangeText('1700');});await press(tree,'搜索匹配项');expect(values(tree)).toContain('请输入有效的年份');expect(mockSearch).not.toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>tree.root.findByProps({accessibilityLabel:'年份（可选）'}).props.onChangeText('2024'));await press(tree,'搜索匹配项');await press(tree,'选择匹配 匹配剧集');expect(values(tree)).toContain('TMDB 暂无季数信息');await press(tree,'确认匹配');expect(selected.mock.calls[0][0].matchedSeason).toBeUndefined();await ReactTestRenderer.act(async()=>tree.unmount());
});

test('搜索和读取季数时分别显示进度，结果海报加载失败后保留占位',async()=>{
 const match={...mockMatch,posterUrl:'https://example.test/poster.jpg'};let finishSearch!:(value:TmdbMatch[])=>void,finishDetails!:(value:TmdbDetails)=>void;
 mockSearch.mockReturnValueOnce(new Promise(resolve=>{finishSearch=resolve;}));mockLoad.mockReturnValueOnce(new Promise(resolve=>{finishDetails=resolve;}));let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 await press(tree,'搜索匹配项');expect(button(tree,'搜索中...').props.disabled).toBe(true);expect(tree.root.findAllByProps({accessibilityLabel:'正在搜索匹配项'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>finishSearch([match]));expect(tree.root.findAllByProps({accessibilityLabel:'正在搜索匹配项'})).toHaveLength(0);expect(tree.root.findAllByProps({testID:'media-image-loading'}).length).toBeGreaterThan(0);
 await ReactTestRenderer.act(async()=>tree.root.findByType(require('react-native').Image).props.onError());expect(tree.root.findAllByProps({testID:'media-image-loading'})).toHaveLength(0);expect(tree.root.findAllByProps({testID:'media-image-placeholder'}).length).toBeGreaterThan(0);
 await press(tree,'选择匹配 匹配剧集');expect(tree.root.findAllByProps({accessibilityLabel:'正在加载季数'}).length).toBeGreaterThan(0);expect(button(tree,'确认匹配').props.disabled).toBe(true);
 await ReactTestRenderer.act(async()=>finishDetails(mockDetail(match)));expect(tree.root.findAllByProps({accessibilityLabel:'正在加载季数'})).toHaveLength(0);expect(button(tree,'确认匹配').props.disabled).toBe(false);
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test('匹配弹窗随内容收缩，表单输入聚焦时保留标签',async()=>{
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<TmdbMatchPicker media={media} onClose={()=>{}} onSelect={()=>{}}/>);});
 const dialog=tree.root.findByProps({testID:'match-dialog'}),scroll=tree.root.findByProps({testID:'match-dialog-scroll'});
 const dialogStyle=require('react-native').StyleSheet.flatten(dialog.props.style),scrollStyle=require('react-native').StyleSheet.flatten(scroll.props.style);
 expect(dialogStyle.height).toBeUndefined();expect(dialogStyle.maxHeight).toBeGreaterThan(0);expect(scrollStyle.flexShrink).toBe(1);
 const input=tree.root.findByProps({accessibilityLabel:'年份（可选）'});
 await ReactTestRenderer.act(async()=>input.props.onChangeText(''));
 expect(values(tree)).not.toContain('年份（可选）');
 await ReactTestRenderer.act(async()=>input.props.onFocus());
 expect(values(tree)).toContain('年份（可选）');
 await ReactTestRenderer.act(async()=>input.props.onBlur());
 await ReactTestRenderer.act(async()=>tree.unmount());
});
