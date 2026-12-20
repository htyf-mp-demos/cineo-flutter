import type { Media } from './macCms';
import type { WatchProgress } from './mediaStore';
import type { HubLocalData } from './hubLocalChanges';
import {
  hubMediaKey,
  hubSourceKey,
  syncEncode,
  type SyncEnvelope,
} from './hubSync.ts';

type Hash = (value: string) => string;
type Entry = { media?: Media; value: WatchProgress };
const watch = (item: SyncEnvelope) =>
  item.entity === 'history' || item.entity === 'progress';
const filmKey = (key: string) => key.split(':').slice(0, 2).join(':');
function video(media: Media) {
  return {
    id: media.id,
    sourceId: media.sourceId,
    sourceName: media.sourceName ?? '',
    remoteId: media.remoteId,
    title: media.title,
    category: media.category ?? '',
    year: String(media.year ?? 0),
    description: media.description ?? '',
    posterUrl: media.posterUrl ?? '',
    rating: String(media.rating ?? 0),
  };
}
/** Map canonical media history separately from zero-based per-line progress. Unidentified rows block that title. */
export function watchPlan(
  data: HubLocalData,
  sha: Hash,
  pending: SyncEnvelope[] = [],
) {
  const bases = new Map(data.sources.map(s => [s.id, s.baseUrl]));
  const groups = new Map<
    string,
    { base: string; sourceKey: string; entries: Entry[] }
  >();
  const dramaKey = data.dramaBase
    ? hubSourceKey(data.dramaBase, sha)
    : undefined;
  const unsafe = new Set<string>(),
    valid = new Map<string, SyncEnvelope>(),
    items: SyncEnvelope[] = [];
  for (const row of data.progress) {
    const m = row.media;
    if (!m?.remoteId) continue;
    const base = m.id.startsWith('huangguo:')
      ? data.dramaBase
      : bases.get(m.sourceId);
    if (!base) continue;
    try {
      const sourceKey = hubSourceKey(base, sha),
        key = hubMediaKey(sourceKey, m.remoteId);
      const group = groups.get(key) ?? { base, sourceKey, entries: [] };
      group.entries.push(row);
      groups.set(key, group);
    } catch {
      /* 无法规范化的地址不参与推送。 */
    }
  }
  for (const [film, { base, sourceKey, entries }] of groups) {
    const drama = sourceKey === dramaKey;
    entries.sort((a, b) => b.value.updatedAt - a.value.updatedAt);
    const seen = new Set<string>();
    for (const entry of entries) {
      const m = entry.media!,
        v = entry.value,
        n = v.episodeNumber,
        line = drama ? '红果短剧' : v.lineName;
      const movie = !line?.trim() && n == null && m.kind === 'movie';
      if (
        !movie &&
        (!line?.trim() ||
          !Number.isSafeInteger(n) ||
          n! <= 0 ||
          (drama && !v.episodeId))
      ) {
        if (!drama) unsafe.add(film);
        continue;
      }
      const index = (n ?? 1) - 1,
        key = movie ? film : hubMediaKey(sourceKey, m.remoteId, line, index);
      if (seen.has(key)) {
        if (!drama) unsafe.add(film);
        continue;
      }
      seen.add(key);
      const payload = {
        title: m.title,
        category: drama ? '短剧' : (m.category ?? ''),
        cineo_media_kind: m.kind === 'movie' ? 0 : 1,
        source_api: base,
        source_key: sourceKey,
        video: video(m),
        line_name: line ?? '',
        episode_title: v.episodeLabel ?? '',
        episode_index: index,
        cineo_index_base: 0,
        position_ms: v.positionMs,
        duration_ms: v.durationMs,
        ...(drama && v.episodeId && !v.episodeId.startsWith('ep-')
          ? { episode_video_id: v.episodeId }
          : {}),
      };
      const progress = {
        entity: 'progress',
        key,
        updatedAt: v.updatedAt,
        deleted: false,
        payload,
        deviceId: '',
      };
      valid.set('progress:' + key, progress);
      if (
        !drama &&
        entry === entries[0] &&
        entries[1]?.value.updatedAt !== v.updatedAt
      )
        valid.set('history:' + film, {
          ...progress,
          entity: 'history',
          key: film,
        });
    }
  }
  const safeDrama = (item: SyncEnvelope) => {
    const parts = item.key.split(':');
    return (
      parts[0] === dramaKey &&
      (parts.length === 4 ||
        (parts.length === 2 && item.entity === 'history' && item.deleted))
    );
  };
  for (const item of pending) {
    if (!watch(item) || safeDrama(item)) continue;
    const film = filmKey(item.key),
      expected = valid.get(item.entity + ':' + item.key),
      p = item.payload;
    if (
      !expected?.payload ||
      item.deleted ||
      p?.cineo_index_base !== 0 ||
      p.source_api !== expected.payload.source_api ||
      (p.video as { remoteId?: string } | undefined)?.remoteId !==
        (expected.payload.video as Media).remoteId ||
      (item.entity === 'progress' &&
        (p.line_name !== expected.payload.line_name ||
          p.episode_index !== expected.payload.episode_index))
    )
      unsafe.add(film);
  }
  const safe = (item: SyncEnvelope) =>
    !watch(item) ||
    safeDrama(item) ||
    (!unsafe.has(filmKey(item.key)) && valid.has(item.entity + ':' + item.key));
  for (const item of valid.values()) if (safe(item)) items.push(item);
  return {
    items,
    safe,
    conflict: (item: SyncEnvelope) =>
      !safe(item) && (item.deleted || item.payload?.cineo_index_base !== 0),
  };
}

