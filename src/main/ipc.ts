import { ipcMain, type BrowserWindow } from 'electron';
import type { AppState, DialogKind, SearchState } from '../preload/api';
import type { AccountController } from './accounts';
import { isValidHexColor } from './store';
import { parseSignInLink } from './url';

export const STATE_UPDATED = 'state-updated';
export const SEARCH_UPDATED = 'search-updated';
export const OPEN_DIALOG = 'open-dialog';

const MAX_NOTE_LENGTH = 200_000;
const MAX_SEARCH_QUERY_LENGTH = 500;
const MAX_PASSWORD_LENGTH = 256;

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

function requireString(value: unknown, maxLength: number, label: string): string {
  if (typeof value !== 'string' || value.length > maxLength) {
    throw new Error(`Invalid ${label}`);
  }
  return value;
}

function requireIdList(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 100) {
    throw new Error('Invalid account list');
  }
  return value.map((item) => requireId(item));
}

export function registerIpc(win: BrowserWindow, controller: AccountController): void {
  const handle = (channel: string, fn: (args: unknown[]) => unknown, allowWhenLocked = false): void => {
    ipcMain.handle(channel, (event, ...args: unknown[]) => {
      if (win.isDestroyed() || event.sender !== win.webContents) {
        throw new Error('Unauthorized sender');
      }
      if (!allowWhenLocked && controller.isLocked()) {
        throw new Error('App is locked');
      }
      return fn(args);
    });
  };

  handle('get-state', () => controller.getState(), true);
  handle('unlock-app', ([password]) => controller.unlockApp(requireString(password, MAX_PASSWORD_LENGTH, 'password')), true);
  handle('get-search-state', () => controller.getSearchState(), true);
  handle('set-overlay-open', ([open]) => {
    if (typeof open !== 'boolean') {
      throw new Error('Invalid overlay state');
    }
    controller.setOverlayOpen(open);
  }, true);

  handle('select-tab', ([id]) => {
    if (controller.search.isOpen()) {
      controller.closeSearch();
    }
    controller.tabs.select(requireId(id));
  });
  handle('close-tab', ([id]) => controller.tabs.close(requireId(id)));
  handle('reorder-tab', ([from, to]) => controller.tabs.reorder(requireIndex(from), requireIndex(to)));
  handle('new-tab', ([accountId]) => {
    if (controller.search.isOpen()) {
      controller.closeSearch();
    }
    controller.tabs.create(requireId(accountId));
  });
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
    if (controller.search.isOpen()) {
      controller.closeSearch();
    }
    controller.openSignInLink(requireId(accountId), link);
  });

  handle('open-search', () => controller.openSearch());
  handle('close-search', () => controller.closeSearch());
  handle('set-search-top-offset', ([offset]) => {
    if (typeof offset !== 'number' || !Number.isFinite(offset) || offset < 0 || offset > 4000) {
      throw new Error('Invalid offset');
    }
    controller.search.setTopOffset(offset);
  });
  handle('set-search-accounts', ([ids]) => controller.search.setSelectedAccounts(requireIdList(ids)));
  handle('set-search-page', ([page]) => controller.search.setPage(requireIndex(page)));
  handle('run-search', ([query]) => controller.runSearch(requireString(query, MAX_SEARCH_QUERY_LENGTH, 'query')));

  handle('get-memory-storage-info', () => controller.getMemoryStorageInfo());
  handle('get-memory-note', ([accountId]) => controller.getMemoryNote(requireId(accountId)));
  handle('save-memory-note', ([accountId, text]) =>
    controller.saveMemoryNote(requireId(accountId), requireString(text, MAX_NOTE_LENGTH, 'note')));

  handle('lock-app', () => controller.lockApp());
  handle('set-app-lock-password', ([newPassword, currentPassword]) =>
    controller.setAppLockPassword(
      requireString(newPassword, MAX_PASSWORD_LENGTH, 'password'),
      currentPassword === undefined ? undefined : requireString(currentPassword, MAX_PASSWORD_LENGTH, 'current password'),
    ));
  handle('remove-app-lock-password', ([password]) =>
    controller.removeAppLockPassword(requireString(password, MAX_PASSWORD_LENGTH, 'password')));
}

export function pushState(win: BrowserWindow, state: AppState): void {
  if (!win.isDestroyed()) {
    win.webContents.send(STATE_UPDATED, state);
  }
}

export function pushSearchState(win: BrowserWindow, state: SearchState): void {
  if (!win.isDestroyed()) {
    win.webContents.send(SEARCH_UPDATED, state);
  }
}

export function pushOpenDialog(win: BrowserWindow, dialog: DialogKind): void {
  if (!win.isDestroyed()) {
    win.webContents.send(OPEN_DIALOG, dialog);
  }
}
