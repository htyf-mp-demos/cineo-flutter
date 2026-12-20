import {hubSession} from '../src/platform/hub';
jest.mock('../src/core/secureStorage',()=>({requireSecureStorage:()=>{throw new Error('no secure bridge');}}));
jest.mock('../src/core/storage',()=>({storage:{},sourceStore:{},mediaStore:{}}));
jest.mock('../src/platform/hubCrypto',()=>{throw new Error('crypto must not load without secure storage');});
test('宿主没有安全桥时不创建同步会话',()=>{expect(hubSession).toBeNull();});
