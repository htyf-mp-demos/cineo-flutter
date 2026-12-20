import {encodeUriText,resolveUri} from './uri.ts';
/** 与源下载器一致，以微秒保存每个分片时长。 */
export interface HlsSegment {index:number;uri:string;durationUs:number;title:string}
export interface HlsPlaylist {uri:string;segments:HlsSegment[];targetDurationMs:number}
/** 将相对资源解析到播放列表；缺省 query 时保留源列表签名参数。 */
export function resolveHlsReference(base:string,reference:string):string {
 let resolved=resolveUri(base,reference);
 // MacCMS 保留绝对地址原文，但 Flutter 的 HLS Uri.resolve 会编码绝对分片的路径及查询。
 // 保留 authority 和已有百分号转义，避免改写签名或对其二次编码。
 const absolute=/^([a-z][a-z\d+.-]*:\/\/[^/?#]*)(.*)$/i.exec(resolved);
 if(absolute)resolved=absolute[1]+encodeUriText(absolute[2]);
 const baseQuery=/\?([^#]*)/.exec(base)?.[1];
 if(baseQuery&&!/^[a-z][a-z\d+.-]*:/i.test(reference)&&!reference.includes('?')&&!resolved.split('#')[0].includes('?')){const query=encodeUriText(baseQuery),i=resolved.indexOf('#');resolved=i<0?`${resolved}?${query}`:`${resolved.slice(0,i)}?${query}${resolved.slice(i)}`;}
 return resolved;
}
function linesOf(content:string):string[]{return content.split(/\r\n|\r|\n/);}
/** Dart double.tryParse 接受十进制及指数形式，但不接受 JavaScript 的进制前缀。 */
function decimalDuration(value:string):number {
 const text=value.trim();
 return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?Number(text):NaN;
}
function validate(content:string,uri:string):string[]{if(!/^[a-z][a-z\d+.-]*:\/\/[^/?#]+/i.test(uri))throw new Error('Playlist URI must be absolute');const lines=linesOf(content);if(!lines.length||lines[0].trim()!=='#EXTM3U')throw new Error('Missing #EXTM3U header');return lines;}
/** 按原版规则拒绝带单位的码率并识别十六进制。 */
function variantBandwidth(value:string):number {
 const text=value.replace(/"/g,'');
 if(!/^[+-]?(?:\d+|0x[\da-f]+)$/i.test(text))return 0;
 const parsed=Number.parseInt(text,/^[+-]?0x/i.test(text)?16:10);
 return Number.isFinite(parsed)?parsed:0;
}
/** 解析 VOD 播放列表；加密、初始化映射、字节范围与直播按源行为拒绝。 */
export function parseMediaPlaylist(content:string,uri:string):HlsPlaylist {
 const lines=validate(content,uri);if(!lines.includes('#EXT-X-ENDLIST'))throw new Error('Live or incomplete playlists are unsupported');
 let target=0,duration=0,title='',pending=false;const segments:HlsSegment[]=[];
 for(const raw of lines.slice(1)){const line=raw.trim();if(!line)continue;
  if(line.startsWith('#EXT-X-TARGETDURATION:')){target=decimalDuration(line.slice(22));if(!Number.isFinite(target)||target<=0)throw new Error('Invalid target duration');}
  else if(line.startsWith('#EXT-X-KEY:')){if(line.includes('METHOD=AES-128')||!line.includes('METHOD=NONE'))throw new Error('Encrypted HLS is unsupported');}
  else if(line.startsWith('#EXT-X-BYTERANGE:')||line.startsWith('#EXT-X-MAP:'))throw new Error('Byte ranges or initialization maps are unsupported');
  else if(line.startsWith('#EXTINF:')){const value=line.slice(8),comma=value.indexOf(',');duration=decimalDuration(comma<0?value:value.slice(0,comma));if(!Number.isFinite(duration)||duration<=0)throw new Error('Invalid segment duration');title=comma<0?'':value.slice(comma+1);pending=true;}
  else if(!line.startsWith('#')){if(!pending)throw new Error('Segment missing EXTINF');segments.push({index:segments.length,uri:resolveHlsReference(uri,line),durationUs:Math.round(duration*1000000),title});pending=false;}
 }
 if(pending||!segments.length||target<=0)throw new Error('Malformed or incomplete media playlist');
 return {uri,segments,targetDurationMs:Math.round(target*1000)};
}
/** 选择最高 BANDWIDTH，限制循环或过深的主列表，避免任务永久占用队列。 */
export async function parsePlaylist(content:string,uri:string,fetchText:(url:string)=>Promise<string>):Promise<HlsPlaylist>{
 const visited=new Set<string>();let currentContent=content,currentUri=uri;
 for(let depth=0;depth<12;depth++){
  if(visited.has(currentUri))throw new Error('HLS 主播放列表存在循环');visited.add(currentUri);
  const lines=validate(currentContent,currentUri);if(!lines.some(line=>line.startsWith('#EXT-X-STREAM-INF:')))return parseMediaPlaylist(currentContent,currentUri);
  const variants:{uri:string;bandwidth:number}[]=[];
  for(let i=1;i<lines.length;i++){const line=lines[i].trim();if(!line.startsWith('#EXT-X-STREAM-INF:'))continue;const match=/(?:^|,)BANDWIDTH=([^,]+)/.exec(line.slice(18));if(!match)throw new Error('Variant missing BANDWIDTH');const next=lines.slice(i+1).map(x=>x.trim()).find(Boolean);if(!next||next.startsWith('#'))throw new Error('Variant missing URI');variants.push({uri:resolveHlsReference(currentUri,next),bandwidth:variantBandwidth(match[1])});}
  if(!variants.length)throw new Error('Master playlist has no variants');variants.sort((a,b)=>b.bandwidth-a.bandwidth);const selected=variants[0].uri;if(visited.has(selected))throw new Error('HLS 主播放列表存在循环');if(depth===11)throw new Error('HLS 主播放列表层级过深');currentContent=await fetchText(selected);currentUri=selected;
 }
 throw new Error('HLS 主播放列表层级过深');
}
