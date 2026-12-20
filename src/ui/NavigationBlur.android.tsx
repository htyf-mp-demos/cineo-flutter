import React from 'react';
import {StyleSheet,type ColorValue,type ViewProps} from 'react-native';

const NativeBlurView = require('@react-native-community/blur/src/fabric/BlurViewNativeComponentAndroid').default as React.ComponentType<ViewProps & {blurRadius:number;overlayColor:ColorValue;enabled:boolean;autoUpdate:boolean}>;

/** 使用宿主已集成的原生视图，避免 4.4.1 包装层卸载时清除宿主的全局事件监听。 */
export function NavigationBlur() {
 return <NativeBlurView testID="home-navigation-blur" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} blurRadius={14} overlayColor="transparent" enabled autoUpdate/>;
}
