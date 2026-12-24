import { contextBridge, ipcRenderer } from 'electron';
import type { AppState, ClaudeTabsApi } from './api';

const STATE_UPDATED = 'state-updated';

const call = (channel: string, ...args: unknown[]): Promise<void> =>
  ipcRenderer.invoke(channel, ...args) as Promise<void>;

const api: ClaudeTabsApi = {
  getState: () => ipcRenderer.invoke('get-state') as Promise<AppState>,
  onStateUpdated: (listener: (state: AppState) => void) => {
    const wrapped = (_event: unknown, state: AppState): void => {
      listener(state);
    };
    ipcRenderer.on(STATE_UPDATED, wrapped);
    return () => {
      ipcRenderer.removeListener(STATE_UPDATED, wrapped);
    };
  },
  selectTab: (id) => call('select-tab', id),
  closeTab: (id) => call('close-tab', id),
  reorderTab: (fromIndex, toIndex) => call('reorder-tab', fromIndex, toIndex),
  newTab: (accountId) => call('new-tab', accountId),
  goBack: (tabId) => call('go-back', tabId),
  goForward: (tabId) => call('go-forward', tabId),
  reload: (tabId) => call('reload', tabId),
  addAccount: (name, color) => call('add-account', name, color),
  renameAccount: (id, name) => call('rename-account', id, name),
  setAccountColor: (id, color) => call('set-account-color', id, color),
  logoutAccount: (id) => call('logout-account', id),
  deleteAccount: (id) => call('delete-account', id),
  setOverlayOpen: (open) => call('set-overlay-open', open),
};

contextBridge.exposeInMainWorld('claudeTabs', api);
