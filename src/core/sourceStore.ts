import type { Source } from './macCms';
import {decodeSitePayload,hubSourceKey,type SyncEnvelope} from './hubSync.ts';
import {compareSqliteText} from './sqliteText.ts';

/** 视频源持久化所需的最小接口；由目标的专用 MMKV 实现。 */
export interface KeyValueStore { getString(key: string): string | undefined; set(key: string, value: string): void }
/** 对应源项目的 MediaSource；敏感凭据不应保存在此记录中。 */
export interface StoredSource extends Source {
  type: 'direct' | 'macCmsApi' | 'jsonApi' | 'demo'; enabled: boolean; isDefault?: boolean;
  isFavorite?: boolean; isAdult?: boolean; lastCheckedAt?: number; lastError?: string;
  lastLatencyMs?: number; externalId?: string; detailUrl?: string; cacheTtlSeconds?: number;
  coverMode?: 'portrait' | 'landscape';
}
const KEY = 'sources.v1';
/** 首次启动自带 360 资源；与配置导入共用 ID，避免重复创建同一站点。 */
export const BUILT_IN_SOURCE:StoredSource={id:'zy360',externalId:'zy360',name:'360资源',type:'macCmsApi',baseUrl:'https://360zy.com/api.php/provide/vod',enabled:true,isDefault:true,isAdult:false};
/** 视频源仓库：将列表作为单次写入提交，避免多个默认源的中间状态。 */
export class SourceStore {
  constructor(private readonly storage: KeyValueStore) {}
  /** 仅在尚未创建来源仓库时初始化；保留用户清空的列表及损坏数据。 */
  ensureBuiltInSource():boolean {
    if(this.storage.getString(KEY)!==undefined){this.list();return false;}
    this.storage.set(KEY,JSON.stringify([BUILT_IN_SOURCE]));return true;
  }
  list(): StoredSource[] {
    const raw = this.storage.getString(KEY);
    if (raw === undefined) return [];
    let value: unknown; try { value = JSON.parse(raw); } catch { throw new Error('视频源数据损坏'); }
    if (!Array.isArray(value)) throw new Error('视频源数据损坏');
    return (value as StoredSource[]).slice().sort((a, b) => compareSqliteText(a.name,b.name,true));
  }
  save(source: StoredSource): void {
    const items = this.list().filter(item => item.id !== source.id).map(item => source.isDefault ? {...item, isDefault:false} : item);
    items.push(source); this.storage.set(KEY, JSON.stringify(items));
  }
  remove(id: string): void { this.storage.set(KEY, JSON.stringify(this.list().filter(item => item.id !== id))); }
  /** 重放远端站点，单次写入；未知类型保留在远端日志但不伪装成可用来源。 */
  applyHubSites(changes:SyncEnvelope[],missing:SyncEnvelope[],sha256:(value:string)=>string):void {
    let sources=this.list();
    for(const item of changes){if(item.entity!=='site')continue;
      if(item.deleted){sources=sources.filter(source=>{try{return hubSourceKey(source.baseUrl,sha256)!==item.key;}catch{return true;}});continue;}
      const payload=item.payload??{},site=decodeSitePayload(item.key,payload),id=`hub-${item.key}`;
      if(!site.isKnownType){sources=sources.filter(source=>source.externalId!==item.key&&source.id!==id);continue;}
      if(typeof payload.api!=='string'||!/^https?:\/\/[^/?#]+/i.test(payload.api))throw new Error('Hub 站点地址无效');
      const type=site.siteType==='json'?'jsonApi':site.siteType==='direct'?'direct':'macCmsApi';
      const source:StoredSource={id,name:typeof payload.name==='string'?payload.name:'Hub 站点',baseUrl:payload.api,type,enabled:payload.enabled!==false,externalId:item.key,isAdult:payload.is_adult===true,isDefault:payload.is_default===true,coverMode:payload.cover_mode==='landscape'?'landscape':'portrait',...(typeof payload.detail_url==='string'?{detailUrl:payload.detail_url}:{}),...(typeof payload.cache_ttl_seconds==='number'&&Number.isFinite(payload.cache_ttl_seconds)?{cacheTtlSeconds:payload.cache_ttl_seconds}:{})};
      sources=sources.filter(value=>value.id!==id);sources.push(source);
    }
    for(const item of missing)if(item.entity==='site')sources=sources.filter(source=>source.id!==`hub-${item.key}`);
    this.storage.set(KEY,JSON.stringify(sources));
  }

  defaultSource(includeAdult=false): StoredSource | undefined { return this.list().find(item => item.enabled && item.isDefault && (includeAdult||!item.isAdult)); }
  setDefault(id: string,includeAdult=false): void {
    const items = this.list(), source = items.find(item => item.id === id);
    if (!source) throw new Error('未找到视频源');
    if (!source.enabled || source.isAdult&&!includeAdult || !['macCmsApi','jsonApi'].includes(source.type)) throw new Error('仅可将已启用且可见的 API 视频源设为默认');
    this.storage.set(KEY, JSON.stringify(items.map(item => ({...item, isDefault:item.id === id}))));
  }
}
