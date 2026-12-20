jest.mock('react-native-webview',()=>({WebView:'WebView'}));
import React from 'react';import ReactTestRenderer from 'react-test-renderer';import {AppState} from 'react-native';import App from '../src';
jest.mock('../src/platform/hub',()=>({hubSession:{start:jest.fn(async()=>{}),onResume:jest.fn(),onBackground:jest.fn(),shutdown:jest.fn(async()=>{})}}));
jest.mock('react-native-mmkv',()=>({createMMKV:()=>({getString:()=>undefined,getNumber:()=>undefined,set:jest.fn()})}));
jest.mock('react-native-video',()=>({__esModule:true,default:()=>null}));
jest.mock('@htyf-mp/js-sdk',()=>({__esModule:true,default:{getMenuButtonBoundingClientRect:()=>({left:0,right:0,top:0,bottom:0}),getMenuButtonBoundingClientRectAsync:async()=>({left:0,right:0,top:0,bottom:0})}}));
jest.mock('../src/platform/downloads',()=>({downloads:{initialize:jest.fn(),setBackgrounded:jest.fn(),list:()=>[],subscribe:()=>()=>{}}}));
jest.mock('../src/platform/tmdb',()=>({tmdbMetadata:{}}));
jest.mock('react-native-safe-area-context',()=>require('react-native-safe-area-context/jest/mock').default);
test('应用启动、前后台切换和退出通知同步会话',async()=>{
 const listeners:Array<(state:string)=>void>=[];const spy=jest.spyOn(AppState,'addEventListener').mockImplementation(((_type:string,listener:(state:string)=>void)=>{listeners.push(listener);return {remove:jest.fn()};}) as never);
 const session=jest.requireMock('../src/platform/hub').hubSession;session.start.mockClear();session.onBackground.mockClear();session.onResume.mockClear();session.shutdown.mockClear();let tree:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<App/>);});expect(session.start).toHaveBeenCalledTimes(1);
 await ReactTestRenderer.act(async()=>{listeners.forEach(listener=>listener('background'));});expect(session.onBackground).toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{listeners.forEach(listener=>listener('active'));});expect(session.onResume).toHaveBeenCalled();
 await ReactTestRenderer.act(async()=>{tree!.unmount();});expect(session.shutdown).toHaveBeenCalledTimes(1);spy.mockRestore();
});
