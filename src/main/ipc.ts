import { ipcMain, type BrowserWindow } from 'electron';
import type { AppState, DialogKind } from '../preload/api';
import type { AccountController } from './accounts';
import { isValidHexColor } from './store';
import { parseSignInLink } from './url';

export const STATE_UPDATED = 'state-updated';
export const OPEN_DIALOG = 'open-dialog';

function requireName(value: unknown): string {
  if (typeof value !== 'string') {
    throw new Error('Invalid name');
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 60) {
    throw new Error('Invalid name');
  }
  return trimmed;
}

function requireColor(value: unknown): string {
  if (typeof value !== 'string' || !isValidHexColor(value)) {
    throw new Error('Invalid color');
  }
  return value;
}

function requireId(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(value)) {
    throw new Error('Invalid id');
  }
  return value;
}

function requireIndex(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error('Invalid index');
  }
  return value;
}

export function registerIpc(win: BrowserWindow, controller: AccountController): void {
  const handle = (channel: string, fn: (args: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (win.isDestroyed() || event.sender !== win.webContents) {
        throw new Error('Unauthorized sender');
      }
      return fn(args);
    });
  };

  handle('get-state', () => controller.getState());
  handle('select-tab', ([id]) => controller.tabs.select(requireId(id)));
  handle('close-tab', ([id]) => controller.tabs.close(requireId(id)));
  handle('reorder-tab', ([from, to]) => controller.tabs.reorder(requireIndex(from), requireIndex(to)));
  handle('new-tab', ([accountId]) => controller.tabs.create(requireId(accountId)));
  handle('go-back', ([id]) => controller.tabs.goBack(requireId(id)));
  handle('go-forward', ([id]) => controller.tabs.goForward(requireId(id)));
  handle('reload', ([id]) => controller.tabs.reload(requireId(id)));
  handle('add-account', ([name, color]) => controller.addAccount(requireName(name), requireColor(color)));
  handle('rename-account', ([id, name]) => controller.renameAccount(requireId(id), requireName(name)));
  handle('set-account-color', ([id, color]) => controller.setAccountColor(requireId(id), requireColor(color)));
  handle('logout-account', ([id]) => controller.logoutAccount(requireId(id)));
  handle('delete-account', ([id]) => controller.deleteAccount(requireId(id)));
  handle('set-suspend-minutes', ([minutes]) => {
    if (minutes !== null && (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1 || minutes > 1440)) {
      throw new Error('Invalid suspend interval');
    }
    controller.setSuspendMinutes(minutes);
  });
  handle('open-sign-in-link', ([accountId, url]) => {
    const link = parseSignInLink(url);
    if (!link) {
      throw new Error('Only https://claude.ai/ links are allowed');
    }
    controller.openSignInLink(requireId(accountId), link);
  });
  handle('set-overlay-open', ([open]) => {
    if (typeof open !== 'boolean') {
      throw new Error('Invalid overlay state');
    }
    controller.tabs.setOverlayOpen(open);
  });
}

export function pushState(win: BrowserWindow, state: AppState): void {
  if (!win.isDestroyed()) {
    win.webContents.send(STATE_UPDATED, state);
  }
}

export function pushOpenDialog(win: BrowserWindow, dialog: DialogKind): void {
  if (!win.isDestroyed()) {
    win.webContents.send(OPEN_DIALOG, dialog);
  }
}
