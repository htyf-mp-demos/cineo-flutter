import type { Media } from './macCms';

/** Keep a known observation only for the same item. An explicit empty status clears it. */
export function retainStatus(item: Media, previous?: Media): Media {
  return !item.coverStatusKnown &&
    previous?.coverStatusKnown &&
    previous.id === item.id
    ? { ...item, coverStatus: previous.coverStatus, coverStatusKnown: true }
    : item;
}

/** Remote kind is inferred, so an ambiguous source category must not produce a badge. */
export function posterType(media: Media): [string, string] | undefined {
  const category = media.category?.trim() ?? '';
  if (/短剧|短劇/.test(category)) return ['短剧', '#AD3862'];
  if (
    /^(动作|動作|喜剧|喜劇|爱情|愛情|科幻|恐怖|剧情|劇情|战争|戰爭|记录|記錄|紀錄|纪录|伦理|倫理|悬疑|懸疑|犯罪|奇幻|冒险|冒險|历史|歷史|武侠|武俠|灾难|災難|惊悚|驚悚)片$/.test(
      category,
    )
  )
    return [category, '#286AA0'];
  if (/电影|電影|影片|movie|film/i.test(category)) return ['电影', '#286AA0'];
  if (/动漫|動漫|动画|動畫|番剧|番劇|anime|cartoon/i.test(category))
    return ['动漫', '#7252B3'];
  if (/综艺|綜藝|variety/i.test(category)) return ['综艺', '#267F75'];
  if (
    /电视剧|電視劇|剧集|劇集|连续剧|連續劇|国剧|国产剧|港剧|台剧|韩剧|美剧|日剧|泰剧|series|television/i.test(
      category,
    )
  )
    return ['剧集', '#AA591C'];
  if (!media.sourceId)
    return media.kind === 'series' ? ['剧集', '#AA591C'] : ['电影', '#286AA0'];
}
