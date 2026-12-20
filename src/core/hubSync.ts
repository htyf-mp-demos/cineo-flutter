/** Pure Hub synchronization contracts. */
export interface SyncEnvelope {
  entity: string;
  key: string;
  updatedAt: number;
  deleted: boolean;
  payload: Record<string, unknown> | null;
  deviceId: string;
}

export function envelopeFromJson(json: Record<string, unknown>): SyncEnvelope {
  if (typeof json.entity !== 'string' || typeof json.key !== 'string' ||
      typeof json.updated_at !== 'number' || !Number.isFinite(json.updated_at) ||
      typeof json.deleted !== 'boolean' ||
      (json.payload != null && (typeof json.payload !== 'object' || Array.isArray(json.payload))) ||
      (json.device_id != null && typeof json.device_id !== 'string')) {
    throw new Error('Hub 响应格式错误');
  }
  return {entity: json.entity, key: json.key, updatedAt: Math.trunc(json.updated_at),
    deleted: json.deleted, payload: (json.payload ?? null) as Record<string, unknown> | null,
    deviceId: (json.device_id ?? '') as string};
}

/** device_id is assigned by Hub and is deliberately omitted from push records. */
export function envelopeToJson(item: SyncEnvelope): Record<string, unknown> {
  return {entity:item.entity, key:item.key, updated_at:item.updatedAt, deleted:item.deleted, payload:item.payload};
}

export const progressPushIntervals = [5, 10, 15, 30, 60] as const;
export function normalizeProgressPushInterval(seconds: number | null | undefined): number {
  return progressPushIntervals.some(item => item === seconds) ? seconds! : 10;
}
export function shouldPushProgress(lastValue: number | null, currentValue: number, elapsedMs: number, intervalSeconds: number): boolean {
  return lastValue !== null && lastValue !== currentValue && elapsedMs >= normalizeProgressPushInterval(intervalSeconds) * 1000;
}
export function coalesceFavoriteChanges(changes: Iterable<readonly [string, boolean]>): Map<string, boolean> {
  return new Map(changes);
}
export function canPushOutbox(rebuiltThisSync: boolean, resyncPending: boolean): boolean {
  return !rebuiltThisSync && !resyncPending;
}
export function compareSyncEnvelope(left: SyncEnvelope, right: SyncEnvelope): number {
  return Math.sign(left.updatedAt - right.updatedAt) || Number(left.deleted) - Number(right.deleted) ||
    (left.deviceId < right.deviceId ? -1 : left.deviceId > right.deviceId ? 1 : 0);
}
export function coalesceOutbox(existing: Iterable<SyncEnvelope>, incoming: SyncEnvelope): SyncEnvelope[] {
  return [...existing].filter(item => item.entity !== incoming.entity || item.key !== incoming.key).concat(incoming);
}
export function retryDelaySeconds(attempt: number, retryAfterSeconds?: number | null): number {
  const exponent = Math.min(16, Math.max(0, Math.trunc(attempt)));
  const backoff = Math.min(300, Math.max(1, 2 ** exponent));
  return retryAfterSeconds == null ? backoff : Math.min(86400, Math.max(backoff, retryAfterSeconds));
}

/** Preserve the raw escaped path/query: different byte representations have distinct Hub keys. */
export function canonicalHubSourceUrl(rawUrl: string): string {
  const raw = rawUrl.trim();
  let uri: URL;
  try { uri = new URL(raw); } catch { throw new Error('Invalid source URL'); }
  const scheme = uri.protocol.replace(/:$/, '').toLowerCase();
  if (!['http', 'https'].includes(scheme) || !uri.hostname || !/^[a-z][a-z\d+.-]*:\/\/[^/?#]+/i.test(raw)) {
    throw new Error('Invalid source URL');
  }
  let host = uri.hostname.toLowerCase();
  if (host.includes(':') && !host.startsWith('[')) host = `[${host}]`;
  const port = uri.port && !((scheme === 'http' && uri.port === '80') || (scheme === 'https' && uri.port === '443')) ? `:${uri.port}` : '';
  const authorityStart = raw.indexOf('://') + 3;
  const relativeSuffixStart = raw.slice(authorityStart).search(/[/?#]/);
  let suffix = relativeSuffixStart < 0 ? '' : raw.slice(authorityStart + relativeSuffixStart);
  const fragmentIndex = suffix.indexOf('#');
  if (fragmentIndex >= 0) suffix = suffix.slice(0, fragmentIndex);
  const queryIndex = suffix.indexOf('?');
  const rawPath = queryIndex < 0 ? suffix : suffix.slice(0, queryIndex);
  const rawQuery = queryIndex < 0 ? '' : suffix.slice(queryIndex + 1);
  const output: string[] = [];
  for (const segment of rawPath.split('/')) {
    if (segment === '.') continue;
    if (segment === '..') { if (output.length) output.pop(); continue; }
    output.push(segment);
  }
  let path = output.join('/');
  if (rawPath.startsWith('/') && !path.startsWith('/')) path = '/' + path;
  if (rawPath.endsWith('/.') || rawPath.endsWith('/..')) path += '/';
  path = path.replace(/\/+$/, '');
  const items = rawQuery.split('&').filter(Boolean).sort();
  return `${scheme}://${host}${port}${path}${items.length ? '?' + items.join('&') : ''}`;
}
export function hubSourceKey(rawUrl: string, sha256: (value: string) => string): string {
  return sha256(canonicalHubSourceUrl(rawUrl));
}
/** Java/Android compatible URI encoding: unlike encodeURIComponent, '~' is escaped. */
export function syncEncode(value: string): string {
  const normalized = Array.from(value, character => {
    const point = character.codePointAt(0)!;
    return point >= 0xD800 && point <= 0xDFFF ? '\uFFFD' : character;
  }).join('');
  return encodeURIComponent(normalized).replace(/[!'()~]/g, character => '%' + character.charCodeAt(0).toString(16).toUpperCase());
}
export function hubMediaKey(sourceKey: string, vodId: string, lineName?: string | null, episodeIndex?: number | null): string {
  const parts = [sourceKey, vodId];
  if (lineName != null && episodeIndex != null) parts.push(lineName, String(episodeIndex));
  return parts.map(syncEncode).join(':');
}

/** Serialize a site without local-only status, favorites or local identifiers. */
export function siteEnvelope(source: import('./sourceStore').StoredSource, updatedAt: number, sha256: (value: string) => string): SyncEnvelope | null {
  if (source.type === 'demo') return null;
  const siteType = source.type === 'macCmsApi' ? 'maccms' : source.type === 'jsonApi' ? 'json' : 'direct';
  return {entity:'site', key:hubSourceKey(source.baseUrl, sha256), updatedAt, deleted:false, deviceId:'', payload:{
    name:source.name, api:source.baseUrl, detail_url:source.detailUrl ?? null, enabled:source.enabled,
    is_adult:source.isAdult ?? false, is_default:source.isDefault ?? false, site_type:siteType,
    cover_mode:source.coverMode === 'landscape' ? 'landscape' : 'portrait', cache_ttl_seconds:source.cacheTtlSeconds ?? null,
  }};
}
export function decodeSitePayload(key: string, payload: Record<string, unknown>): {key:string; rawPayload:Readonly<Record<string, unknown>>; siteType:string; isKnownType:boolean} {
  const siteType = payload.site_type == null ? 'maccms' : payload.site_type;
  if (typeof siteType !== 'string') throw new Error('Hub 响应格式错误');
  return {key, rawPayload:Object.freeze({...payload}), siteType, isKnownType:['maccms','json','direct'].includes(siteType)};
}
