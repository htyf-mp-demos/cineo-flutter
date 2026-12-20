import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LibraryIcon } from './LibraryIcon';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StackScreenProps } from '@react-navigation/stack';
import {
  dramaMedia,
  dramaResume,
  type DramaVideo,
  type DramaSeason,
  type DramaEpisode,
} from '../core/drama';
import type { Media, PlaybackOption } from '../core/macCms';
import { mediaStore } from '../core/storage';
import { dramaSettings } from '../platform/drama';
import { CapsuleAware } from './CapsuleAware';
import { CircularLoadingIndicator } from './CircularLoadingIndicator';
import { MediaImage } from './MediaImage';
import { useMeasuredWidth } from './useMeasuredWidth';
import type { Routes } from './Sources';
const empty = () => () => {},
  none = () => undefined;
const unavailable = '红果短剧暂不可用：宿主尚未提供隔离的系统安全存储。';
const missing = '还没有配置红果短剧';
const message = (e: unknown) =>
  e instanceof Error ? e.message : '红果短剧服务异常';
/** Share the active client across screens. No credentials in routes, logs or media snapshots. */
export function useDramaClient() {
  return useSyncExternalStore(
    dramaSettings?.subscribe ?? empty,
    dramaSettings?.snapshot ?? none,
  );
}
function Action({
  label,
  press,
  selected,
  disabled,
  primary,
  playIcon,
}: {
  label: string;
  press: () => void;
  selected?: boolean;
  disabled?: boolean;
  primary?: boolean;
  playIcon?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={press}
      style={[
        s.action,
        selected !== undefined && s.chip,
        primary && s.filled,
        selected && { backgroundColor: '#ff9a3c' },
        disabled && { opacity: 0.4 },
      ]}
    >
      {playIcon && (
        <Svg width={20} height={20} viewBox="0 0 24 24">
          <Path
            fill="#000"
            d="M8 6a1 1 0 0 1 1.54-.84l9.2 6a1 1 0 0 1 0 1.68l-9.2 6A1 1 0 0 1 8 18Z"
          />
        </Svg>
      )}
      <Text style={[s.text, (selected || primary) && s.dark]}>{label}</Text>
    </Pressable>
  );
}
function Header({
  title,
  back,
  refresh,
}: {
  title: string;
  back: () => void;
  refresh?: () => void;
}) {
  return (
    <View style={s.header}>
      <CapsuleAware>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="返回"
          onPress={back}
          style={s.action}
        >
          <LibraryIcon name="back" size={24} />
        </Pressable>
      </CapsuleAware>
      <View style={{ flex: 1 }}>
        <CapsuleAware>
          <Text numberOfLines={1} style={s.title}>
            {title}
          </Text>
        </CapsuleAware>
      </View>
      {refresh && (
        <CapsuleAware>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="刷新"
            onPress={refresh}
            style={s.action}
          >
            <LibraryIcon name="refresh" size={24} />
          </Pressable>
        </CapsuleAware>
      )}
    </View>
  );
}
/** Hub config is read-only. Never fill the password field with stored text. */
export function DramaSettingsScreen({
  navigation,
}: StackScreenProps<Routes, 'DramaSettings'>) {
  useDramaClient();
  const [address, setAddress] = useState(''),
    [key, setKey] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, notify] = useState('');
  useEffect(() => {
    let live = true;
    dramaSettings
      ?.refresh()
      .then(() => {
        if (live) setAddress(dramaSettings?.local?.baseUrl ?? '');
      })
      .catch(() => {
        if (live) notify('读取配置失败');
      });
    return () => {
      live = false;
    };
  }, []);
  const save = async (clear = false) => {
    if (!dramaSettings || busy) return;
    setBusy(true);
    notify('');
    try {
      if (clear) await dramaSettings.clearLocal();
      else await dramaSettings.saveLocal(address, key);
      setAddress(dramaSettings.local?.baseUrl ?? '');
      setKey('');
      notify(clear ? '已清除本机配置' : '已保存');
    } catch (e) {
      notify(message(e));
    } finally {
      setBusy(false);
    }
  };
  const cloud = dramaSettings?.cloud,
    local = dramaSettings?.local;
  return (
    <View style={s.root}>
      <Header title="红果短剧" back={navigation.goBack} />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: 20, gap: 16 }}
      >
        <Text style={s.text}>
          {!dramaSettings
            ? unavailable
            : cloud
              ? '已启用（来自 Hub）：“短剧”使用红果短剧'
              : local
                ? '已在本机配置'
                : '未配置。配置后片库会出现“短剧”分类'}
        </Text>
        {cloud ? (
          <View style={s.panel}>
            <Text style={s.heading}>红果短剧由云端管理</Text>
            <Text style={s.text}>请在 Cineo Hub 管理页修改地址和密钥。</Text>
            <Text style={s.text}>接口地址：{cloud.baseUrl}</Text>
            <Text style={s.text}>
              密钥已由 Hub 下发，本机加密保存，不回显。
            </Text>
          </View>
        ) : (
          <>
            <Text style={s.text}>接口地址</Text>
            <TextInput
              style={s.input}
              accessibilityLabel="接口地址"
              editable={!!dramaSettings && !busy}
              value={address}
              onChangeText={setAddress}
              placeholder="https://…"
              keyboardType="url"
              autoCapitalize="none"
              autoCorrect={false}
              placeholderTextColor="#aaa"
            />
            <Text style={s.text}>密钥</Text>
            <TextInput
              style={s.input}
              accessibilityLabel="密钥"
              editable={!!dramaSettings && !busy}
              value={key}
              onChangeText={setKey}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
            />
            {!!notice && (
              <Text accessibilityRole="alert" style={s.text}>
                {notice}
              </Text>
            )}
            <Action
              primary
              label="保存"
              disabled={busy || !dramaSettings}
              press={() => void save()}
            />
            {local && (
              <Action
                label="清除本机配置"
                disabled={busy}
                press={() => void save(true)}
              />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

/** Genre and search pages use opaque cursors. A new query invalidates every old page. */
export function DramaScreen({ navigation }: StackScreenProps<Routes, 'Drama'>) {
  const client = useDramaClient(),
    [width, measure] = useMeasuredWidth(useWindowDimensions().width);
  const cols = Math.max(1, Math.ceil((width - 32) / 184)),
    size = (width - 32 - (cols - 1) * 12) / cols;
  const [genres, setGenres] = useState<{ id: string; name: string }[]>([]),
    [genre, setGenre] = useState(''),
    [input, setInput] = useState(''),
    [q, setQuery] = useState(''),
    [refresh, reload] = useState(0);
  const [items, setItems] = useState<DramaVideo[]>([]),
    [error, setError] = useState(''),
    [loading, setLoading] = useState(true);
  const revision = useRef(0),
    cursor = useRef(''),
    pending = useRef(false);
  useEffect(() => {
    let alive = true;
    client
      ?.genres()
      .then(result => {
        if (alive) setGenres(result);
      })
      .catch(() => {
        if (alive) setGenres([]);
      });
    return () => {
      alive = false;
    };
  }, [client]);
  const load = async (more = false) => {
    if (!client) {
      setItems([]);
      setGenres([]);
      setError('');
      setLoading(false);
      return;
    }
    if (more && (!cursor.current || pending.current)) return;
    const current = revision.current;
    pending.current = true;
    if (!more) {
      setLoading(true);
      setItems([]);
      setError('');
      cursor.current = '';
    }
    try {
      const page = await client.page(q, genre, cursor.current);
      if (current !== revision.current) return;
      cursor.current = page.cursor;
      setItems(old => (more ? [...old, ...page.videos] : page.videos));
    } catch (e) {
      if (!more && current === revision.current) setError(message(e));
    } finally {
      if (current === revision.current) {
        pending.current = false;
        setLoading(false);
      }
    }
  };
  useEffect(() => {
    void load();
    return () => {
      revision.current++;
    };
  }, [client, genre, q, refresh]);
  const retry = () => reload(v => v + 1);
  return (
    <View style={s.root} onLayout={measure}>
      <Header
        title="短剧"
        back={navigation.goBack}
        refresh={client ? retry : undefined}
      />
      <View
        style={{
          marginHorizontal: 16,
          marginVertical: 8,
          justifyContent: 'center',
        }}
      >
        <TextInput
          style={[s.input, { paddingLeft: 48 }]}
          placeholder="搜索短剧"
          placeholderTextColor="#aaa"
          accessibilityLabel="搜索短剧"
          value={input}
          onChangeText={setInput}
          returnKeyType="search"
          onSubmitEditing={() => {
            setQuery(input.trim());
            retry();
          }}
        />
        <Svg
          pointerEvents="none"
          style={{ position: 'absolute', left: 14 }}
          width={22}
          height={22}
          viewBox="0 0 24 24"
        >
          <Path
            stroke="#aaa"
            strokeWidth={2}
            strokeLinecap="round"
            fill="none"
            d="M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6"
          />
        </Svg>
      </View>
      {!!genres.length && (
        <ScrollView
          horizontal
          style={s.rail}
          contentContainerStyle={{ paddingHorizontal: 16, gap: 8 }}
        >
          {[{ id: '', name: '全部' }, ...genres].map(g => (
            <Action
              key={g.id}
              label={g.name}
              selected={genre === g.id}
              press={() => {
                if (g.id !== genre) {
                  setGenre(g.id);
                  setInput('');
                  setQuery('');
                }
              }}
            />
          ))}
        </ScrollView>
      )}
      {items.length ? (
        <FlatList
          key={cols}
          data={items}
          numColumns={cols}
          keyExtractor={(v, i) => v.id + ':' + i}
          columnWrapperStyle={cols > 1 ? { gap: 12 } : undefined}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 8,
            paddingBottom: 24,
            gap: 16,
          }}
          onScroll={({ nativeEvent: e }) => {
            if (
              e.contentSize.height -
                e.layoutMeasurement.height -
                e.contentOffset.y <=
              400
            )
              void load(true);
          }}
          scrollEventThrottle={100}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={item.title}
              style={{ width: size, height: size / 0.62 }}
              onPress={() =>
                navigation.navigate('DramaDetail', { video: item })
              }
            >
              <MediaImage
                uri={item.cover}
                style={{ flex: 1, borderRadius: 8 }}
              />
              <Text style={[s.text, { marginTop: 6 }]} numberOfLines={2}>
                {item.title}
              </Text>
              {item.episodeCount > 0 && (
                <Text style={s.meta}>全{item.episodeCount}集</Text>
              )}
            </Pressable>
          )}
        />
      ) : (
        <View style={s.center}>
          {client && loading ? (
            <CircularLoadingIndicator />
          ) : (
            <Text style={s.text}>
              {!client ? missing : error || '没有找到内容'}
            </Text>
          )}
          {!!error && <Action primary label="重试" press={retry} />}
        </View>
      )}
    </View>
  );
}

