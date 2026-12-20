import {useSyncExternalStore} from 'react';
import type {ReleaseService} from '../core/releases';
export function useRelease(service:ReleaseService){return useSyncExternalStore(service.subscribe,service.snapshot,service.snapshot);}
