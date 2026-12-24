import { contextBridge, ipcRenderer } from 'electron';
import type { ClaudeTabsApi, TabInfo } from './api';

const TABS_UPDATED = 'tabs-updated';

const api: ClaudeTabsApi = {
  getTabs: () => ipcRenderer.invoke('get-tabs') as Promise<TabInfo[]>,
  selectTab: (index: number) => {
    ipcRenderer.send('select-tab', index);
  },
  onTabsUpdated: (listener: (tabs: TabInfo[]) => void) => {
    const wrapped = (_event: unknown, tabs: TabInfo[]): void => {
      listener(tabs);
    };
    ipcRenderer.on(TABS_UPDATED, wrapped);
    return () => {
      ipcRenderer.removeListener(TABS_UPDATED, wrapped);
    };
  },
};

contextBridge.exposeInMainWorld('claudeTabs', api);
