import * as RNFS from '@dr.pogodin/react-native-fs';
import QuickCrypto from 'react-native-quick-crypto';
import {AppState,Platform} from 'react-native';
import type {DownloadIO,DownloadTask} from '../core/downloadManager';
import type {HlsPlaylist} from '../core/hlsPlaylist';
const root=`${RNFS.DocumentDirectoryPath}/__htyf_cineo_cache__`;
const agent='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const safeId=(id:string)=>{if(!/^[a-f0-9]{32}$/.test(id))throw new Error('无效下载任务 ID');return id;};
const dir=(id:string)=>`${root}/${safeId(id)}`;
const part=(id:string,index:number)=>`${dir(id)}/segment_${String(index).padStart(6,'0')}.ts`;
const origin=(url:string)=>{try{return new URL(url).origin;}catch{return '';}};
const segmentIdleTimeoutMs=45000;
// 文件大小必须是可精确表示的非负字节数；无法确认时不能复用或提交分片。
const validFileSize=(value:number)=>Number.isSafeInteger(value)&&value>=0;
let temporarySequence=0;
const removeTemporary=async(path:string)=>{try{if(await RNFS.exists(path))await RNFS.unlink(path);}catch{/* 临时文件删除失败不应隐藏原下载错误。 */}};
/** 清单请求包括响应体均受同一时限约束；宿主未及时处理中止时也释放队列。 */
async function fetchPlaylist(url:string):Promise<string> {
 const controller=new AbortController();let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  const timeout=new Promise<never>((_,reject)=>{timer=setTimeout(()=>{reject(new Error('播放列表请求超时'));controller.abort();},30000);});
  const request=(async()=>{const response=await fetch(url,{signal:controller.signal,headers:{'User-Agent':agent,Accept:'*/*','Accept-Encoding':'identity',Referer:url,Origin:origin(url)}});if(!response.ok)throw new Error(`播放列表请求失败 (HTTP ${response.status})`);return response.text();})();
  return await Promise.race([request,timeout]);
 }finally{if(timer!==undefined)clearTimeout(timer);}
}
/** HTYF 固定原生文件模块的 HLS 下载适配，分片先写临时文件再移动。 */
export function createDownloadIO(background:()=>boolean):DownloadIO {
 return {
  idFor:key=>QuickCrypto.createHash('md5').update(key).digest('hex'),
  fetchPlaylist,
  prepare:async id=>{await RNFS.mkdir(dir(id),{NSURLIsExcludedFromBackupKey:true});},
  partSize:async(id,index)=>{const file=part(id,index);if(!await RNFS.exists(file))return 0;const info=await RNFS.stat(file);if(!info.isFile())return 0;const size=Number(info.size);if(!validFileSize(size))throw new Error('无法读取分片大小');return size;},
  downloadPart:async(id,index,url,referer)=>{
   const file=part(id,index),tmp=`${file}.tmp-${Date.now().toString(36)}-${(++temporarySequence).toString(36)}`;
   let expected=-1,expired=false,finished=false,foreground=AppState.currentState==null||AppState.currentState==='active',timer:ReturnType<typeof setTimeout>|undefined,request:ReturnType<typeof RNFS.downloadFile>|undefined,rejectIdle:(error:Error)=>void=()=>{};
   const idle=new Promise<never>((_,reject)=>{rejectIdle=reject;});
   const arm=()=>{if(expired||finished||!foreground)return;if(timer!==undefined)clearTimeout(timer);timer=setTimeout(()=>{expired=true;try{if(request)RNFS.stopDownload(request.jobId);}catch{/* 即使原生取消失败，也释放队列并隔离旧临时文件。 */}rejectIdle(new Error('片段下载超时'));},segmentIdleTimeoutMs);};
   // JS 进入后台时可能被冻结，而原生下载仍在继续；恢复时重新计时，先允许原生结果送达。
   const lifecycle=AppState.addEventListener('change',state=>{foreground=state==='active';if(!foreground){if(timer!==undefined)clearTimeout(timer);timer=undefined;}else arm();});
   try{
    request=RNFS.downloadFile({fromUrl:url,toFile:tmp,background:background(),cacheable:false,progressInterval:1000,headers:{'User-Agent':agent,Accept:'*/*','Accept-Encoding':'identity','Cache-Control':'no-cache',Pragma:'no-cache',Referer:referer,Origin:origin(referer)},begin:info=>{expected=info.contentLength;arm();},progress:()=>arm()});
    // 超时后原生请求可能迟到，绝不能再将它提交到该分片；完成时再清理独立临时文件。
    void request.promise.then(()=>{if(expired)void removeTemporary(tmp);},()=>{if(expired)void removeTemporary(tmp);});
    arm();const result=await Promise.race([request.promise,idle]);finished=true;if(timer!==undefined)clearTimeout(timer);
    if(result.statusCode<200||result.statusCode>=300)throw new Error(`片段 HTTP ${result.statusCode}`);const size=Number((await RNFS.stat(tmp)).size);if(!validFileSize(size)||size===0||(expected>0&&size!==expected))throw new Error('片段为空或下载不完整');if(await RNFS.exists(file))await RNFS.unlink(file);await RNFS.moveFile(tmp,file);return size;
   }catch(error){await removeTemporary(tmp);throw error;}finally{finished=true;if(timer!==undefined)clearTimeout(timer);lifecycle.remove();}
  },
  writePlaylist:async(id,playlist:HlsPlaylist)=>{const output=`${dir(id)}/index.m3u8`,tmp=`${output}.tmp`;const lines=['#EXTM3U','#EXT-X-VERSION:3',`#EXT-X-TARGETDURATION:${Math.max(1,Math.floor(playlist.targetDurationMs/1000))}`,'#EXT-X-MEDIA-SEQUENCE:0'];for(const segment of playlist.segments){if(segment.index>0)lines.push('#EXT-X-DISCONTINUITY');lines.push(`#EXTINF:${segment.durationUs/1000000},`,`segment_${String(segment.index).padStart(6,'0')}.ts`);}lines.push('#EXT-X-ENDLIST');await RNFS.writeFile(tmp,`${lines.join('\n')}\n`,'utf8');if(await RNFS.exists(output))await RNFS.unlink(output);await RNFS.moveFile(tmp,output);return output;},
  removeTask:async id=>{const path=dir(id);if(await RNFS.exists(path))await RNFS.unlink(path);},
  stats:async()=>{if(!await RNFS.exists(root))return {totalBytes:0,fileCount:0};let totalBytes=0,fileCount=0;for(const folder of await RNFS.readDir(root)){if(!folder.isDirectory()||!/^[a-f0-9]{32}$/.test(folder.name))continue;let files;try{files=await RNFS.readDir(folder.path);}catch{if(!await RNFS.exists(folder.path))continue;throw new Error('读取下载缓存统计失败');}for(const file of files){if(!file.isFile()||/\.tmp(?:-|$)/.test(file.name)||file.name.endsWith('.json'))continue;const size=Number(file.size);if(Number.isFinite(size)&&size>=0){totalBytes+=size;fileCount++;}}}return {totalBytes,fileCount};},
 };
}
/**
 * Android Media3 直接读取应用目录内的 HLS。只接受 writePlaylist 生成的指令与连续分片。
 * 不信任持久化路径或外部清单，禁止离线任务通过 URI 引入网络、其他目录或外部密钥。
 * TODO(htyf-native): iOS 需要宿主的静态服务租约，见 docs/htyf-migration-gaps.md。
 */
