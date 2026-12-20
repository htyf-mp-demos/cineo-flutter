import React, {useState} from 'react';
import {FlatList, type FlatListProps} from 'react-native';

type Props<T> = Pick<
  FlatListProps<T>,
  'data' | 'renderItem' | 'keyExtractor' | 'style' | 'contentContainerStyle'
> & {
  railKey: string;
  offsets: Map<string, number>;
};

// HomeMediaCard 宽 142，卡片间距 12，横栏左右内边距各 20。
const stride = 154;
const itemLayout = (_data: unknown, index: number) => ({
  index,
  length: stride,
  offset: 20 + index * stride,
});

/** 纵向回收横栏后，从上次浏览处重新挂载卡片。 */
export function HomeRailList<T>({railKey, offsets, ...props}: Props<T>) {
  const [offset] = useState(() =>
    Math.min(
      offsets.get(railKey) ?? 0,
      Math.max(0, (props.data?.length ?? 0) - 1) * stride,
    ),
  );
  return (
    <FlatList
      {...props}
      horizontal
      showsHorizontalScrollIndicator={false}
      initialNumToRender={4}
      maxToRenderPerBatch={4}
      windowSize={3}
      getItemLayout={itemLayout}
      initialScrollIndex={Math.floor(offset / stride)}
      contentOffset={{x: offset, y: 0}}
      scrollEventThrottle={16}
      onScroll={event => {
        offsets.set(railKey, Math.max(0, event.nativeEvent.contentOffset.x));
      }}
    />
  );
}
