import { createMMKV } from 'react-native-mmkv';
import { SourceStore } from './sourceStore';
import { MediaStore } from './mediaStore';
import { FilterStore } from './m3u8Filter';
import { SourcePreferenceStore } from './sourcePreference';
import { SourceGroupStore } from './sourceGroups';
import { HomeRailCache } from './homeRailCache';

/** 为 Cineo 固定命名空间，避免使用宿主或其他小程序的默认 MMKV。 */
export const storage = createMMKV({ id: 'htyfappdac9534e39bb85684eed3a83be824c07.cineo' });
/** 全应用共享的视频源仓库；不要将 PIN 或 token 写入此非加密实例。 */
export const sourceStore = new SourceStore(storage);
/** 收藏和观看记录与视频源共享本应用独立命名空间。 */
export const mediaStore = new MediaStore(storage,()=>sourceStore.list());
/** HLS 过滤设置与其他业务数据使用同一应用隔离空间。 */
export const filterStore = new FilterStore(storage);

/** 跨源播放时保存的来源偏好。 */
export const sourcePreferences = new SourcePreferenceStore(storage);
/** 每个资源站独立保存的原生分类开关。 */
export const sourceGroups = new SourceGroupStore(storage);
/** 首页站点分类快照与用户状态分开保存。 */
export const homeRailCache = new HomeRailCache(storage);
