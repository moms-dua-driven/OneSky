import { ipcMain, type BrowserWindow } from 'electron';
import type { TabInfo } from '../preload/api';

export const TABS_UPDATED = 'tabs-updated';

export function registerIpc(
  win: BrowserWindow,
  getTabs: () => TabInfo[],
  selectTab: (index: number) => void,
): void {
  const isAppSender = (event: Electron.IpcMainEvent | Electron.IpcMainInvokeEvent): boolean => {
    return !win.isDestroyed() && event.sender === win.webContents;
  };

  ipcMain.handle('get-tabs', (event) => {
    if (!isAppSender(event)) {
      throw new Error('Unauthorized sender');
    }
    return getTabs();
  });

  ipcMain.on('select-tab', (event, index: unknown) => {
    if (!isAppSender(event)) {
      return;
    }
    if (typeof index !== 'number' || !Number.isInteger(index)) {
      return;
    }
    selectTab(index);
  });
}

export function pushTabs(win: BrowserWindow, tabs: TabInfo[]): void {
  if (!win.isDestroyed()) {
    win.webContents.send(TABS_UPDATED, tabs);
  }
}
