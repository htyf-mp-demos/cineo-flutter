import type {HomeRail} from './homeRails';
import type {Media} from './macCms';
import type {KeyValueStore} from './sourceStore';

const KEY='home.rails.v1';
function validMedia(value:unknown,sourceId:string):value is Media {
 if(!value||typeof value!=='object')return false;
 const item=value as Partial<Media>;
 return item.sourceId===sourceId&&typeof item.id==='string'&&typeof item.sourceName==='string'&&typeof item.remoteId==='string'&&typeof item.title==='string'&&typeof item.description==='string'&&typeof item.posterUrl==='string'&&typeof item.backdropUrl==='string'&&typeof item.category==='string'&&typeof item.categoryId==='string'&&typeof item.year==='number'&&Number.isFinite(item.year)&&typeof item.rating==='number'&&Number.isFinite(item.rating)&&typeof item.durationMs==='number'&&Number.isFinite(item.durationMs)&&(item.kind==='movie'||item.kind==='series')&&Array.isArray(item.genres)&&item.genres.every(genre=>typeof genre==='string')&&Array.isArray(item.playbackOptions)&&item.playbackOptions.every(option=>option&&typeof option.id==='string'&&typeof option.label==='string'&&typeof option.sourceId==='string'&&typeof option.url==='string'&&typeof option.quality==='string'&&typeof option.isHls==='boolean')&&Array.isArray(item.episodes)&&item.episodes.every(episode=>episode&&typeof episode.id==='string'&&typeof episode.title==='string'&&typeof episode.season==='number'&&typeof episode.number==='number');
}
/** 一次写入首页快照，来源及分类开关变化后不复用旧内容。 */
export class HomeRailCache {
 constructor(private readonly storage:KeyValueStore){}
 read(sourceId:string,configRevision:string):HomeRail[] {
  try {const raw=this.storage.getString(KEY);if(!raw)return [];const value=JSON.parse(raw);if(value.sourceId!==sourceId||value.configRevision!==configRevision||!Array.isArray(value.rails))return [];
   return value.rails.filter((rail:HomeRail)=>rail&&typeof rail.title==='string'&&Array.isArray(rail.categoryIds)&&Array.isArray(rail.items)).map((rail:HomeRail)=>({...rail,categoryIds:rail.categoryIds.filter(id=>typeof id==='string'),items:rail.items.filter(item=>validMedia(item,sourceId))}));
  }catch{return [];}
 }
 save(sourceId:string,configRevision:string,rails:HomeRail[]):void {this.storage.set(KEY,JSON.stringify({sourceId,configRevision,rails}));}
}
