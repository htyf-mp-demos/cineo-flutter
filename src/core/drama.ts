import type { Media, PlaybackOption } from './macCms';
import type { SecureStorage } from './secureStorage';
import type { WatchProgress } from './mediaStore';
import { resolveUri } from './uri.ts';

type Config = { baseUrl: string; apiKey: string };
export type DramaVideo = {
  id: string;
  title: string;
  cover: string;
  episodeCount: number;
};
export type DramaSeason = { id: string; name: string; upcoming: boolean };
export type DramaEpisode = { id: string; index: number; title: string };
export type Quality = { name: string; url: string };
type Dict = Record<string, unknown>;
const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
const num = (v: unknown) => (typeof v === 'number' ? Math.trunc(v) : 0);
const dict = (v: unknown): Dict =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Dict) : {};
const rows = (v: unknown) => (Array.isArray(v) ? v.map(dict) : []);
const segment = encodeURIComponent;

/** Strip the optional API prefix. Credentials, query strings and fragments are invalid in the service root. */
export function dramaConfig(address: string, key: string): Config {
  const baseUrl = address
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/api\/v1$/, '')
    .replace(/\/+$/, '');
  if (
    !/^https?:\/\/(?:\[[\da-f:]+\]|[^\s/:@?#\\]+)(?::\d+)?(?:\/[^?#\\]*)?$/i.test(
      baseUrl,
    )
  )
    throw Error('请输入有效的 http 或 https 地址');
  if (!key.trim()) throw Error('请填写红果短剧密钥');
  return { baseUrl, apiKey: key.trim() };
}
const height = (name: string) =>
  Number(/^(\d{3,4})p$/i.exec(name.trim())?.[1] ?? -1);
/** Input list is sorted by descending resolution, then unrecognised names. */
export function chooseQuality(options: Quality[], choice?: string) {
  if (!options.length) throw Error('这一集暂时没有可播放的地址');
  const wanted = height(choice ?? '');
  return (
    options.find(o => o.name === choice) ??
    options.find(o => height(o.name) >= 0 && height(o.name) <= wanted) ??
    (wanted >= 0
      ? [...options].reverse().find(o => height(o.name) > wanted)
      : undefined) ??
    options[0]
  );
}

/** Clients never enter navigation params or MMKV. Only the configured API receives the key. */
export class DramaClient {
  private closed = false;
  private cache = new Map<string, { at: number; options: Quality[] }>();
  readonly choices = new Map<string, string>();
  private controllers = new Set<AbortController>();
  constructor(
    private config: Config,
    private request: typeof fetch = fetch,
  ) {}
  get baseUrl() {
    return this.config.baseUrl;
  }
  close() {
    this.closed = true;
    this.controllers.forEach(c => c.abort());
    this.cache.clear();
    this.choices.clear();
  }
  private async get(
    path: string,
    query: Record<string, string | undefined> = {},
  ) {
    if (this.closed) throw Error('短剧配置已更改');
    const params = Object.entries(query)
      .filter(([, v]) => v)
      .map(([k, v]) => k + '=' + segment(v!))
      .join('&');
    const url = this.baseUrl + '/api/v1/' + path + (params ? '?' + params : '');
    // TODO(htyf-native): RN XHR 忽略 redirect，宿主必须提供禁止重定向的传输，见 docs/htyf-migration-gaps.md。
    if (
      this.request === fetch &&
      (
        new Request(url, { redirect: 'error' } as RequestInit) as Request & {
          redirect?: string;
        }
      ).redirect !== 'error'
    )
      throw Error('宿主暂不支持禁止密钥请求重定向');
    const controller = new AbortController();
    this.controllers.add(controller);
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await this.request(url, {
        headers: {
          Accept: 'application/json',
          'X-API-Key': this.config.apiKey,
        },
        redirect: 'error',
        signal: controller.signal,
      } as RequestInit);
      if (response.status < 200 || response.status >= 300)
        throw Error(
          (
            {
              401: '红果短剧密钥无效或已过期',
              403: '这一集暂未授权播放',
              404: '红果短剧中找不到该内容',
            } as Record<number, string>
          )[response.status] ??
            '红果短剧服务异常（HTTP ' + response.status + '）',
        );
      const data: unknown = await response.json();
      if (this.closed) throw Error('短剧配置已更改');
      return data;
    } finally {
      clearTimeout(timeout);
      this.controllers.delete(controller);
    }
  }
  async genres() {
    const group = rows(await this.get('category/selectors')).find(
      g => g.key === 'genre',
    );
    return rows(group?.options)
      .map(o => ({ id: str(o.id), name: str(o.name) }))
      .filter(o => o.id && o.name);
  }
  async page(query: string, genre?: string, cursor?: string) {
    const q = query.trim(),
      page = dict(
        await this.get(
          q ? 'series/search' : 'category',
          q ? { q, cursor } : { genre, cursor },
        ),
      );
    return {
      videos: rows(page.items)
        .map(row => ({
          id: str(row.id),
          title: str(row.title),
          cover: str(row.cover),
          episodeCount: num(row.episodeCount),
        }))
        .filter(row => row.id),
      cursor: str(page.cursor),
    };
  }
  async intro(id: string) {
    return str(dict(await this.get('series/' + segment(id))).intro);
  }
  async seasons(id: string): Promise<DramaSeason[]> {
    return rows(await this.get('series/' + segment(id) + '/seasons'))
      .map(r => ({
        id: str(r.seriesId),
        name: str(r.label) || str(r.title) || str(r.seriesId),
        upcoming: r.upcoming === true,
      }))
      .filter(r => r.id);
  }
  async episodes(id: string): Promise<DramaEpisode[]> {
    return rows(await this.get('series/' + segment(id) + '/episodes'))
      .filter(e => e.locked !== true && str(e.videoId))
      .map(e => ({
        id: str(e.videoId),
        index: num(e.index),
        title: str(e.title),
      }));
  }
  async qualities(seriesId: string, id: string): Promise<Quality[]> {
    const key = JSON.stringify([seriesId, id]),
      cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < 300000) return cached.options;
    const result = dict(
      await this.get('episodes/' + segment(id) + '/play', { seriesId }),
    );
    const all = rows(result.qualities).filter(q => str(q.url)),
      h264 = all.filter(q => str(q.codec).includes('264'));
    const options = (h264.length ? h264 : all).map(q => ({
      name: str(q.name),
      url: resolveUri(this.baseUrl, str(q.url)),
    }));
    if (!options.length) throw Error('这一集暂时没有可播放的地址');
    if (options.some(o => height(o.name) >= 0))
      options.sort((a, b) => height(b.name) - height(a.name));
    else
      options.sort(
        (a, b) =>
          Number(b.name === result.default) - Number(a.name === result.default),
      );
    this.cache.set(key, { at: Date.now(), options });
    return options;
  }
  async resolve(
    series: string,
    option: PlaybackOption,
    choice = this.choices.get(series),
  ) {
    const options = await this.qualities(series, option.id),
      quality = chooseQuality(options, choice);
    return { ...option, url: quality.url, isHls: /\.m3u8/i.test(quality.url) };
  }
}

