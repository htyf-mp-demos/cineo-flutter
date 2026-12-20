import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {SourceGroupsScreen} from '../src/ui/Sources';
import {Text} from 'react-native';
import {SourceStore} from '../src/core/sourceStore';
import {SourceGroupStore} from '../src/core/sourceGroups';

const mockValues=new Map<string,string>();
const mockStorage={getString:(key:string)=>mockValues.get(key),set:(key:string,value:string)=>{mockValues.set(key,value);}};
const mockStore=new SourceStore(mockStorage),mockGroups=new SourceGroupStore(mockStorage),mockCategories=jest.fn();
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('../src/core/macCms',()=>({MacCmsClient:jest.fn().mockImplementation(()=>({categories:(...args:unknown[])=>mockCategories(...args)}))}));
jest.mock('../src/core/storage',()=>({get sourceStore(){return mockStore;},get sourceGroups(){return mockGroups;}}));
jest.mock('../src/ui/AdultAccess',()=>({useAdultAccess:()=>({visible:false})}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));

const source={id:'s',name:'测试源',baseUrl:'https://old.example.test',type:'macCmsApi' as const,enabled:true};
const navigation={goBack:jest.fn(),navigate:jest.fn()};
const route={key:'SourceGroups',name:'SourceGroups' as const,params:{source}};
beforeEach(()=>{mockValues.clear();mockCategories.mockReset();mockStore.save(source);});

test('分类同步保留请求期间的本地分类选择',async()=>{
 mockGroups.refresh('s',[{id:'1',name:'原分类'}]);
 const pending:Array<(value:unknown)=>void>=[];
 mockCategories.mockImplementation(()=>new Promise(done=>{pending.push(done);}));
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceGroupsScreen navigation={navigation as never} route={route}/>);});
 const stopPropagation=jest.fn();
 await ReactTestRenderer.act(async()=>{tree.root.findByProps({accessibilityRole:'switch',accessibilityLabel:'原分类分类'}).props.onPress({stopPropagation});});
 expect(stopPropagation).toHaveBeenCalledTimes(1);expect(pending).toHaveLength(2);
 await ReactTestRenderer.act(async()=>{pending[0]([{id:'old',name:'过期分类'}]);await Promise.resolve();});expect(mockGroups.list('s')[0].categoryName).toBe('原分类');
 await ReactTestRenderer.act(async()=>{pending[1]([{id:'1',name:'新分类'}]);await Promise.resolve();});
 expect(mockGroups.list('s')).toEqual([expect.objectContaining({categoryName:'新分类',enabled:false})]);
 await ReactTestRenderer.act(async()=>{tree.unmount();});
});

const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAllByProps({accessibilityRole:'button'}).find(node=>node.props.accessibilityLabel===label||node.findAllByType(Text).some(child=>child.props.children===label))!;
test('整行、全选和封面比例均能更新持久配置',async()=>{
 mockCategories.mockResolvedValue([{id:'1',name:'分类甲'},{id:'2',name:'分类乙'}]);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceGroupsScreen navigation={navigation as never} route={route}/>);});
 const row=tree.root.findAllByProps({accessibilityRole:'checkbox',accessibilityLabel:'分类甲分类开关'})[0];
 await ReactTestRenderer.act(async()=>row.props.onPress());expect(mockGroups.list('s').find(item=>item.categoryId==='1')?.enabled).toBe(false);
 await ReactTestRenderer.act(async()=>button(tree,'全选').props.onPress());expect(mockGroups.list('s').every(item=>item.enabled)).toBe(true);
 await ReactTestRenderer.act(async()=>tree.root.findAllByProps({accessibilityRole:'radio',accessibilityLabel:'横屏'})[0].props.onPress());expect(mockStore.list()[0].coverMode).toBe('landscape');
 expect(mockCategories).toHaveBeenCalledTimes(3);await ReactTestRenderer.act(async()=>tree.unmount());
});
test('首次同步失败提供重新加载，已有本地分类时保留并提供重试',async()=>{
 mockCategories.mockRejectedValueOnce(Error('offline')).mockResolvedValueOnce([{id:'1',name:'分类甲'}]);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceGroupsScreen navigation={navigation as never} route={route}/>);});
 expect(tree.root.findAllByType(Text).some(node=>node.props.children==='加载分组配置失败')).toBe(true);
 await ReactTestRenderer.act(async()=>button(tree,'重新加载').props.onPress());expect(mockGroups.list('s')).toHaveLength(1);
 mockCategories.mockRejectedValueOnce(Error('offline'));await ReactTestRenderer.act(async()=>button(tree,'刷新分类').props.onPress());
 expect(tree.root.findAllByProps({accessibilityLabel:'分类甲分类'}).length).toBeGreaterThan(0);expect(button(tree,'重试')).toBeDefined();
 await ReactTestRenderer.act(async()=>tree.unmount());
});

test.each(['changed','removed','unmounted'] as const)('来源%s时丢弃在途分类结果',async state=>{
 let resolve!:(value:unknown)=>void;
 mockCategories.mockImplementation(()=>new Promise(done=>{resolve=done;}));
 let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<SourceGroupsScreen navigation={navigation as never} route={route}/>);});
 if(state==='changed')mockStore.save({...source,baseUrl:'https://new.example.test'});
 if(state==='removed')mockStore.remove('s');
 if(state==='unmounted')await ReactTestRenderer.act(async()=>{tree.unmount();});
 await ReactTestRenderer.act(async()=>{resolve([{id:'old',name:'过期分类'}]);await Promise.resolve();});
 expect(mockGroups.list('s')).toEqual([]);
 if(state!=='unmounted')await ReactTestRenderer.act(async()=>{tree.unmount();});
});
