import { contextBridge, ipcRenderer } from 'electron';
import type {
  AppState,
  ClaudeTabsApi,
  DialogKind,
  MemoryNoteMatch,
  MemoryNoteReadResult,
  MemoryStorageInfo,
  SearchState,
} from './api';

const STATE_UPDATED = 'state-updated';
const SEARCH_UPDATED = 'search-updated';
const OPEN_DIALOG = 'open-dialog';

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
  onSearchUpdated: (listener: (state: SearchState) => void) => {
    const wrapped = (_event: unknown, state: SearchState): void => {
      listener(state);
    };
    ipcRenderer.on(SEARCH_UPDATED, wrapped);
    return () => {
      ipcRenderer.removeListener(SEARCH_UPDATED, wrapped);
    };
  },
  onOpenDialog: (listener: (dialog: DialogKind) => void) => {
    const wrapped = (_event: unknown, dialog: DialogKind): void => {
      listener(dialog);
    };
    ipcRenderer.on(OPEN_DIALOG, wrapped);
    return () => {
      ipcRenderer.removeListener(OPEN_DIALOG, wrapped);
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
  openSignInLink: (accountId, url) => call('open-sign-in-link', accountId, url),
  setSuspendMinutes: (minutes) => call('set-suspend-minutes', minutes),
  setOverlayOpen: (open) => call('set-overlay-open', open),
  getSearchState: () => ipcRenderer.invoke('get-search-state') as Promise<SearchState>,
  openSearch: () => call('open-search'),
  closeSearch: () => call('close-search'),
  setSearchTopOffset: (offset) => call('set-search-top-offset', offset),
  setSearchAccounts: (accountIds) => call('set-search-accounts', accountIds),
  setSearchPage: (page) => call('set-search-page', page),
  runSearch: (query) => ipcRenderer.invoke('run-search', query) as Promise<MemoryNoteMatch[]>,
  getMemoryStorageInfo: () => ipcRenderer.invoke('get-memory-storage-info') as Promise<MemoryStorageInfo>,
  getMemoryNote: (accountId) => ipcRenderer.invoke('get-memory-note', accountId) as Promise<MemoryNoteReadResult>,
  saveMemoryNote: (accountId, text) => ipcRenderer.invoke('save-memory-note', accountId, text) as Promise<MemoryStorageInfo>,
  unlockApp: (password) => ipcRenderer.invoke('unlock-app', password) as Promise<boolean>,
  lockApp: () => call('lock-app'),
  setAppLockPassword: (newPassword, currentPassword) =>
    ipcRenderer.invoke('set-app-lock-password', newPassword, currentPassword) as Promise<boolean>,
  removeAppLockPassword: (currentPassword) => ipcRenderer.invoke('remove-app-lock-password', currentPassword) as Promise<boolean>,
};

contextBridge.exposeInMainWorld('claudeTabs', api);
