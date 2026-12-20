/** Flutter 版的 GitHub Release 服务；小程序版本由宿主单独管理。 */
export const RELEASES_URL='https://github.com/benson-singapore/cineo-flutter/releases';
export const LATEST_RELEASE_URL='https://api.github.com/repos/benson-singapore/cineo-flutter/releases/latest';
export const RELEASES_ATOM_URL='https://github.com/benson-singapore/cineo-flutter/releases.atom';
export interface Release {version:string;url:string;notes:string;publishedAt:string|null}
/** 当前代码迁移自此 Flutter 版本，与小程序构建号不同。 */
export const SOURCE_VERSION='1.3.14';
const validTag=(value:string)=>/^[\w.+-]+$/.test(value);
const githubReleaseUrl=(value:unknown):string=>{
 if(typeof value!=='string')return RELEASES_URL;
 try{const url=new URL(value);return url.protocol==='https:'&&url.hostname==='github.com'&&url.pathname.startsWith('/benson-singapore/cineo-flutter/releases/')?url.href:RELEASES_URL;}catch{return RELEASES_URL;}
};
/** 比较 Flutter 的公开版本号，不与小程序构建版本混用。 */
export function compareReleaseVersions(a:string,b:string):number {
 const parts=(s:string)=>s.trim().replace(/^[vV]/,'').split(/[+-]/,1)[0].split('.').slice(0,3).map(part=>/^\d+$/.test(part)?Number(part):0);
 const left=parts(a),right=parts(b);for(let i=0;i<3;i++){const diff=(left[i]??0)-(right[i]??0);if(diff)return Math.sign(diff);}return 0;
}
export function parseReleaseApi(value:unknown):Release|null {
 if(!value||typeof value!=='object')return null;const data=value as Record<string,unknown>;
 const version=typeof data.tag_name==='string'?data.tag_name.trim():'';if(!version||!validTag(version))return null;
 return {version,url:githubReleaseUrl(data.html_url),notes:typeof data.body==='string'?data.body:'',publishedAt:typeof data.published_at==='string'&&Number.isFinite(Date.parse(data.published_at))?data.published_at:null};
}
export function parseReleaseAtom(xml:string):Release|null {
 const entry=xml.match(/<entry\b[\s\S]*?<\/entry>/i)?.[0];if(!entry)return null;
 const match=entry.match(/href=["'](https:\/\/github\.com\/benson-singapore\/cineo-flutter\/releases\/tag\/([^"'/]+))["']/i);if(!match)return null;
 let version:string;try{version=decodeURIComponent(match[2]);}catch{return null;}if(!validTag(version))return null;
 const date=entry.match(/<updated>([^<]+)<\/updated>/i)?.[1];return {version,url:githubReleaseUrl(match[1]),notes:'',publishedAt:date&&Number.isFinite(Date.parse(date))?date:null};
}
/** 与源应用相同：API 失败后尝试 Atom，再按标签读取原始更新日志。 */
export async function latestRelease(fetcher:typeof fetch=fetch):Promise<Release> {
 try{const response=await fetcher(LATEST_RELEASE_URL,{headers:{Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});if(response.ok){const release=parseReleaseApi(await response.json());if(release)return release;}}catch{/* fallback */}
 try{const response=await fetcher(RELEASES_ATOM_URL,{headers:{Accept:'application/atom+xml'}});if(response.ok){const release=parseReleaseAtom(await response.text());if(release){try{const tag=encodeURIComponent(release.version);const notes=await fetcher(`https://raw.githubusercontent.com/benson-singapore/cineo-flutter/${tag}/docs/update/${tag}.md`);if(notes.ok)release.notes=await notes.text();}catch{/* release remains usable */}return release;}}}catch{/* report common error below */}
 throw new Error('暂时无法连接版本服务，请稍后重试');
}
export function previewReleaseNotes(notes:string):string {return notes.split('\n').filter(line=>!line.trimStart().startsWith('```')).slice(0,6).map(line=>line.trim().replace(/^#{1,6}\s+/,'').replace(/^[-*+]\s+/,'• ').replace(/^\d+[.)]\s+/,'• ').replace(/\*\*|__|[*_`]/g,'').replace(/\[([^\]]+)\]\([^)]*\)/g,'$1')).filter(Boolean).join('\n');}

export interface ReleaseState {release:Release|null;loading:boolean;error:string;hasUpdate:boolean}
/** 应用启动和版本页共用一次检查；失败保留此前取得的版本信息。 */
export class ReleaseService {
 private state:ReleaseState={release:null,loading:false,error:'',hasUpdate:false};
 private listeners=new Set<()=>void>();
 private pending:Promise<void>|null=null;
 private initialized=false;
 constructor(private readonly load:()=>Promise<Release>=latestRelease,private readonly currentVersion=SOURCE_VERSION){}
 snapshot=():ReleaseState=>this.state;
 subscribe=(listener:()=>void):(()=>void)=>{this.listeners.add(listener);return()=>this.listeners.delete(listener);};
 private update(next:ReleaseState){this.state=next;this.listeners.forEach(listener=>listener());}
 initialize():Promise<void>{if(this.initialized)return this.pending??Promise.resolve();this.initialized=true;return this.check();}
 check():Promise<void>{
  if(this.pending)return this.pending;
  const task=Promise.resolve().then(()=>this.load()).then(release=>{this.update({release,loading:false,error:'',hasUpdate:compareReleaseVersions(release.version,this.currentVersion)>0});}).catch(()=>{this.update({...this.state,loading:false,error:'暂时无法连接版本服务，请稍后重试'});}).finally(()=>{this.pending=null;});
  this.pending=task;this.update({...this.state,loading:true,error:''});return task;
 }
}
