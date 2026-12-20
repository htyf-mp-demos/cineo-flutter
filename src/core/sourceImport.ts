import type { Source } from './macCms';

/** 从 api_site 导入的来源；禁止未经确认而导入 HTTP 或成人站。 */
export interface ImportedSource extends Source { type: 'macCmsApi'; externalId: string; enabled: boolean; isAdult: boolean; detailUrl?: string; cacheTtlSeconds?: number }
export interface ImportIssue { sourceKey?: string; message: string }
export interface ImportResult { sources: ImportedSource[]; issues: ImportIssue[] }
const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const nonempty = (v: unknown): string | undefined => typeof v === 'string' && v.trim() ? v.trim() : undefined;
function allowedUrl(value: string, allowHttp: boolean): boolean { try { const url = new URL(value); return !!url.hostname && (url.protocol === 'https:' || (allowHttp && url.protocol === 'http:')); } catch { return false; } }
/** 只校验本地 JSON，不连接第三方地址；错误逐条报告并保留有效来源。 */
export function parseSourceConfig(raw: string, options: { includeAdult?: boolean; allowInsecureHttp?: boolean } = {}): ImportResult {
  const sources: ImportedSource[] = [], issues: ImportIssue[] = [];
  let root: unknown; try { root = JSON.parse(raw); } catch (e) { return { sources, issues: [{ message: `JSON 格式无效：${e instanceof Error ? e.message : String(e)}` }] }; }
  if (!isObject(root)) return { sources, issues: [{message:'配置根节点必须是对象。'}] };
  if (!isObject(root.api_site)) return { sources, issues: [{message:'配置必须包含对象类型的 api_site 字段。'}] };
  let cacheTtlSeconds: number | undefined;
  if (root.cache_time != null) { if (Number.isInteger(root.cache_time) && (root.cache_time as number) > 0) cacheTtlSeconds = root.cache_time as number; else issues.push({ message:'cache_time 必须是正整数；已忽略该缓存时间。' }); }
  for (const [key, item] of Object.entries(root.api_site)) {
    const issue = (message: string) => issues.push({ sourceKey:key, message });
    if (!key.trim()) { issues.push({message:'资源站键名必须是非空字符串。'}); continue; }
    if (!isObject(item)) { issue('资源站配置必须是对象。'); continue; }
    const api = nonempty(item.api), name = nonempty(item.name);
    if (!api) { issue('api 必须是非空字符串。'); continue; }
    if (!name) { issue('name 必须是非空字符串。'); continue; }
    if (!allowedUrl(api, true)) { issue('api 必须是包含主机名的 http 或 https URL。'); continue; }
    if (!allowedUrl(api, !!options.allowInsecureHttp)) { issue('默认跳过非 HTTPS 资源站；确认授权后可选择允许 HTTP。'); continue; }
    if (item.is_adult != null && typeof item.is_adult !== 'boolean') { issue('is_adult 必须是布尔值。'); continue; }
    const isAdult = item.is_adult === true;
    if (isAdult && options.includeAdult === false) { issue('已跳过成人资源站。'); continue; }
    let detailUrl: string | undefined;
    if (item.detail != null) {
      detailUrl = nonempty(item.detail);
      if (!detailUrl) { issue('detail 必须是非空字符串（如果提供）。'); continue; }
      if (!allowedUrl(detailUrl, !!options.allowInsecureHttp)) { issue('detail 必须是允许的 http 或 https URL。'); continue; }
    }
    sources.push({ id:key, externalId:key, name, baseUrl:api, type:'macCmsApi', enabled:true, isAdult, ...(detailUrl ? { detailUrl } : {}), ...(cacheTtlSeconds ? { cacheTtlSeconds } : {}) });
  }
  return {sources, issues};
}