function Tile({
  media,
  option,
  press,
  disabled,
  gridWidth,
}: {
  media: Media;
  option: PlaybackOption;
  press: () => void;
  disabled: boolean;
  gridWidth?: number;
}) {
  const label =
    '第 ' + media.episodes.find(e => e.id === option.id)?.number + ' 集';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={press}
      style={[
        s.tile,
        gridWidth
          ? { width: gridWidth, aspectRatio: 1.6 }
          : { width: 150, height: 110 },
      ]}
    >
      <MediaImage uri={media.posterUrl} style={StyleSheet.absoluteFill} />
      <Text style={s.badge}>{label}</Text>
    </Pressable>
  );
}
function usePlay(
  navigation:
    | StackScreenProps<Routes, 'DramaDetail'>['navigation']
    | StackScreenProps<Routes, 'DramaEpisodes'>['navigation'],
  detailKey: string,
) {
  const client = useDramaClient(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    revision = useRef(0);
  useFocusEffect(
    useCallback(
      () => () => {
        revision.current++;
        setBusy(false);
      },
      [client],
    ),
  );
  const play = async (
    media: Media,
    option: PlaybackOption,
    seasons: DramaSeason[],
  ) => {
    if (!client || !option || busy) return;
    const id = ++revision.current;
    setBusy(true);
    setError('');
    try {
      const resolved = await client.resolve(media.remoteId, option);
      if (id === revision.current)
        navigation.navigate('Player', {
          media,
          option: resolved,
          drama: { seasons, detailKey },
        });
    } catch (e) {
      if (id === revision.current) setError(message(e));
    } finally {
      if (id === revision.current) setBusy(false);
    }
  };
  return { busy, error, play };
}
/** Three-column all-episodes view. A season change in the player invalidates this grid. */
export function DramaEpisodesScreen({
  navigation,
  route,
}: StackScreenProps<Routes, 'DramaEpisodes'>) {
  const [width, measure] = useMeasuredWidth(useWindowDimensions().width);
  const { media, seasons, detailKey } = route.params,
    { busy, error, play } = usePlay(navigation, detailKey);
  useFocusEffect(
    useCallback(() => {
      const detail = navigation
        .getState()
        .routes.find(r => r.key === detailKey);
      const played = (detail?.params as Routes['DramaDetail'] | undefined)
        ?.playedSeries;
      if (played && played !== media.remoteId) navigation.goBack();
    }, [navigation, detailKey, media]),
  );
  return (
    <View style={s.root} onLayout={measure}>
      <Header
        title={media.title + ' · 全 ' + media.playbackOptions.length + ' 集'}
        back={navigation.goBack}
      />
      {!!error && <Text style={s.text}>{error}</Text>}
      <FlatList
        data={media.playbackOptions}
        numColumns={3}
        keyExtractor={o => o.id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        columnWrapperStyle={{ gap: 12 }}
        renderItem={({ item }) => (
          <Tile
            gridWidth={Math.max(1, (width - 56) / 3)}
            media={media}
            option={item}
            disabled={busy}
            press={() => void play(media, item, seasons)}
          />
        )}
      />
    </View>
  );
}

/** Keep the opened season when the merged title includes it. Only auto-resume after the season list settles. */
export function DramaDetailScreen({
  navigation,
  route,
}: StackScreenProps<Routes, 'DramaDetail'>) {
  const client = useDramaClient(),
    { video, playedSeries, autoResume } = route.params,
    top = useSafeAreaInsets().top;
  const [series, setSeries] = useState(video.id),
    [seasons, setSeasons] = useState<DramaSeason[]>([]),
    [seasonError, setSeasonError] = useState(''),
    [settled, setSettled] = useState(false),
    [intro, setIntro] = useState(''),
    [error, setError] = useState('');
  const [result, setResult] = useState<{
      series: string;
      episodes: DramaEpisode[];
    }>(),
    [history, setHistory] = useState<ReturnType<typeof mediaStore.history>>([]);
  const strip = useRef<FlatList<PlaybackOption>>(null),
    auto = useRef(autoResume),
    { busy, error: playError, play } = usePlay(navigation, route.key);
  useFocusEffect(
    useCallback(() => {
      try {
        setHistory(mediaStore.history());
      } catch {
        setError('本地数据加载失败');
      }
      if (playedSeries) {
        setSeries(playedSeries);
        navigation.setParams({ playedSeries: undefined });
      }
    }, [playedSeries, navigation]),
  );
  useEffect(() => {
    let live = true;
    client
      ?.intro(video.id)
      .then(v => {
        if (live) setIntro(v);
      })
      .catch(() => {
        if (live) setIntro('');
      });
    client
      ?.seasons(video.id)
      .catch(() => [])
      .then(list => {
        if (!live) return;
        setSeasons(list);
        setSeries(id =>
          id !== video.id || list.some(v => v.id === id)
            ? id
            : (list.find(v => !v.upcoming)?.id ?? id),
        );
        setSettled(true);
      });
    return () => {
      live = false;
    };
  }, [client, video.id]);
  useEffect(() => {
    let live = true;
    setResult(undefined);
    setSeasonError('');
    setError('');
    client
      ?.episodes(series)
      .then(list => {
        if (live) setResult({ series, episodes: list });
      })
      .catch(e => {
        if (!live) return;
        if (series === video.id) setError(message(e));
        else {
          setResult({ series, episodes: [] });
          setSeasonError(message(e));
        }
      });
    return () => {
      live = false;
    };
  }, [client, series, video.id]);
  const episodes = result?.series === series ? result.episodes : undefined;
  const tag = seasons.find(v => v.id === series)?.name,
    media = dramaMedia(video, series, episodes ?? [], tag);
  const resume = dramaResume(
      media,
      history.map(row => row.value),
    ),
    options = media.playbackOptions;
  useEffect(() => {
    if (!settled || !episodes || !auto.current) return;
    auto.current = false;
    if (resume.index >= 0) void play(media, options[resume.index], seasons);
  }, [settled, episodes, resume.index]);
  const jump = () => {
    if (resume.watched >= 0)
      strip.current?.scrollToOffset({
        offset: resume.watched * 162,
        animated: false,
      });
  };
  useEffect(jump, [episodes, resume.watched]);
  const start = (option: PlaybackOption) => void play(media, option, seasons);
  if (!client || error)
    return (
      <View style={[s.root, { paddingTop: top }]}>
        <Header title="" back={navigation.goBack} />
        <View style={s.center}>
          <Text style={s.text}>{error || missing}</Text>
        </View>
      </View>
    );
  return (
    <ScrollView style={s.root} contentContainerStyle={{ paddingBottom: 32 }}>
      <View style={{ aspectRatio: 2 / 3 }}>
        <MediaImage uri={video.cover} style={StyleSheet.absoluteFill} />
        <View style={{ position: 'absolute', top: top + 4, left: 12 }}>
          <CapsuleAware>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="返回"
              style={s.action}
              onPress={navigation.goBack}
            >
              <Text style={{ color: 'white', fontSize: 32 }}>‹</Text>
            </Pressable>
          </CapsuleAware>
        </View>
      </View>
      <View style={{ padding: 16 }}>
        <Text style={s.title}>{video.title}</Text>
        <Text style={[s.meta, { marginTop: 10, marginBottom: 16 }]}>
          剧集　短剧
          {video.episodeCount > 0 ? '　全' + video.episodeCount + '集' : ''}
        </Text>
        <Action
          primary
          playIcon
          label={
            resume.index < 0
              ? '播放'
              : '继续观看 第 ' + media.episodes[resume.index].number + ' 集'
          }
          disabled={busy || !options.length}
          press={() => start(options[Math.max(0, resume.index)])}
        />
        {!!playError && (
          <Text accessibilityRole="alert" style={s.text}>
            {playError}
          </Text>
        )}
        <Heading title="简介" />
        <Text
          style={{ color: intro ? '#ffffffb3' : '#8a8a8a', lineHeight: 21 }}
        >
          {intro || '暂无简介'}
        </Text>
        <Heading title="播放来源" />
        <View
          style={[
            s.panel,
            { flexDirection: 'row', gap: 12, alignItems: 'center' },
          ]}
        >
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Path
              fill="#b0b0b0"
              fillRule="evenodd"
              d="M3 3h18v8H3z M5 5v4h14V5z M3 13h18v8H3z M5 15v4h14v-4z M7 6h2v2H7z M7 16h2v2H7z"
            />
          </Svg>
          <View>
            <Text style={[s.meta, { fontSize: 12, color: '#8a8a8a' }]}>
              资源站
            </Text>
            <Text style={s.text}>红果短剧</Text>
          </View>
        </View>
        {seasons.length > 1 && (
          <>
            <Heading title="季数" />
            <ScrollView
              horizontal
              style={[s.rail, { height: 40 }]}
              contentContainerStyle={{ gap: 10 }}
            >
              {seasons.map(item => (
                <Action
                  key={item.id}
                  label={item.name}
                  selected={item.id === series}
                  disabled={item.upcoming || busy}
                  press={() => setSeries(item.id)}
                />
              ))}
            </ScrollView>
          </>
        )}
        {!!seasonError && (
          <Text accessibilityRole="alert" style={s.text}>
            {seasonError}
          </Text>
        )}
        <Heading title="剧集">
          {options.length ? (
            <Action
              label={options.length + ' 集  查看全部'}
              press={() =>
                navigation.navigate('DramaEpisodes', {
                  media,
                  seasons,
                  detailKey: route.key,
                })
              }
            />
          ) : !episodes ? (
            <Text style={s.meta}>加载中</Text>
          ) : null}
        </Heading>
        {!episodes ? (
          <CircularLoadingIndicator />
        ) : !options.length ? (
          <Text style={s.text}>暂无可播放的剧集</Text>
        ) : (
          <Text style={{ color: '#FF9A3C', fontSize: 13 }}>
            {resume.watched >= 0
              ? '已看到第 ' +
                media.episodes[resume.watched].number +
                ' 集，共 ' +
                options.length +
                ' 集'
              : '还没有看过本季，共 ' + options.length + ' 集'}
          </Text>
        )}
      </View>
      <FlatList
        horizontal
        ref={strip}
        key={series}
        data={options}
        keyExtractor={item => item.id}
        onContentSizeChange={jump}
        getItemLayout={(_, index) => ({
          length: 150,
          offset: 162 * index,
          index,
        })}
        contentContainerStyle={{ gap: 12, paddingHorizontal: 16 }}
        renderItem={({ item }) => (
          <Tile
            media={media}
            option={item}
            disabled={busy}
            press={() => start(item)}
          />
        )}
      />
    </ScrollView>
  );
}
function Heading({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <View
      style={[
        s.header,
        {
          marginTop: 24,
          marginBottom: 10,
          minHeight: 20,
          paddingHorizontal: 0,
        },
      ]}
    >
      <Text
        style={[
          s.heading,
          {
            flex: 1,
            borderLeftWidth: 4,
            paddingLeft: 8,
            borderColor: '#ff9a3c',
          },
        ]}
      >
        {title}
      </Text>
      {children}
    </View>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: 'black' },
  header: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: { color: 'white', fontSize: 22, fontWeight: '800' },
  text: { color: '#f8f7f4', fontSize: 15 },
  meta: { color: '#b0b0b0', fontSize: 13 },
  heading: { fontSize: 17, fontWeight: '700', color: 'white' },
  panel: { padding: 14, borderRadius: 12, backgroundColor: '#1c1c1e', gap: 6 },
  action: {
    flexDirection: 'row',
    gap: 8,
    minWidth: 48,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  chip: {
    backgroundColor: '#1c1c1e',
    borderRadius: 8,
    minHeight: 32,
    alignSelf: 'center',
    paddingVertical: 6,
  },
  filled: { backgroundColor: '#ff9a3c', borderRadius: 24, minHeight: 48 },
  dark: { color: 'black', fontWeight: '700' },
  input: {
    backgroundColor: '#1c1c1e',
    borderRadius: 12,
    paddingHorizontal: 16,
    height: 52,
    color: 'white',
  },
  rail: { height: 48, flexGrow: 0, flexShrink: 0 },
  tile: { borderRadius: 8, overflow: 'hidden' },
  badge: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    color: 'white',
    fontSize: 12,
    backgroundColor: '#0009',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
});
