import { DramaSettings } from '../core/drama';
import { requireSecureStorage } from '../core/secureStorage';

/** TODO(htyf-native): 同 Hub 共用隔离安全存储。未提供时禁止写入明文密钥，见 docs/htyf-migration-gaps.md。 */
export const dramaSettings = (() => {
  try {
    return new DramaSettings(requireSecureStorage());
  } catch {
    return undefined;
  }
})();
