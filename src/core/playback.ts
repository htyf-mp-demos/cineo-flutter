import type {PlaybackOption} from './macCms';
import {filterUrl,type FilterConfig} from './m3u8Filter.ts';
/** 对源中 HLS 地址按原实现先尝试过滤地址，再回退原始地址。 */
export function playbackUrls(option:PlaybackOption,filter?:FilterConfig):string[]{const isHls=option.isHls||option.url.toLowerCase().includes('.m3u8');if(!isHls||!filter)return [option.url];const filtered=filterUrl(filter.template,option.url);return filtered===option.url?[option.url]:[filtered,option.url];}
/** Match the current line, falling back to all options or the requested option, and remove duplicate IDs. */
export function playbackLineEpisodes(options:PlaybackOption[], selected:PlaybackOption):PlaybackOption[] {
  const line=options.filter(option=>option.quality===selected.quality);
  const candidates=line.length?line:options.length?options:[selected];
  const seen=new Set<string>();
  return candidates.filter(option=>{if(seen.has(option.id))return false;seen.add(option.id);return true;});
}
/** A restored position cannot exceed the duration reported by the new player. */
export function clampResumePosition(positionMs:number, durationSeconds:number):number {
  const position=Number.isFinite(positionMs)?Math.max(0,positionMs/1000):0;
  const duration=Number.isFinite(durationSeconds)?Math.max(0,durationSeconds):0;
  return Math.min(position,duration);
}
