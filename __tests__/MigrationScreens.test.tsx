import React from 'react';
import Renderer, { act } from 'react-test-renderer';
import { TextInput } from 'react-native';
import { PhoneSearchAssist } from '../src/ui/PhoneSearchAssist';
import {
  DramaScreen,
  DramaDetailScreen,
  DramaSettingsScreen,
} from '../src/ui/DramaScreens';
const mockHub = { inputSessions: jest.fn(), submitInput: jest.fn() };
jest.mock('../src/platform/hub', () => ({
  get hubSession() {
    return mockHub;
  },
}));
let mockClient: unknown;
const mockHistory = jest.fn();
const mockSettings = { subscribe: () => () => {}, snapshot: () => mockClient };
jest.mock('../src/platform/drama', () => ({
  get dramaSettings() {
    return mockClient ? mockSettings : undefined;
  },
}));
jest.mock('../src/core/storage', () => ({
  mediaStore: { history: () => mockHistory() },
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 54, bottom: 34 }),
}));
jest.mock('@react-navigation/native', () => ({
  useFocusEffect: (cb: () => void) => require('react').useEffect(cb, [cb]),
}));
jest.mock('../src/ui/CapsuleAware', () => ({
  CapsuleAware: require('react-native').View,
}));
jest.mock('../src/ui/CircularLoadingIndicator', () => ({
  CircularLoadingIndicator: () => null,
}));
jest.mock('../src/ui/MediaImage', () => ({ MediaImage: () => null }));
let tree: Renderer.ReactTestRenderer;
const mount = async (screen: React.ReactElement) => {
  await act(async () => {
    tree = Renderer.create(screen);
  });
};
const button = (accessibilityLabel: string) =>
  tree.root.findAllByProps({ accessibilityLabel })[0].props;
afterEach(async () => {
  if (tree) await act(async () => tree.unmount());
  mockClient = undefined;
  jest.clearAllMocks();
});
test('没有系统安全存储时短剧页面不允许输入或保存明文', async () => {
  await mount(
    <DramaSettingsScreen
      navigation={{ goBack: jest.fn() } as never}
      route={{ key: 'config', name: 'DramaSettings' }}
    />,
  );
  expect(JSON.stringify(tree.toJSON())).toContain(
    '宿主尚未提供隔离的系统安全存储',
  );
  const inputs = tree.root.findAllByType(TextInput);
  expect(inputs).toHaveLength(2);
  expect(inputs.every(i => i.props.editable === false)).toBe(true);
  expect(inputs[1].props.secureTextEntry).toBe(true);
  expect(button('保存').disabled).toBe(true);
});
test('电视输入从未绑定、无会话到重试成功，提交时去空格并防连点', async () => {
  mockHub.inputSessions
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([
      { id: 'session', tv_name: '客厅', expires_at: Date.now() + 60000 },
    ]);
  mockHub.submitInput.mockResolvedValue(undefined);
  await mount(<PhoneSearchAssist onClose={jest.fn()} />);
  expect(JSON.stringify(tree.toJSON())).toContain('尚未绑定');
  await act(async () => button('重新检查').onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('当前没有可用');
  await act(async () => button('重新检查').onPress());
  await act(async () => button('发送到电视').onPress());
  expect(mockHub.submitInput).not.toHaveBeenCalled();
  await act(async () => button('搜索内容').onChangeText('  春天  '));
  const send = button('发送到电视').onPress;
  await act(async () => {
    await Promise.all([send(), send()]);
  });
  expect(mockHub.submitInput).toHaveBeenCalledTimes(1);
  expect(mockHub.submitInput).toHaveBeenCalledWith('session', '春天');
  expect(JSON.stringify(tree.toJSON())).toContain('已发送到电视');
});

test('短剧搜索丢弃迟到的旧分类请求，按选中内容进入详情', async () => {
  const video = { id: 'new', title: '新结果', episodeCount: 5, cover: '' };
  let done!: (v: unknown) => void;
  const page = jest
    .fn()
    .mockImplementationOnce(
      () =>
        new Promise(r => {
          done = r;
        }),
    )
    .mockResolvedValueOnce({ videos: [video] });
  mockClient = { genres: async () => [{ name: '青春', id: 'teen' }], page };
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  await mount(
    <DramaScreen
      navigation={navigation as never}
      route={{ key: 'd', name: 'Drama' }}
    />,
  );
  await act(async () => button('搜索短剧').onChangeText(' 新片 '));
  await act(async () => button('搜索短剧').onSubmitEditing());
  expect(page).toHaveBeenLastCalledWith('新片', '', '');
  await act(async () => done({ videos: [{ ...video, title: '过期数据' }] }));
  expect(JSON.stringify(tree.toJSON())).not.toContain('过期数据');
  await act(async () => button('新结果').onPress());
  expect(navigation.navigate).toHaveBeenCalledWith('DramaDetail', { video });
});
test('切季失败可切回原季，完播后继续播放下一可用集', async () => {
  const video = { id: 's', title: '作品', episodeCount: 3, cover: '' };
  const navigation = { navigate: jest.fn(), goBack: jest.fn() };
  const seasons = [
    { id: 's', name: '第一季' },
    { id: 's2', name: '第二季' },
    { id: 's3', name: '第三季', upcoming: true },
  ];
  mockHistory.mockReturnValue([
    {
      value: {
        mediaId: 'huangguo:s',
        episodeNumber: 1,
        durationMs: 100,
        positionMs: 98,
      },
    },
  ]);
  mockClient = {
    intro: async () => '简介内容',
    seasons: async () => seasons,
    episodes: async (id: string) => {
      if (id === 's2') throw Error('本季请求失败');
      return [
        { id: 'a', index: 1 },
        { id: 'b', index: 3 },
      ];
    },
    resolve: async (_id: string, op: object) => ({
      ...op,
      url: 'https://media.test/b',
    }),
  };
  await mount(
    <DramaDetailScreen
      navigation={navigation as never}
      route={{ name: 'DramaDetail', key: 'detail', params: { video } }}
    />,
  );
  expect(button('第三季').disabled).toBe(true);
  await act(async () => button('第二季').onPress());
  expect(JSON.stringify(tree.toJSON())).toContain('本季请求失败');
  await act(async () => button('第一季').onPress());
  await act(async () => button('继续观看 第 3 集').onPress());
  expect(navigation.navigate).toHaveBeenCalledWith(
    'Player',
    expect.objectContaining({
      option: expect.objectContaining({ id: 'b', url: 'https://media.test/b' }),
      drama: { seasons, detailKey: 'detail' },
    }),
  );
});
