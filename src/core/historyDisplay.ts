import type {WatchProgress} from './mediaStore';
export function progressFraction(value: WatchProgress): number {
  return value.durationMs === 0 ? 0 : Math.min(1, Math.max(0, value.positionMs / value.durationMs));
}
export function episodeSummary(value: WatchProgress): string {
  if (value.episodeId == null) return '电影';
  if (value.episodeNumber != null && value.episodeCount != null) return `共 ${value.episodeCount} 集 · 当前第 ${value.episodeNumber} 集`;
  if (value.episodeNumber != null) return `当前第 ${value.episodeNumber} 集`;
  return value.episodeLabel || '已观看剧集';
}
export function formatWatchDuration(milliseconds: number): string {
  const seconds = Math.min(359999, Math.max(0, Math.trunc(milliseconds / 1000)));
  const two = (number: number) => String(number).padStart(2, '0');
  const hours = Math.floor(seconds / 3600), minutes = Math.floor(seconds % 3600 / 60), remainder = seconds % 60;
  return hours ? `${two(hours)}:${two(minutes)}:${two(remainder)}` : `${two(minutes)}:${two(remainder)}`;
}
export function watchTimeSummary(value: WatchProgress): string {
  return `已播 ${formatWatchDuration(value.positionMs)} / ${formatWatchDuration(value.durationMs)} · ${Math.round(progressFraction(value) * 100)}%`;
}

/** Resolve legacy episode metadata from the original playback line, without requiring the network. */
export function resolveHistoryMetadata(value: WatchProgress, details?: import('./macCms').Media | null): WatchProgress {
  if (value.episodeId == null || (value.episodeNumber != null && value.episodeCount != null)) return value;
  const matched = details?.playbackOptions.find(option => option.id === value.episodeId);
  const line = matched ? details!.playbackOptions.filter(option => option.quality === matched.quality) : [];
  const legacy = /:(\d+)$/.exec(value.episodeId);
  const number = matched ? line.findIndex(option => option.id === matched.id) + 1 : legacy ? Number(legacy[1]) + 1 : undefined;
  const labelMatch = matched && /第\s*(\d+)\s*集/.exec(matched.label);
  const label = matched ? labelMatch ? `第${Number(labelMatch[1])}集` : matched.label : value.episodeLabel;
  return {...value, episodeNumber:number ?? value.episodeNumber, episodeCount:line.length || value.episodeCount, episodeLabel:label};
}

/** 在异步详情返回后，只用补全字段填充仍与请求开始时相同的值。 */
export function reconcileHistoryMetadata(current:WatchProgress,observed:WatchProgress,resolved:WatchProgress):WatchProgress {
 const result={...current};
 for(const key of ['episodeNumber','episodeCount','episodeLabel'] as const){
  if(current[key]!==observed[key]||resolved[key]===observed[key])continue;
  if(key==='episodeNumber')result.episodeNumber=resolved.episodeNumber;
  else if(key==='episodeCount')result.episodeCount=resolved.episodeCount;
  else result.episodeLabel=resolved.episodeLabel;
 }
 return result;
}
