import { session, type Session } from 'electron';
import { isAllowedOrigin } from './url';

const CLIPBOARD_PERMISSIONS = new Set(['clipboard-read', 'clipboard-sanitized-write']);

export function getAccountSession(partition: string): Session {
  const accountSession = session.fromPartition(partition);

  accountSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) =>
    isAllowedOrigin(requestingOrigin) && CLIPBOARD_PERMISSIONS.has(permission),
  );

  accountSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    callback(isAllowedOrigin(details.requestingUrl) && CLIPBOARD_PERMISSIONS.has(permission));
  });

  return accountSession;
}
