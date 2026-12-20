import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Text,TextInput} from 'react-native';
import {TmdbSettings} from '../src/core/tmdbSettings';
import {TmdbSettingsScreen} from '../src/ui/CatalogScreens';

const mockValues=new Map<string,string>();
jest.mock('react-native-mmkv',()=>({createMMKV:()=>({getString:()=>undefined,set:jest.fn()})}));
jest.mock('@react-navigation/native',()=>{const React=require('react');return {useFocusEffect:(callback:()=>void)=>React.useEffect(callback,[callback])};});
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('../src/platform/hub',()=>({hubSession:null}));
jest.mock('../src/platform/downloads',()=>({downloads:{list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>{const {TmdbSettings}=require('../src/core/tmdbSettings');return {tmdbMetadata:{},tmdbRetentionDays:()=>30,setTmdbRetentionDays:jest.fn(),tmdbCache:{stats:async()=>({totalBytes:0,metadataCount:0,imageCount:0,overrideCount:0}),clearExpired:jest.fn(),clearAll:jest.fn()},tmdbSettings:new TmdbSettings({get:async(key:string)=>mockValues.get(key)??null,set:async(key:string,value:string)=>{mockValues.set(key,value);},remove:async(key:string)=>{mockValues.delete(key);}})};});
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
const navigation={goBack:jest.fn(),navigate:jest.fn()};
const screen=()=> <TmdbSettingsScreen navigation={navigation as never} route={{key:'TmdbSettings',name:'TmdbSettings',params:undefined}}/>;
const text=(tree:ReactTestRenderer.ReactTestRenderer)=>tree.root.findAllByType(Text).map(node=>node.props.children).flat(Infinity).join(' ');
const button=(tree:ReactTestRenderer.ReactTestRenderer,label:string)=>tree.root.findAll(node=>node.props.accessibilityRole==='button').find(node=>node.findAllByType(Text).some(child=>child.props.children===label));
beforeEach(()=>mockValues.clear());

test('设置页保存与清除 Token，并清空输入框',async()=>{
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(screen());});expect(text(tree!)).toContain('未配置');
 expect(tree!.root.findByType(TextInput).props.secureTextEntry).toBe(true);await ReactTestRenderer.act(async()=>tree!.root.findByProps({accessibilityLabel:'显示 Token'}).props.onPress());expect(tree!.root.findByType(TextInput).props.secureTextEntry).toBe(false);await ReactTestRenderer.act(async()=>tree!.root.findByProps({accessibilityLabel:'隐藏 Token'}).props.onPress());expect(tree!.root.findByType(TextInput).props.secureTextEntry).toBe(true);
 await ReactTestRenderer.act(async()=>{tree!.root.findByType(TextInput).props.onChangeText(' example-secret ');});await ReactTestRenderer.act(async()=>{button(tree!,'保存配置')!.props.onPress();});expect(mockValues.get('cineo.tmdb.api_token')).toBe('example-secret');expect(tree!.root.findByType(TextInput).props.value).toBe('');expect(text(tree!)).toContain('TMDB Token 已安全保存');expect(text(tree!)).not.toContain('example-secret');
 await ReactTestRenderer.act(async()=>{button(tree!,'清除')!.props.onPress();});expect(mockValues.has('cineo.tmdb.api_token')).toBe(false);expect(text(tree!)).toContain('未配置');await ReactTestRenderer.act(async()=>tree!.unmount());
});
test('云端托管显示偏好且不提供本地 Token 输入',async()=>{
 const settings=new TmdbSettings({get:async key=>mockValues.get(key)??null,set:async(key,value)=>{mockValues.set(key,value);},remove:async key=>{mockValues.delete(key);}});await settings.saveToken('local-secret');mockValues.set('cineo.hub.cloud_settings.v1',JSON.stringify({tmdbKey:null,language:'en-US',includeAdult:true}));
 let tree:ReactTestRenderer.ReactTestRenderer;await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(screen());});expect(text(tree!)).toContain('由云端管理');expect(text(tree!)).toContain('en-US');expect(text(tree!)).toContain('成人内容： 开启');expect(tree!.root.findAllByType(TextInput)).toHaveLength(0);expect(button(tree!,'保存配置')).toBeUndefined();await ReactTestRenderer.act(async()=>tree!.unmount());
});
