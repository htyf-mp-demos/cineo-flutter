import {matchResumeHistory} from '../core/resume';
import type {Media} from '../core/macCms';
import type {WatchProgress} from '../core/mediaStore';
import {mediaStore,sourceStore} from '../core/storage';

/** 与原应用的 includeAdultHistory 一致，关闭成人历史时不用于续播或剧集进度。 */
export function visibleHistoryForMedia(media:Media,visible:boolean,hideHistory:boolean,original?:Media):WatchProgress[] {
 if((!visible||hideHistory)&&sourceStore.list().some(source=>source.id===media.sourceId&&source.isAdult))return [];
 return matchResumeHistory(media,mediaStore.history().map(item=>item.value),original);
}
