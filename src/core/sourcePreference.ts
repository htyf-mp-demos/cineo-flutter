import type {Media} from './macCms';
import type {KeyValueStore} from './sourceStore';
/** 偏好仅记录来源与远端 ID，不持久化播放 URL 或令牌。 */
export interface SourcePreference {sourceId:string;remoteId:string}
/** 使用媒体类型与规范化名称匹配来源偏好。 */
export function preferenceKey(media:Media):string {return `${media.kind}:${media.title.toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'')}`;}
const KEY='source-preferences.v1';
/** 用户选择的同名媒体来源。 */
export class SourcePreferenceStore {
 constructor(private readonly storage:KeyValueStore){}
 private read():Record<string,SourcePreference> {const raw=this.storage.getString(KEY);if(raw===undefined)return {};try{const value:unknown=JSON.parse(raw);if(value&&typeof value==='object'&&!Array.isArray(value))return value as Record<string,SourcePreference>;}catch{/* 损坏的偏好不应破坏浏览。 */}return {};}
 get(media:Media):SourcePreference|undefined{return this.read()[preferenceKey(media)];}
 save(media:Media,selected:Media):void {if(!selected.sourceId?.trim()||!selected.remoteId?.trim())return;const values=this.read();values[preferenceKey(media)]={sourceId:selected.sourceId,remoteId:selected.remoteId};this.storage.set(KEY,JSON.stringify(values));}
}
