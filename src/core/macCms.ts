/** MacCMS 数据边界：字段和请求语义对应源项目的 mac_cms_client.dart。 */
export interface Source { id: string; name: string; baseUrl: string }
export interface PlaybackOption { id: string; sourceId: string; label: string; url: string; quality: string; isHls: boolean }
export interface Episode { id: string; title: string; season: number; number: number; playbackOption?: PlaybackOption }
export interface Media {
  id: string; sourceId: string; sourceName: string; remoteId: string; title: string;
  description: string; year: number; kind: 'movie' | 'series'; posterUrl: string;
  backdropUrl: string; genres: string[]; rating: number; durationMs: number;
  coverStatus?:string; coverStatusKnown?:boolean; category: string; categoryId: string; playbackOptions: PlaybackOption[]; episodes: Episode[];
}
export interface MediaPage { items: Media[]; page: number; pageCount: number; limit: number; total: number; hasMore: boolean }
export interface Category { id: string; name: string; parentId?: string }
type Dict = Record<string, unknown>;
const object = (value: unknown): value is Dict => value !== null && typeof value === 'object' && !Array.isArray(value);
const str = (value: unknown) => value == null ? '' : String(value).trim();
const int = (value: unknown): number | undefined => /^[-+]?\d+$/.test(str(value)) ? Number.parseInt(str(value), 10) : undefined;
import {resolveUri} from './uri.ts';

