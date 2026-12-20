import type {KeyValueStore} from './sourceStore';
/** HLS 过滤代理配置；同一时间最多一个启用。 */
export interface FilterConfig {id:string;name:string;template:string;enabled:boolean}
export const FILTER_PLACEHOLDER='${YOUR_M3U8_URL}';
/** 与原应用新增配置时的默认模板一致；仅填入表单，不主动发起请求。 */
export const DEFAULT_FILTER_TEMPLATE=`https://m3u8-filter-api.benson.in.net/api/proxy?rule=auto_full&url=${FILTER_PLACEHOLDER}`;
/** 检查 HTTP(S) 代理及必需占位符，不对来源地址编码。 */
export function isValidFilter(template:string):boolean {if(!template.trim().includes(FILTER_PLACEHOLDER))return false;try{const url=new URL(template.trim().split(FILTER_PLACEHOLDER).join('https://example.com/video.m3u8'));return ['http:','https:'].includes(url.protocol)&&!!url.hostname;}catch{return false;}}
/** 代理服务要求原始 URL；过滤失败时可按源逻辑回退至原始地址。 */
export function filterUrl(template:string,url:string):string {return isValidFilter(template)?template.trim().split(FILTER_PLACEHOLDER).join(url):url;}
const KEY='m3u8_filter_configs';
/** 过滤规则持久化；单次写入保证仅有一个启用项。 */
export class FilterStore {
 constructor(private readonly storage:KeyValueStore){}
 list():FilterConfig[]{const raw=this.storage.getString(KEY);if(raw===undefined)return [];let decoded:unknown;try{decoded=JSON.parse(raw);}catch{return [];}if(!Array.isArray(decoded))return [];let found=false;return decoded.filter((x):x is FilterConfig=>x&&typeof x.id==='string'&&!!x.id.trim()&&typeof x.name==='string'&&!!x.name.trim()&&typeof x.template==='string'&&isValidFilter(x.template)).map(x=>{const enabled=x.enabled===true&&!found;if(enabled)found=true;return {...x,enabled};});}
 active():FilterConfig|undefined{return this.list().find(x=>x.enabled);}
 save(config:FilterConfig):void {if(!config.name.trim())throw new Error('请输入配置名称');if(!isValidFilter(config.template))throw new Error(`请输入包含 ${FILTER_PLACEHOLDER} 的有效代理地址`);let list=this.list();const i=list.findIndex(x=>x.id===config.id);const normalized={...config,name:config.name.trim(),template:config.template.trim()};if(config.enabled)list=list.map(x=>({...x,enabled:false}));if(i<0)list.push(normalized);else list[i]=normalized;this.storage.set(KEY,JSON.stringify(list));}
 setEnabled(id:string,enabled:boolean):void{const list=this.list();if(!list.some(x=>x.id===id))return;this.storage.set(KEY,JSON.stringify(list.map(x=>({...x,enabled:enabled&&x.id===id}))));}
 remove(id:string):void{this.storage.set(KEY,JSON.stringify(this.list().filter(x=>x.id!==id)));}
}