export async function localPlaybackUrl(task: DownloadTask): Promise<string> {
  if (Platform.OS !== 'android')
    throw Error('本地缓存播放暂不可用：宿主未提供静态服务租约接口');
  const folder = dir(task.id),
    file = folder + '/index.m3u8';
  if (
    task.status !== 'completed' ||
    task.outputPath !== file ||
    task.totalSegments < 1 ||
    task.completedSegments !== task.totalSegments
  )
    throw Error('本地缓存不存在');
  const playlist = (await RNFS.readFile(file, 'utf8')).trimEnd().split(/\r?\n/);
  if (
    playlist[0] !== '#EXTM3U' ||
    playlist[1] !== '#EXT-X-VERSION:3' ||
    !/^#EXT-X-TARGETDURATION:\d+$/.test(playlist[2]) ||
    playlist[3] !== '#EXT-X-MEDIA-SEQUENCE:0' ||
    playlist.at(-1) !== '#EXT-X-ENDLIST' ||
    playlist.length !== 4 + task.totalSegments * 3
  )
    throw Error('缓存清单无效');
  const files = new Set(
    (await RNFS.readDir(folder))
      .filter(entry => entry.isFile() && Number(entry.size) > 0)
      .map(entry => entry.name),
  );
  let at = 4;
  for (let index = 0; index < task.totalSegments; index++) {
    const name = 'segment_' + String(index).padStart(6, '0') + '.ts';
    if (index > 0 && playlist[at++] !== '#EXT-X-DISCONTINUITY')
      throw Error('缓存清单无效');
    if (
      !/^#EXTINF:\d+(?:\.\d+)?,\s*$/.test(playlist[at++]) ||
      playlist[at++] !== name ||
      !files.has(name)
    )
      throw Error('本地缓存不完整');
  }
  return 'file://' + file.split('/').map(encodeURIComponent).join('/');
}
