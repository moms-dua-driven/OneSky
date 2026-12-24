import { dialog, session, type BrowserWindow, type Session } from 'electron';
import { isAllowedOrigin } from './url';

const CLIPBOARD_PERMISSIONS = new Set(['clipboard-read', 'clipboard-sanitized-write']);
const configuredSessions = new WeakSet<Session>();

export function getAccountSession(partition: string, win: BrowserWindow): Session {
  const accountSession = session.fromPartition(partition);
  if (configuredSessions.has(accountSession)) {
    return accountSession;
  }
  configuredSessions.add(accountSession);

  accountSession.setPermissionCheckHandler((_webContents, permission, requestingOrigin) =>
    isAllowedOrigin(requestingOrigin) && CLIPBOARD_PERMISSIONS.has(permission),
  );

  accountSession.setPermissionRequestHandler((_webContents, permission, callback, details) => {
    callback(isAllowedOrigin(details.requestingUrl) && CLIPBOARD_PERMISSIONS.has(permission));
  });

  accountSession.on('will-download', (event, item) => {
    if (win.isDestroyed()) {
      event.preventDefault();
      return;
    }
    const result = dialog.showSaveDialogSync(win, { defaultPath: item.getFilename() });
    if (!result) {
      item.cancel();
      return;
    }
    item.setSavePath(result);
  });

  return accountSession;
}
