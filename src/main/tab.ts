import type { BrowserWindow, WebContents, WebContentsView } from 'electron';
import type { TabInfo } from '../preload/api';
import type { AccountRecord } from './store';
import { isAllowedOrigin } from './url';
import { createAccountView, type ViewCallbacks } from './view';

export interface Tab {
  readonly id: string;
  readonly accountId: string;
  view: WebContentsView | null;
  title: string;
  url: string;
  /** False for tabs opened from a pasted sign-in link, whose URL must never be saved. */
  readonly persistUrl: boolean;
  getInfo(accountName: string, color: string, active: boolean): TabInfo;
}

export interface LoadTabViewHooks extends ViewCallbacks {
  win: BrowserWindow;
  onChange: () => void;
  onUrlChanged: () => void;
  onViewCreated: (webContents: WebContents) => void;
}

export function createUnloadedTab(
  id: string,
  accountId: string,
  url: string,
  title: string,
  persistUrl = true,
): Tab {
  return {
    id,
    accountId,
    view: null,
    title,
    url,
    persistUrl,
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

function syncTabUrl(tab: Tab, url: string, hooks: LoadTabViewHooks): void {
  if (isAllowedOrigin(url) && tab.persistUrl && tab.url !== url) {
    tab.url = url;
    hooks.onUrlChanged();
  }
}

export function loadTabView(
  tab: Tab,
  account: AccountRecord,
  hooks: LoadTabViewHooks,
  startUrl: string = tab.url,
): WebContentsView {
  const view = createAccountView(account.partition, startUrl, hooks.win, hooks);
  tab.view = view;

  view.webContents.on('page-title-updated', (_event, title) => {
    tab.title = title;
    hooks.onChange();
  });
  view.webContents.on('did-navigate', (_event, url) => {
    syncTabUrl(tab, url, hooks);
    hooks.onChange();
  });
  view.webContents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) {
      syncTabUrl(tab, url, hooks);
      hooks.onChange();
    }
  });
  hooks.onViewCreated(view.webContents);

  return view;
}
