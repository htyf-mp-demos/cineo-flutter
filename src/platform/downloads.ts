import {DownloadManager} from '../core/downloadManager';
import {storage} from '../core/storage';
import {createDownloadIO} from './downloadIO';

let manager:DownloadManager;
const io=createDownloadIO(()=>manager.getSettings().allowBackground);
/** 应用生命周期内共享的下载队列；调用前需 initialize。 */
manager=new DownloadManager(storage,io);
export const downloads=manager;

export {localPlaybackUrl} from './downloadIO';
