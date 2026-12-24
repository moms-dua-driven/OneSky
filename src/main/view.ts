import { WebContentsView, type BrowserWindow } from 'electron';
import { attachContextMenu } from './context-menu';
import { START_URL } from './constants';
import { getAccountSession } from './session';
import { handleExternalNavigation, isAllowedOrigin, openExternalWebUrl } from './url';

export interface ViewCallbacks {
  onAllowedPopup: (url: string) => void;
}

export function createAccountView(
  partition: string,
  startUrl: string,
  win: BrowserWindow,
  callbacks: ViewCallbacks,
): WebContentsView {
  const view = new WebContentsView({
    webPreferences: {
      session: getAccountSession(partition, win),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  const { webContents } = view;
  attachContextMenu(webContents, win);
  webContents.on('will-navigate', handleExternalNavigation);
  webContents.on('will-redirect', handleExternalNavigation);
  webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedOrigin(url)) {
      callbacks.onAllowedPopup(url);
    } else {
      openExternalWebUrl(url);
    }
    return { action: 'deny' };
  });

  void webContents.loadURL(isAllowedOrigin(startUrl) ? startUrl : START_URL).catch(() => {});
  return view;
}
