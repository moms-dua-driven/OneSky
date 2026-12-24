import { WebContentsView } from 'electron';
import { START_URL } from './constants';
import { getAccountSession } from './session';
import { handleExternalNavigation, openExternalWebUrl } from './url';

export function createAccountView(partition: string): WebContentsView {
  const view = new WebContentsView({
    webPreferences: {
      session: getAccountSession(partition),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  const { webContents } = view;
  webContents.on('will-navigate', handleExternalNavigation);
  webContents.on('will-redirect', handleExternalNavigation);
  webContents.setWindowOpenHandler(({ url }) => {
    openExternalWebUrl(url);
    return { action: 'deny' };
  });

  void webContents.loadURL(START_URL);
  return view;
}