/** 将源提供的 HTML 转成纯文本；不执行内容。 */
export function formatDescription(value: string): string {
  const entities: Record<string, string> = { amp: '&', apos: "'", gt: '>', lt: '<', nbsp: ' ', quot: '"', ndash: '–', mdash: '—', hellip: '…', middot: '·', copy: '©', reg: '®', trade: '™' };
  return stripDescriptionMarkup(value)
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]+);?/gi, (match, raw: string) => {
      if (raw[0] !== '#') return entities[raw.toLowerCase()] ?? match;
      const n = raw[1].toLowerCase() === 'x' ? parseInt(raw.slice(2), 16) : parseInt(raw.slice(1), 10);
      return n >= 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : match;
    }).replace(/\r\n?/g, '\n').split('\n').map(s => s.replace(/[\t ]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
/** 未闭合注释和脚本按单向扫描处理，避免反复回溯阻塞首页。 */
function stripDescriptionMarkup(value:string):string {
 const comments:string[]=[];let position=0;
 while(position<value.length){const start=value.indexOf('<!--',position);if(start<0){comments.push(value.slice(position));break;}const end=value.indexOf('-->',start+4);if(end<0){comments.push(value.slice(position));break;}comments.push(value.slice(position,start));position=end+3;}
 const input=comments.join(''),lastEnd=input.lastIndexOf('>');if(lastEnd<0)return input;
 const prefix=input.slice(0,lastEnd+1),suffix=input.slice(lastEnd+1);
 const closures:{script:Array<{start:number;end:number}>;style:Array<{start:number;end:number}>}={script:[],style:[]};
 const closing=/<\s*\/\s*(script|style)\s*>/gi;let match:RegExpExecArray|null;
 while((match=closing.exec(prefix)))closures[match[1].toLowerCase() as 'script'|'style'].push({start:match.index,end:closing.lastIndex});
 const opening=/<\s*(script|style)(?:\s[^>]*)?>/gi,cursor={script:0,style:0},parts:string[]=[];position=0;
 while((match=opening.exec(prefix))){const type=match[1].toLowerCase() as 'script'|'style',list=closures[type];while(cursor[type]<list.length&&list[cursor[type]].start<opening.lastIndex)cursor[type]++;const close=list[cursor[type]];if(close){parts.push(prefix.slice(position,match.index));position=close.end;opening.lastIndex=position;}}
 parts.push(prefix.slice(position));
 // 每一步都可能移除最后一个 >，因此后续替换需重新排除未闭合的尾部。
 const replaceClosed=(text:string,pattern:RegExp,replacement:string)=>{const end=text.lastIndexOf('>');return end<0?text:text.slice(0,end+1).replace(pattern,replacement)+text.slice(end+1);};
 let text=parts.join('')+suffix;
 text=replaceClosed(text,/<\s*\/?\s*(?:p|div|section|article|header|footer|li|h[1-6]|tr)\b[^>]*>/gi,'\n');
 text=replaceClosed(text,/<\s*br\s*\/?\s*>/gi,'\n');
 return replaceClosed(text,/<[^>]*>/g,' ');
}
function listOf(payload: Dict): unknown[] {
  for (const value of [payload.list, payload.data]) {
    if (Array.isArray(value)) return value;
    if (object(value) && Array.isArray(value.list)) return value.list;
  }
  return [];
}
function paginationInt(value: unknown): number | undefined { return typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : int(value); }
function paginationField(payload: Dict, key: string): number | undefined { return paginationInt(payload[key]) ?? (object(payload.data) ? paginationInt(payload.data[key]) : undefined); }
/** 解码一个 MacCMS 影片，详情请求才带线路及剧集。 */
function coverStatus(raw:Dict):string {
 const remarks=str(raw.vod_remarks),complete=str(raw.vod_isend)==='1';
 const total=int(raw.vod_total)??0,serial=int(raw.vod_serial)??0;
 if(/^(?:已)?完[结結]$/.test(remarks)){
   const count=total>0?total:serial;
   return count>0?count+'集 · 已完结':remarks;
 }
 if(/\d+\s*[集话期]|完结|完結|更新|连载|連載/.test(remarks))
   return complete&&!/完结|完結|更新|连载|連載/.test(remarks)?remarks+' · 完结':remarks;
 if(serial>0)return complete?serial+'集 · 完结':'更新至'+serial+'集';
 if(total>0)return '共'+total+'集'+(complete?' · 完结':'');
 return complete?'完结':'';
}

export function parseMedia(raw: Dict, source: Source, includePlayback = false): Media | null {
  const remoteId = str(raw.vod_id), title = str(raw.vod_name);
  if (!remoteId || !title) return null;
  const category = str(raw.type_name) || str(raw.vod_class);
  const image = ['vod_pic', 'vod_pic_thumb', 'vod_pic_slide', 'vod_img', 'vod_pic_screenshot'].map(k => str(raw[k])).find(Boolean) || '';
  const posterUrl = image ? resolveUri(source.baseUrl, image) : '';
  const playbackOptions: PlaybackOption[] = [], episodes: Episode[] = [];
  if (includePlayback) {
    const names = str(raw.vod_play_from).split('$$$');
    str(raw.vod_play_url).split('$$$').forEach((group, groupIndex) => {
      const quality = names[groupIndex]?.trim() || `播放源 ${groupIndex + 1}`;
      group.split('#').forEach((entry, episodeIndex) => {
        entry = entry.trim(); if (!entry) return;
        const i = entry.indexOf('$');
        const label = (i < 0 ? entry : entry.slice(0, i)).trim();
        const address = (i < 0 ? entry : entry.slice(i + 1)).trim(); if (!address) return;
        const option: PlaybackOption = { id: `${source.id}:${remoteId}:${groupIndex}:${episodeIndex}`, sourceId: source.id, label: `${quality} · ${label || '播放'}`, url: resolveUri(source.baseUrl, address), quality, isHls: address.toLowerCase().includes('.m3u8') };
        playbackOptions.push(option); episodes.push({ id: option.id, title: label || `第${episodeIndex + 1}集`, season: 1, number: episodeIndex + 1, playbackOption: option });
      });
    });
  }
  return { id: `${source.id}:${remoteId}`, sourceId: source.id, sourceName: source.name, remoteId, title, description: formatDescription(str(raw.vod_content)), year: int(raw.vod_year) ?? 0, kind: /剧|番|动漫|动画|综艺/i.test(category) ? 'series' : 'movie', posterUrl, backdropUrl: posterUrl, genres: category.split(/[,/， ]+/).filter(Boolean), coverStatus: coverStatus(raw), coverStatusKnown: ["vod_remarks","vod_serial","vod_total","vod_isend"].some(k=>Object.hasOwn(raw,k)), rating: Number(str(raw.vod_score)) || 0, durationMs: 45 * 60 * 1000, category, categoryId: str(raw.type_id), playbackOptions, episodes };
}
/** 根据源项目的回退规则解码分页、去除缺少 ID 或标题的条目。 */
export function parsePage(payload: unknown, source: Source, requestedPage = 1, details = false): MediaPage {
  if (!object(payload)) throw new Error('站点响应格式不正确');
  requestedPage = Math.max(1, requestedPage);
  const items = listOf(payload).filter(object).map(x => parseMedia(x, source, details)).filter((x): x is Media => x !== null);
  const responsePage = paginationField(payload, 'page') ?? requestedPage;
  const page = responsePage > 0 ? responsePage : requestedPage;
  const rawLimit = paginationField(payload, 'limit') ?? items.length, rawTotal = paginationField(payload, 'total') ?? items.length;
  const limit = rawLimit >= 0 ? rawLimit : items.length, total = rawTotal >= 0 ? rawTotal : items.length;
  const explicit = paginationField(payload, 'pagecount') ?? 0;
  const pageCount = Math.max(page, explicit > 0 ? explicit : limit > 0 && total > 0 ? Math.ceil(total / limit) : page);
  return { items, page, pageCount, limit, total, hasMore: page < pageCount };
}
/** 递归解析常见分类容器，保留首个 ID 并转换根节点的 0 父级。 */
export function parseCategories(payload: unknown): Category[] {
  if (!object(payload)) throw new Error('站点分类响应格式不正确');
  const data = object(payload.data) ? payload.data : {};
  const candidates = [payload.class, payload.types, payload.categories, payload.data, data.class, data.types, data.categories, data.list];
  const output: Category[] = [], seen = new Set<string>();
  const visit = (value: unknown) => {
    if (typeof value === 'string') { try { visit(JSON.parse(value)); } catch { /* 状态字符串不是分类。 */ } return; }
    if (Array.isArray(value)) { value.forEach(visit); return; }
    if (!object(value)) return;
    const id = str(value.type_id ?? value.typeId ?? value.id ?? value.value), name = str(value.type_name ?? value.typeName ?? value.name ?? value.label);
    const hasId = 'type_id' in value || 'typeId' in value || 'id' in value;
    const hasName = 'type_name' in value || 'typeName' in value || 'name' in value || 'label' in value;
    if (hasId && hasName) { if (id && name && !seen.has(id)) { const parent = str(value.type_pid ?? value.typePid ?? value.parent_id ?? value.parentId); seen.add(id); output.push({ id, name, ...(parent && parent !== '0' ? { parentId: parent } : {}) }); } return; }
    Object.values(value).forEach(visit);
  };
  candidates.forEach(visit); return output;
}

/** 用户指定的 MacCMS 源。网络失败或超时重试一次，HTTP 和 JSON 错误直接返回。 */
export class MacCmsClient {
  constructor(private readonly fetcher: typeof fetch = fetch, private readonly timeoutMs = 10000, private readonly retryDelayMs = 250) {}
  private async get(source: Source, params: Record<string, string>): Promise<unknown> {
    let url: URL; try { url = new URL(source.baseUrl.trim()); if (!['http:', 'https:'].includes(url.protocol)) throw new Error(); } catch { throw new Error('视频源地址不是有效的 HTTP(S) API'); }
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController(); let timer: ReturnType<typeof setTimeout> | undefined;
      let body: string | undefined;
      try {
        const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => {reject(new Error('请求超时')); controller.abort();}, this.timeoutMs); });
        // 响应头和响应体都要受同一超时约束；即使宿主没有及时中止流也能退出等待。
        const request = (async () => {
          const response = await this.fetcher(url.toString(), { signal: controller.signal, headers: { Accept: 'application/json', 'Accept-Encoding': 'identity', 'Cache-Control': 'no-cache', Pragma: 'no-cache' } });
          if (!response.ok) throw new HttpStatusError(response.status);
          return response.text();
        })();
        body = await Promise.race([request, deadline]);
      }
      catch (error) { if (error instanceof HttpStatusError || attempt === 1) throw error; }
      finally { if (timer !== undefined) clearTimeout(timer); }
      if (body === undefined) { await new Promise<void>(r => setTimeout(r, this.retryDelayMs)); continue; }
      try { return JSON.parse(body); } catch { throw new Error('站点返回的不是有效 JSON'); }
    }
    throw new Error('无法请求视频源');
  }
  /** 按关键词、分类和页码获取内容；保留源站 URL 的已有查询参数。 */
  async listPage(source: Source, options: { query?: string; category?: string; page?: number } = {}): Promise<MediaPage> {
    const page = Math.max(1, options.page ?? 1), params: Record<string, string> = { ac: 'videolist', pg: String(page), _: String(Date.now() * 1000) };
    if (options.query?.trim()) params.wd = options.query.trim(); if (options.category?.trim()) params.t = options.category.trim();
    return parsePage(await this.get(source, params), source, page);
  }
  /** 加载影片详情和线路，不存在时返回 null。 */
  async detail(source: Source, id: string): Promise<Media | null> { return parsePage(await this.get(source, { ac: 'detail', ids: id }), source, 1, true).items[0] ?? null; }
  /** 读取分类；list 不包含分类时尝试可选 class 接口。 */
  async categories(source: Source): Promise<Category[]> { const categories = parseCategories(await this.get(source, { ac: 'list' })); if (categories.length) return categories; try { return parseCategories(await this.get(source, { ac: 'class' })); } catch { return []; } }
  /** 测试站点连接，不向调用方抛出网络错误。 */
  async probe(source: Source): Promise<{ isReachable: boolean; latencyMs: number; error?: string }> { const start = Date.now(); try { await this.get(source, { ac: 'list', pg: '1' }); return { isReachable: true, latencyMs: Date.now() - start }; } catch (error) { return { isReachable: false, latencyMs: Date.now() - start, error: error instanceof Error ? error.message : String(error) }; } }
}

class HttpStatusError extends Error {
  constructor(status: number) { super(`站点返回 HTTP ${status}`); }
}
