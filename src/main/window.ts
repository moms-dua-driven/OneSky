import { BrowserWindow } from 'electron';
import * as path from 'node:path';
import type { TabInfo } from '../preload/api';
import { FIXED_TABS, TAB_BAR_HEIGHT } from './constants';
import { pushTabs, registerIpc } from './ipc';
import { createTab, type Tab } from './tab';

export function createMainWindow(): BrowserWindow {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 640,
    minHeight: 480,
    show: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  const tabs: Tab[] = FIXED_TABS.map((spec) => createTab(spec, () => notifyTabs()));
  let activeIndex = 0;
  let attachedIndex = -1;

  const getTabs = (): TabInfo[] => tabs.map((tab, index) => tab.getInfo(index === activeIndex));

  function notifyTabs(): void {
    pushTabs(win, getTabs());
  }

  const layout = (): void => {
    if (win.isDestroyed()) {
      return;
    }
    const bounds = win.getContentBounds();
    const viewBounds = {
      x: 0,
      y: TAB_BAR_HEIGHT,
      width: Math.max(0, bounds.width),
      height: Math.max(0, bounds.height - TAB_BAR_HEIGHT),
    };
    for (const tab of tabs) {
      tab.view.setBounds(viewBounds);
    }
  };

  const selectTab = (index: number): void => {
    if (win.isDestroyed() || index < 0 || index >= tabs.length) {
      return;
    }
    if (attachedIndex >= 0 && attachedIndex !== index) {
      win.contentView.removeChildView(tabs[attachedIndex]!.view);
    }
    activeIndex = index;
    win.contentView.addChildView(tabs[index]!.view);
    attachedIndex = index;
    layout();
    notifyTabs();
  };

  registerIpc(win, getTabs, selectTab);
  win.on('resize', layout);
  win.on('show', layout);
  win.on('closed', () => {
    for (const tab of tabs) {
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    }
  });

  void win.loadFile(path.join(__dirname, '../ui/index.html')).then(
    () => {
      selectTab(0);
    },
    (error: unknown) => {
      console.error('Failed to load app UI:', error);
    },
  );
  layout();

  return win;
}
