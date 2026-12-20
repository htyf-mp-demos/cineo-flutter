import {adaptCategories,type UnifiedMediaType} from './categories.ts';
import {demoMedia} from './demo.ts';
import type {Category,Media,MediaPage} from './macCms.ts';
import type {StoredSource} from './sourceStore';

export interface HomeRail {title:string; type:UnifiedMediaType; categoryIds:string[]; items:Media[]}
const definitions: {title:string; type:UnifiedMediaType; pattern:RegExp; all?:boolean}[] = [
 {title:'电影',type:'movie',pattern:/电影|影片|movie|film/i,all:true},
 {title:'国产剧',type:'series',pattern:/国产剧|国剧|内地剧|大陆剧|华语剧/},
 {title:'韩剧',type:'series',pattern:/韩剧|韩国剧/},
 {title:'国漫',type:'animation',pattern:/国漫|国产动漫|国产动画/},
 {title:'短剧',type:'series',pattern:/短剧|微短剧|短视频剧/},
];

/** 首页独立分类栏：保留分类顺序，限制请求峰值；失焦后不再启动排队请求。 */
export async function loadHomeRails(source:StoredSource|undefined,categories:Category[],enabledIds:string[]|null,load:(source:StoredSource,categoryId:string)=>Promise<MediaPage>,isCurrent:()=>boolean=()=>true):Promise<HomeRail[]> {
 if(!source)return definitions.map(definition=>({title:definition.title,type:definition.type,categoryIds:[],items:demoMedia.filter(media=>definition.pattern.test(media.genres.join(' ')))}));
 // 各横栏共享配额；完成时直接移交名额，避免异步重入时超过上限。
 let active=0,nextWaiting=0;const waiting:(()=>void)[]=[];
 const limitedLoad=async(id:string):Promise<MediaPage|null>=>{
  await new Promise<void>(resolve=>{if(active<12){active++;resolve();}else waiting.push(resolve);});
  try{if(!isCurrent())return null;try{return await load(source,id);}catch{return null;}}
  finally{const next=waiting[nextWaiting];if(next){nextWaiting++;next();}else active--;}
 };
 const groups=adaptCategories(categories,source.isAdult===true),enabled=enabledIds===null?null:new Set(enabledIds);
 if(source.isAdult){
  const subcategories=(groups.find(item=>item.type==='adult')?.subcategories??[]).map(item=>({...item,sourceCategoryIds:item.sourceCategoryIds.filter(id=>!enabled||enabled.has(id))})).filter(item=>item.sourceCategoryIds.length);
  if(!subcategories.length)return [{title:'成人资源',type:'adult',categoryIds:[],items:[]}];
  return Promise.all(subcategories.map(async(item,index)=>{
   const pages=index===0?await Promise.all(item.sourceCategoryIds.map(limitedLoad)):[];
   const items:Media[]=[],seen=new Set<string>();for(const page of pages)for(const media of page?.items??[])if(!seen.has(media.id)){seen.add(media.id);items.push(media);}
   return {title:item.name,type:'adult' as const,categoryIds:item.sourceCategoryIds,items};
  }));
 }
 return Promise.all(definitions.map(async definition=>{
  const group=groups.find(item=>item.type===definition.type);
  const candidates=definition.all?group?.sourceCategoryIds??[]:group?.subcategories.filter(item=>definition.pattern.test(item.matchText||item.name)).flatMap(item=>item.sourceCategoryIds)??[];
  const categoryIds=[...new Set(candidates.filter(id=>!enabled||enabled.has(id)))];
  const pages=await Promise.all(categoryIds.map(limitedLoad));
  const items:Media[]=[],seen=new Set<string>();
  for(const page of pages)for(const item of page?.items??[])if(!seen.has(item.id)){seen.add(item.id);items.push(item);}
  return {title:definition.title,type:definition.type,categoryIds,items};
 }));
}
