import type {Category} from './macCms';
import type {KeyValueStore} from './sourceStore';
import {nativeLeafCategories} from './categories.ts';
import {compareSqliteText} from './sqliteText.ts';

export interface SourceGroup {sourceId:string;categoryId:string;categoryName:string;enabled:boolean;createdAt:number;updatedAt:number}
const KEY='source-groups.v1';
/** null 表示无配置且不限制，空数组表示所有请求分类被禁用。 */
export function allowedCategoryIds(config:SourceGroup[],requested:string[]):string[]|null{if(!config.length)return requested.length?requested:null;const enabled=new Set(config.filter(item=>item.enabled).map(item=>item.categoryId));return requested.length?requested.filter(id=>enabled.has(id)):[...enabled];}
/** 来源原生叶分类及其启用状态；刷新保留已选状态，空响应不擦除本地设置。 */
export class SourceGroupStore {
 constructor(private readonly storage:KeyValueStore){}
 private read():SourceGroup[]{const raw=this.storage.getString(KEY);if(raw===undefined)return [];try{const value:unknown=JSON.parse(raw);if(!Array.isArray(value))throw new Error();return value as SourceGroup[];}catch{throw new Error('分类配置数据损坏');}}
 private write(value:SourceGroup[]):void{this.storage.set(KEY,JSON.stringify(value));}
 list(sourceId:string):SourceGroup[]{return this.read().filter(item=>item.sourceId===sourceId).sort((a,b)=>compareSqliteText(a.categoryName,b.categoryName));}
 refresh(sourceId:string,categories:Category[],now=Date.now()):SourceGroup[]{if(!categories.length)return this.list(sourceId);const all=this.read(),previous=new Map(all.filter(item=>item.sourceId===sourceId).map(item=>[item.categoryId,item]));const fresh=nativeLeafCategories(categories).map(category=>({sourceId,categoryId:category.id,categoryName:category.name,enabled:previous.get(category.id)?.enabled??true,createdAt:previous.get(category.id)?.createdAt??now,updatedAt:now}));this.write([...all.filter(item=>item.sourceId!==sourceId),...fresh]);return fresh.sort((a,b)=>a.categoryName<b.categoryName?-1:a.categoryName>b.categoryName?1:0);}
 setEnabled(sourceId:string,ids:ReadonlySet<string>,enabled:boolean,now=Date.now()):void{const all=this.read();this.write(all.map(item=>item.sourceId===sourceId&&ids.has(item.categoryId)?{...item,enabled,updatedAt:now}:item));}
 removeSource(sourceId:string):void{this.write(this.read().filter(item=>item.sourceId!==sourceId));}
}
