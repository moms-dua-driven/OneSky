import { BrowserWindow } from 'electron';
import * as path from 'node:path';
import { AccountController } from './accounts';
import { pushOpenDialog, pushSearchState, pushState, registerIpc } from './ipc';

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

  const controller = new AccountController(
    win,
    (state) => pushState(win, state),
    (searchState) => pushSearchState(win, searchState),
    (dialog) => pushOpenDialog(win, dialog),
  );
  controller.attachShortcutsTo(win.webContents);
  registerIpc(win, controller);

  win.on('resize', () => controller.layout());
  win.on('show', () => controller.layout());
  win.on('close', () => controller.saveLiveUrls());
  win.on('closed', () => controller.dispose());

  void win.loadFile(path.join(__dirname, '../ui/index.html')).catch((error: unknown) => {
    console.error('Failed to load app UI:', error);
  });

  return win;
}
