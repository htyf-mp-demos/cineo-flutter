import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {DeviceEventEmitter,View} from 'react-native';
import {NavigationBlur} from '../src/ui/NavigationBlur.android';

jest.mock('@react-native-community/blur/src/fabric/BlurViewNativeComponentAndroid',()=>({__esModule:true,default:require('react-native').View}));

test('Android 导航模糊卸载后不移除宿主的事件监听',async()=>{
 const hostListener=jest.fn(),subscription=DeviceEventEmitter.addListener('ReactNativeBlurError',hostListener);let tree!:ReactTestRenderer.ReactTestRenderer;
 await ReactTestRenderer.act(async()=>{tree=ReactTestRenderer.create(<NavigationBlur/>);});
 expect(tree.root.findByType(View).props.pointerEvents).toBe('none');
 await ReactTestRenderer.act(async()=>tree.unmount());
 DeviceEventEmitter.emit('ReactNativeBlurError','host-event');expect(hostListener).toHaveBeenCalledWith('host-event');subscription.remove();
});
