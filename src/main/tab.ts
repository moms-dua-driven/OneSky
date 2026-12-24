import type { WebContentsView } from 'electron';
import type { TabInfo } from '../preload/api';
import { isAllowedOrigin } from './url';
import type { AccountRecord } from './store';
import { createAccountView } from './view';

export interface Tab {
  readonly id: string;
  readonly accountId: string;
  readonly view: WebContentsView;
  title: string;
  url: string;
  getInfo(accountName: string, color: string, active: boolean): TabInfo;
}

export function createTab(
  id: string,
  account: AccountRecord,
  startUrl: string,
  onChange: () => void,
): Tab {
  const view = createAccountView(account.partition, startUrl);
  const tab: Tab = {
    id,
    accountId: account.id,
    view,
    title: account.name,
    url: startUrl,
    getInfo(accountName: string, color: string, active: boolean): TabInfo {
      const { webContents } = this.view;
      return {
        id: this.id,
        accountId: this.accountId,
        accountName,
        color,
        title: this.title,
        active,
        canGoBack: !webContents.isDestroyed() && webContents.navigationHistory.canGoBack(),
        canGoForward: !webContents.isDestroyed() && webContents.navigationHistory.canGoForward(),
      };
    },
  };

  view.webContents.on('page-title-updated', (_event, title) => {
    tab.title = title;
    onChange();
  });
  view.webContents.on('did-navigate', (_event, url) => {
    if (isAllowedOrigin(url)) {
      tab.url = url;
    }
    onChange();
  });

  return tab;
}
