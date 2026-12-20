import React from 'react';
import {StyleSheet} from 'react-native';
import {BlurView} from '@react-native-community/blur';

export function NavigationBlur() {
 return <BlurView testID="home-navigation-blur" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill} blurType="dark" blurAmount={26} reducedTransparencyFallbackColor="#1C1C1E"/>;
}
