import type { Media } from './macCms';
import type { WatchProgress } from './mediaStore';

/** Hub 下标从零开始。必须同时匹配来源、线路、唯一组及显示集数。 */
function hubOption(media: Media, line: string | undefined, index: string) {
  const { sourceId, remoteId } = media;
  if (!sourceId || !remoteId || !line || !/^(0|[1-9]\d*)$/.test(index)) return;
  const prefix = sourceId + ':' + remoteId + ':',
    groups = new Set<string>(),
    matches = [];
  for (const option of media.playbackOptions) {
    if (option.quality !== line) continue;
    if (option.sourceId !== sourceId || !option.id.startsWith(prefix)) return;
    const match = /^(\d+):(\d+)$/.exec(option.id.slice(prefix.length));
    if (!match) return;
    groups.add(match[1]);
    if (Number(match[2]) === Number(index)) matches.push(option);
  }
  if (groups.size === 1 && matches.length === 1) return matches[0];
}

/** Only resolve provable aliases and episodes, newest position first. */
export function matchResumeHistory(
  media: Media,
  history: WatchProgress[],
  original?: Media,
): WatchProgress[] {
  const same =
    original?.sourceId &&
    original.remoteId &&
    original.sourceId === media.sourceId &&
    original.remoteId === media.remoteId;
  const matched: WatchProgress[] = [];
  for (const entry of history) {
    if (entry.mediaId !== media.id && !(same && entry.mediaId === original.id))
      continue;
    const id = entry.episodeId;
    if (id == null && media.kind === 'movie') {
      matched.push({ ...entry, mediaId: media.id });
      continue;
    }
    let option;
    if (id?.startsWith('hub0:')) {
      const parts = id.split(':');
      if (parts.length !== 3 || entry.episodeNumber !== Number(parts[2]) + 1)
        continue;
      try {
        if (decodeURIComponent(parts[1]) !== entry.lineName) continue;
      } catch {
        continue;
      }
      option = hubOption(media, entry.lineName, parts[2]);
    } else {
      const exact = media.playbackOptions.filter(o => o.id === id);
      if (exact.length === 1) option = exact[0];
      else if (
        same &&
        original.id.startsWith('hub:') &&
        entry.mediaId === original.id &&
        entry.episodeNumber === 0 &&
        entry.episodeLabel &&
        id === entry.episodeLabel + ':0'
      )
        option = hubOption(media, entry.episodeLabel, '0');
    }
    if (option)
      matched.push({ ...entry, mediaId: media.id, episodeId: option.id });
  }
  return matched.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** MacCMS may skip unplayable entries. Use the original playlist index, not the UI offset. */
export function sourceEpisodeNumber(
  media: Media,
  option: Media['playbackOptions'][number],
) {
  const index = option.id.split(':').at(-1);
  if (!index || !/^\d+$/.test(index)) return;
  return hubOption(media, option.quality, String(Number(index)))?.id ===
    option.id
    ? Number(index) + 1
    : undefined;
}

/** Playback speed is the only global player preference. Unknown values default to 1x. */
export function playbackSpeed(value: number) {
  return (
    [0.5, 0.75, 1, 1.25, 1.5, 2].find(s => Math.abs(s - value) < 0.001) ?? 1
  );
}
