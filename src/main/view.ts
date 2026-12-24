import { WebContentsView } from 'electron';
import { START_URL } from './constants';
import { getAccountSession } from './session';
import { handleExternalNavigation, isAllowedOrigin, openExternalWebUrl } from './url';

export function createAccountView(partition: string, startUrl: string = START_URL): WebContentsView {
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

  void webContents.loadURL(isAllowedOrigin(startUrl) ? startUrl : START_URL);
  return view;
}
