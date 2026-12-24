import type { WebContents, WebContentsView } from 'electron';
import type { TabInfo } from '../preload/api';
import type { AccountRecord } from './store';
import { isAllowedOrigin } from './url';
import { createAccountView } from './view';

export interface Tab {
  readonly id: string;
  readonly accountId: string;
  view: WebContentsView | null;
  title: string;
  url: string;
  getInfo(accountName: string, color: string, active: boolean): TabInfo;
}

export function createUnloadedTab(id: string, accountId: string, url: string, title: string): Tab {
  return {
    id,
    accountId,
    view: null,
    title,
    url,
    getInfo(accountName: string, color: string, active: boolean): TabInfo {
      const contents = this.view?.webContents;
      const alive = !!contents && !contents.isDestroyed();
      return {
        id: this.id,
        accountId: this.accountId,
        accountName,
        color,
        title: this.title,
        active,
        loaded: alive,
        canGoBack: alive ? contents!.navigationHistory.canGoBack() : false,
        canGoForward: alive ? contents!.navigationHistory.canGoForward() : false,
      };
    },
  };
}

export function loadTabView(
  tab: Tab,
  account: AccountRecord,
  onChange: () => void,
  onUrlChanged: () => void,
  onViewCreated: (webContents: WebContents) => void,
): WebContentsView {
  const view = createAccountView(account.partition, tab.url);
  tab.view = view;

  view.webContents.on('page-title-updated', (_event, title) => {
    tab.title = title;
    onChange();
  });
  view.webContents.on('did-navigate', (_event, url) => {
    if (isAllowedOrigin(url)) {
      tab.url = url;
      onUrlChanged();
    }
    onChange();
  });
  onViewCreated(view.webContents);

  return view;
}
