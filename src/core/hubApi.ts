/** Hub wire protocol. The caller must supply isolated secure credentials; no fallback is provided. */
export interface InputSession {id:string;tv_name?:string;expires_at:number}
export interface HubCredentials {
  hubUrl(): Promise<string | null>;
  token(): Promise<string | null>;
  save(value: {hubUrl:string; deviceId:string; token:string}): Promise<void>;
}
export class HubApiError extends Error {
  constructor(public readonly code: number, message: string, public readonly retryAfterSeconds?: number) { super(message); }
  get revoked(): boolean { return this.code === 40301; }
  get resyncRequired(): boolean { return this.code === 40900; }
}
export function normalizeHubUrl(value: string): string {
  const raw = value.trim();
  let uri: URL;
  try { uri = new URL(raw); } catch { throw new Error('Hub 地址无效'); }
  if (!/^https?:\/\/[^/?#]+/i.test(raw) || !['http:', 'https:'].includes(uri.protocol.toLowerCase()) ||
      !uri.hostname || uri.username || uri.password || raw.includes('?') || raw.includes('#')) {
    throw new Error('Hub 地址无效');
  }
  return uri.toString().replace(/\/+$/, '');
}
function safeMessage(code?: number): string {
  switch (code) {
    case 40001: return 'PIN 无效或已过期';
    case 40301: return '设备已解绑，请重新绑定';
    case 40900: return '需要重新同步云端数据';
    case 42900: case 42901: return 'Hub 请求受限，请稍后重试';
    default: return `Hub 请求失败（${code ?? '未知错误'}）`;
  }
}
const isObject = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);

export class HubApi {
  constructor(private readonly credentials: HubCredentials, private readonly fetcher: typeof fetch = fetch, private readonly timeoutMs = 20000) {}
  async bind(hubUrl: string, pin: string, deviceName: string): Promise<Record<string, unknown>> {
    if (!/^\d{8}$/.test(pin)) throw new Error('PIN 必须为 8 位数字');
    const name = deviceName.trim();
    const data = await this.request('POST', '/device/bind', {baseUrl:hubUrl, authenticated:false,
      body:{pin, device_name:name ? name.substring(0, 64) : 'Cineo Flutter', device_type:'flutter'}});
    if (typeof data.device_id !== 'string' || typeof data.device_token !== 'string') throw new HubApiError(50000, 'Hub 响应格式错误');
    await this.credentials.save({hubUrl:normalizeHubUrl(hubUrl), deviceId:data.device_id, token:data.device_token});
    return data;
  }
  push(items: Record<string, unknown>[], trigger?: string): Promise<Record<string, unknown>> {
    return this.request('POST', '/device/sync/push', {body:{items}, trigger});
  }
  pull(since: number, trigger?: string): Promise<Record<string, unknown>> {
    return this.request('GET', `/device/sync/pull?since=${since}&limit=500`, {trigger});
  }
  rebuild(generation: number, cursor = 0): Promise<Record<string, unknown>> {
    return this.request('POST', '/device/sync/rebuild', {body:{known_generation:generation, cursor, limit:500}});
  }
  /** Existing requests only. A phone cannot initiate a TV session. */
  async inputSessions():Promise<InputSession[]>{
    const {sessions}=await this.request('GET','/device/input-sessions');
    return Array.isArray(sessions)?sessions.filter(row=>row&&typeof row.id==='string'&&row.id&&Number.isFinite(row.expires_at)).map(row=>({id:row.id,tv_name:typeof row.tv_name==='string'?row.tv_name:'',expires_at:row.expires_at})):[];
  }
  submitInput(id:string,text:string){return this.request('POST','/device/input-sessions/'+encodeURIComponent(id)+'/submit',{body:{text}});}
  fillPosters(items:Record<string,unknown>[]){return this.request('POST','/device/sync/posters',{body:{items}});}
  settings(): Promise<Record<string, unknown>> { return this.request('GET', '/device/settings'); }

  private async request(method: string, route: string, options: {baseUrl?:string; authenticated?:boolean; body?:Record<string, unknown>; trigger?:string} = {}): Promise<Record<string, unknown>> {
    const root = options.baseUrl ?? await this.credentials.hubUrl();
    if (!root) throw new HubApiError(40000, '请先设置 Hub 地址');
    const normalized = normalizeHubUrl(root);
    const apiBase = normalized.endsWith('/api/v1') ? normalized : `${normalized}/api/v1`;
    const headers: Record<string, string> = {Accept:'application/json'};
    if (options.trigger != null) headers['X-Sync-Trigger'] = options.trigger;
    if (options.body != null) headers['Content-Type'] = 'application/json; charset=utf-8';
    if (options.authenticated !== false) {
      const token = await this.credentials.token();
      if (!token) throw new HubApiError(40100, '设备尚未绑定');
      headers.Authorization = `Bearer ${token}`;
    }
    const controller = new AbortController();
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const deadline = new Promise<never>((_, reject) => { timer = setTimeout(() => {
        timedOut = true; controller.abort(); reject(new HubApiError(50000, 'Hub 请求超时'));
      }, this.timeoutMs); });
      const responseAndData = (async () => {
        const response = await this.fetcher(`${apiBase}${route}`, {method, headers, signal:controller.signal,
          ...(options.body != null ? {body:JSON.stringify(options.body)} : {})});
        let decoded: unknown;
        try { decoded = await response.json(); } catch { throw new HubApiError(50000, 'Hub 响应格式错误'); }
        if (!isObject(decoded) || decoded.code !== 200) {
          const code = isObject(decoded) && typeof decoded.code === 'number' ? Math.trunc(decoded.code) : undefined;
          const header = response.headers.get('retry-after');
          const rawRetry = header && /^-?\d+$/.test(header.trim()) ? Number(header.trim()) :
            isObject(decoded) && isObject(decoded.data) && typeof decoded.data.retry_after_seconds === 'number' ? Math.trunc(decoded.data.retry_after_seconds) : undefined;
          throw new HubApiError(code ?? response.status * 100, safeMessage(code), rawRetry);
        }
        if (decoded.data == null) return {};
        if (!isObject(decoded.data)) throw new HubApiError(50000, 'Hub 响应格式错误');
        return decoded.data;
      })();
      return await Promise.race([responseAndData, deadline]);
    } catch (error) {
      if (timedOut) throw new HubApiError(50000, 'Hub 请求超时');
      if (error instanceof HubApiError) throw error;
      throw new HubApiError(50000, 'Hub 暂时不可用');
    } finally { if (timer !== undefined) clearTimeout(timer); }
  }
}