/** Store each address/key pair atomically. Hub overrides local until explicitly cleared. */
export class DramaSettings {
  private active?: Config;
  client?: DramaClient;
  local?: Config;
  cloud?: Config;
  private listeners = new Set<() => void>();
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };
  snapshot = () => this.client;
  constructor(
    private secure: SecureStorage,
    private request?: typeof fetch,
  ) {}
  private revision = 0;
  async refresh() {
    const revision = ++this.revision;
    const read = async (key: string) => {
      const raw = await this.secure.get('cineo.huangguo.' + key);
      if (!raw) return;
      const value = dict(JSON.parse(raw));
      return dramaConfig(str(value.baseUrl), str(value.apiKey));
    };
    const [local, cloud] = await Promise.all([read('local'), read('cloud')]);
    if (revision !== this.revision) return;
    this.local = local;
    this.cloud = cloud;
    const config = cloud ?? local;
    if (
      config?.baseUrl !== this.active?.baseUrl ||
      config?.apiKey !== this.active?.apiKey
    ) {
      this.client?.close();
      this.active = config;
      this.client = config ? new DramaClient(config, this.request) : undefined;
    }
    this.listeners.forEach(fn => fn());
  }
  async saveLocal(url: string, key: string) {
    const config = dramaConfig(url, key);
    await this.secure.set('cineo.huangguo.local', JSON.stringify(config));
    await this.refresh();
  }
  async clearLocal() {
    await this.secure.remove('cineo.huangguo.local');
    await this.refresh();
  }
  async applyCloud(value: unknown) {
    if (value === null) await this.secure.remove('cineo.huangguo.cloud');
    else {
      if (!value || typeof value !== 'object' || Array.isArray(value))
        throw Error('Hub 下发的红果配置格式不正确');
      const config = dramaConfig(
        str(dict(value).base_url),
        str(dict(value).api_key),
      );
      await this.secure.set('cineo.huangguo.cloud', JSON.stringify(config));
    }
    await this.refresh();
  }
}

/** Keep expiring URLs out of snapshots. The source episode index can contain gaps. */
export function dramaMedia(
  video: DramaVideo,
  series: string,
  episodes: DramaEpisode[],
  tag = '',
): Media {
  const playbackOptions = episodes.map(e => ({
    sourceId: 'huangguo',
    id: e.id,
    label: (tag ? tag + ' ' : '') + '第 ' + e.index + ' 集',
    url: '',
    quality: '红果短剧',
    isHls: false,
  }));
  return {
    id: 'huangguo:' + series,
    remoteId: series,
    sourceId: 'huangguo',
    sourceName: '红果短剧',
    kind: 'series',
    title: video.title,
    posterUrl: video.cover,
    backdropUrl: video.cover,
    category: '短剧',
    categoryId: '',
    rating: 0,
    year: 0,
    description: '',
    genres: [],
    durationMs: 0,
    playbackOptions,
    episodes: episodes.map(e => ({
      id: e.id,
      title: e.title,
      season: 1,
      number: e.index,
    })),
  };
}
/** TV history can identify a drama episode by its number alone. */
export function dramaResume(media: Media, history: WatchProgress[]) {
  const latest = history
    .filter(p => p.mediaId === media.id)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const matches = (p: WatchProgress, i: number) =>
    media.episodes[i].number === p.episodeNumber ||
    media.episodes[i].id === p.episodeId;
  const complete = (p: WatchProgress) =>
    p.durationMs > 0 && p.positionMs / p.durationMs >= 0.95;
  const watched = latest.length
    ? media.episodes.findIndex((_, i) => matches(latest[0], i))
    : -1;
  const index =
    watched >= 0 && complete(latest[0]) && watched + 1 < media.episodes.length
      ? watched + 1
      : watched;
  const position = (id: string) => {
    const i = media.episodes.findIndex(e => e.id === id),
      p = i >= 0 ? latest.find(row => matches(row, i)) : undefined;
    return p && !complete(p) ? p.positionMs : 0;
  };
  return { watched, index, position };
}
