import type {Category} from './macCms';

export type UnifiedMediaType = 'all' | 'movie' | 'series' | 'variety' | 'animation' | 'adult';
export interface UnifiedSubcategory {id:string; name:string; sourceCategoryIds:string[]; matchText:string}
export interface UnifiedCategory {type:UnifiedMediaType; sourceCategoryIds:string[]; subcategories:UnifiedSubcategory[]}

/** 分组配置保留所有源站叶分类，包括不能映射到统一类型的分类。 */
export function nativeLeafCategories(categories:Category[]):Category[] {
 const byId=new Map<string,Category>();for(const category of categories)if(!byId.has(category.id))byId.set(category.id,category);
 const children=new Map<string,Set<string>>();for(const category of categories)if(category.parentId&&byId.has(category.parentId)){const ids=children.get(category.parentId)??new Set<string>();ids.add(category.id);children.set(category.parentId,ids);}
 const cycles=new Set<string>();for(const start of byId.keys()){const path:string[]=[],positions=new Map<string,number>();let id:string|undefined=start;while(id){const previous=positions.get(id);if(previous!==undefined){for(const member of path.slice(previous))cycles.add(member);break;}const current=byId.get(id);if(!current)break;positions.set(id,path.length);path.push(id);id=current.parentId;}}
 const seen=new Set<string>();return categories.filter(category=>{const descendants=children.get(category.id);if(descendants?.size&&(!cycles.has(category.id)||[...descendants].some(id=>!cycles.has(id))))return false;if(seen.has(category.id))return false;seen.add(category.id);return true;});
}

/** 与 Flutter 分类适配器一致，保留源站叶分类 ID 以便服务器端分页。 */
export function adaptCategories(categories:Category[],isAdult=false):UnifiedCategory[] {
 const byId=new Map<string,Category>();
 for(const category of categories)if(!byId.has(category.id))byId.set(category.id,category);
 const children=new Map<string,Set<string>>();
 for(const category of categories){if(category.parentId&&byId.has(category.parentId)){const ids=children.get(category.parentId)??new Set<string>();ids.add(category.id);children.set(category.parentId,ids);}}
 const cycles=new Set<string>();
 for(const start of byId.keys()){
  const path:string[]=[],positions=new Map<string,number>();let id:string|undefined=start;
  while(id){const previous=positions.get(id);if(previous!==undefined){for(const member of path.slice(previous))cycles.add(member);break;}const current=byId.get(id);if(!current)break;positions.set(id,path.length);path.push(id);id=current.parentId;}
 }
 const pathOf=(category:Category)=>{const names=[category.name],seen=new Set([category.id]);let id=category.parentId;while(id&&!seen.has(id)){seen.add(id);const parent=byId.get(id);if(!parent)break;names.push(parent.name);id=parent.parentId;}return names;};
 const typeOf=(category:Category):UnifiedMediaType|undefined=>{if(isAdult)return 'adult';const path=pathOf(category).join(' ').toLowerCase();if(/动漫|动画|番剧|cartoon|anime/.test(path))return 'animation';if(/综艺|真人秀|variety|show/.test(path))return 'variety';if(/电视剧|剧集|连续剧|短剧|台剧|韩剧|美剧|日剧|series|tv/.test(path))return 'series';if(/电影|影片|片库|movie|film/.test(path))return 'movie';return undefined;};
 const groups=new Map<UnifiedMediaType,UnifiedSubcategory[]>(),seenByType=new Map<UnifiedMediaType,Set<string>>();
 for(const category of categories){const type=typeOf(category);if(!type)continue;const descendants=children.get(category.id);if(descendants?.size&&(!cycles.has(category.id)||[...descendants].some(id=>!cycles.has(id))))continue;const seen=seenByType.get(type)??new Set<string>();if(seen.has(category.id))continue;seen.add(category.id);seenByType.set(type,seen);const list=groups.get(type)??[];list.push({id:category.id,name:category.name,sourceCategoryIds:[category.id],matchText:pathOf(category).join(' ')});groups.set(type,list);}
 const result:UnifiedCategory[]=[{type:'all',sourceCategoryIds:[],subcategories:[]}];
 for(const type of ['movie','series','variety','animation','adult'] as const){const subcategories=groups.get(type);if(subcategories?.length)result.push({type,subcategories,sourceCategoryIds:subcategories.map(group=>group.id)});}
 if(isAdult&&!groups.has('adult'))result.push({type:'adult',sourceCategoryIds:[],subcategories:[]});
 return result;
}