/** Validate canonical keys and require unanimous snapshots for cached legacy covers. */
export function posterCandidates(
  data: HubLocalData,
  snapshots: Media[],
  remote: SyncEnvelope[],
  pending: SyncEnvelope[],
  sha: Hash,
) {
  const bases = new Map(data.sources.map(s => [s.id, s.baseUrl])),
    unknown = new Set<string>(),
    covers = new Map<string, Set<string>>();
  for (const m of snapshots) {
    if (!m.remoteId) continue;
    const base = bases.get(m.sourceId);
    if (!base) {
      unknown.add(m.remoteId);
      continue;
    }
    try {
      const key = hubMediaKey(hubSourceKey(base, sha), m.remoteId),
        values = covers.get(key) ?? new Set<string>();
      values.add(m.posterUrl);
      covers.set(key, values);
    } catch {
      unknown.add(m.remoteId);
    }
  }
  const map = new Map<
    string,
    { entity: string; key: string; poster_url: string }
  >();
  const deleted = new Set(
    pending.filter(i => i.deleted).map(i => i.entity + ':' + i.key),
  );
  const add = (entity: string, key: string, poster: string) => {
    if (
      deleted.has(entity + ':' + key) ||
      !poster ||
      poster.length > 4096 ||
      !/^https?:\/\/[^/?#@\s]+(?:[/?#]|$)/i.test(poster)
    )
      return;
    map.set(entity + ':' + key, { entity, key, poster_url: poster });
  };
  const plan = watchPlan(data, sha, pending);
  if (pending.every(plan.safe)) {
    for (const item of plan.items)
      if (item.entity === 'history')
        add(item.entity, item.key, (item.payload?.video as Media).posterUrl);
    for (const { media } of data.favorites) {
      const base = bases.get(media.sourceId);
      if (!base || !media.remoteId) continue;
      try {
        add(
          'favorite',
          hubMediaKey(hubSourceKey(base, sha), media.remoteId),
          media.posterUrl,
        );
      } catch {
        /* Skip invalid addresses. */
      }
    }
  }
  for (const item of remote) {
    if (item.entity !== 'history') continue;
    map.delete('history:' + item.key);
    if (item.deleted) continue;
    try {
      const parts = item.key.split(':').map(decodeURIComponent),
        set = covers.get(filmKey(item.key));
      if (
        ![2, 4].includes(parts.length) ||
        parts.some(p => !p) ||
        (parts.length === 4 && !/^\d+$/.test(parts[3])) ||
        parts.map(syncEncode).join(':') !== item.key ||
        unknown.has(parts[1]) ||
        set?.size !== 1
      )
        continue;
      if (
        parts.length === 4 &&
        data.progress.filter(
          row =>
            row.media?.remoteId === parts[1] &&
            row.value.episodeNumber === Number(parts[3]) &&
            [row.value.episodeLabel, row.value.lineName].includes(parts[2]),
        ).length > 1
      )
        continue;
      add('history', item.key, [...set][0]);
    } catch {
      /* Malformed legacy keys are never guessed. */
    }
  }
  return [...map.values()];
}
