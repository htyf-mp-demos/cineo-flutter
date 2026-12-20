import QuickCrypto from 'react-native-quick-crypto';
import {hubSourceKey} from '../core/hubSync';

/** Hash only; credential storage and network synchronization require separate integration. */
export function platformHubSha256(value:string):string {
 return QuickCrypto.createHash('sha256').update(value).digest('hex');
}
export function platformHubSourceKey(rawUrl:string):string {
 return hubSourceKey(rawUrl,platformHubSha256);
}
