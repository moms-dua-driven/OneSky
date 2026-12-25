import { session, type BrowserWindow, type WebContents } from 'electron';
import type {
  AppState,
  DialogKind,
  MemoryNoteMatch,
  MemoryNoteReadResult,
  MemoryStorageInfo,
  SearchState,
} from '../preload/api';
import { hashPassword, verifyPassword } from './app-lock';
import { START_URL } from './constants';
import {
  decryptMemoryNote,
  encryptMemoryNote,
  getMemoryStorageInfo,
  matchNoteLines,
} from './memory-notes';
import { SearchManager } from './search-manager';
import { attachShortcuts, type ShortcutAction } from './shortcuts';
import { loadData, nextAccountNumber, saveData, type AccountRecord, type DataFile } from './store';
import { TabManager } from './tab-manager';

export class AccountController {
  private data: DataFile;
  private locked = false;
  private tabsInitialized = false;
  private readonly decryptedNotes = new Map<string, string>();
  readonly tabs: TabManager;
  readonly search: SearchManager;

  constructor(
    win: BrowserWindow,
    private readonly notify: (state: AppState) => void,
    private readonly notifySearch: (state: SearchState) => void,
    private readonly openDialog: (dialog: DialogKind) => void,
  ) {
    this.data = loadData();
    this.locked = this.data.appLock !== null;
    this.tabs = new TabManager(
      win,
      (id) => this.getAccount(id),
      () => this.data.accounts[0],
      () => this.notifyState(),
      () => this.save(),
      (webContents) => this.attachShortcutsTo(webContents),
      (accountId, url) => this.tabs.create(accountId, url),
      this.data.suspendMinutes,
    );
    this.search = new SearchManager({
      win,
      getAccounts: () => this.data.accounts,
      onStateChanged: (searchState) => this.notifySearch(searchState),
      onOpenChatTab: (accountId, url) => this.tabs.create(accountId, url),
      onViewCreated: (webContents) => this.attachShortcutsTo(webContents),
    });

    if (this.locked) {
      this.tabs.setOverlayOpen(true);
    } else {
      this.initTabsIfNeeded();
    }
    this.notifyState();
  }

  attachShortcutsTo(webContents: WebContents): void {
    attachShortcuts(webContents, (action) => this.handleShortcut(action));
  }

  isLocked(): boolean {
    return this.locked;
  }

  getState(): AppState {
    if (this.locked) {
      return {
        accounts: [],
        tabs: [],
        suspendMinutes: this.data.suspendMinutes,
        locked: true,
        hasAppLock: true,
      };
    }
    return {
      accounts: this.data.accounts.map((a) => ({ id: a.id, name: a.name, color: a.color })),
      tabs: this.tabs.getInfos(),
      suspendMinutes: this.data.suspendMinutes,
      locked: false,
      hasAppLock: this.data.appLock !== null,
    };
  }

  getSearchState(): SearchState {
    if (this.locked) {
      return {
        open: false,
        configured: false,
        query: '',
        selectedAccountIds: [],
        page: 0,
        totalPages: 1,
        panes: [],
      };
    }
    return this.search.getState();
  }

  openSearch(): void {
    if (this.locked) {
      return;
    }
    this.tabs.setOverlayOpen(true);
    this.search.openSearch();
  }

  closeSearch(): void {
    this.search.closeSearch();
    if (!this.locked) {
      this.tabs.setOverlayOpen(false);
    }
  }

  setOverlayOpen(open: boolean): void {
    if (this.locked) {
      return;
    }
    if (this.search.isOpen()) {
      this.search.setOverlayOpen(open);
      if (open) {
        this.tabs.setOverlayOpen(true);
      }
      return;
    }
    this.tabs.setOverlayOpen(open);
  }

  async runSearch(query: string): Promise<MemoryNoteMatch[]> {
    if (this.locked) {
      return [];
    }
    await this.loadAllDecryptedNotes();
    if (this.locked) {
      return [];
    }
    const selectedIds = this.search.isOpen()
      ? new Set(this.search.getSelectedAccountIds())
      : undefined;
    const matches = matchNoteLines(this.data.accounts, this.decryptedNotes, query, selectedIds);
    if (!this.search.isOpen()) {
      this.tabs.setOverlayOpen(true);
    }
    void this.search.runSearch(query);
    return matches;
  }

  async getMemoryStorageInfo(): Promise<MemoryStorageInfo> {
    return getMemoryStorageInfo();
  }

  async getMemoryNote(accountId: string): Promise<MemoryNoteReadResult> {
    this.requireAccount(accountId);
    const cached = this.decryptedNotes.get(accountId);
    if (cached !== undefined) {
      return { text: cached, decryptFailed: false };
    }
    const encoded = this.data.notes[accountId];
    if (!encoded) {
      return { text: '', decryptFailed: false };
    }
    try {
      const { text, shouldReEncrypt } = await decryptMemoryNote(encoded);
      if (this.locked) {
        return { text: '', decryptFailed: false };
      }
      this.decryptedNotes.set(accountId, text);
      if (shouldReEncrypt) {
        await this.reEncryptNote(accountId, text);
      }
      return { text, decryptFailed: false };
    } catch {
      return { text: '', decryptFailed: true };
    }
  }

  async saveMemoryNote(accountId: string, text: string): Promise<MemoryStorageInfo> {
    this.requireAccount(accountId);
    const info = await getMemoryStorageInfo();
    if (text.trim().length === 0) {
      delete this.data.notes[accountId];
      this.decryptedNotes.delete(accountId);
      this.save();
      return info;
    }
    const encoded = await encryptMemoryNote(text);
    this.data.notes[accountId] = encoded;
    if (!this.locked) {
      this.decryptedNotes.set(accountId, text);
    }
    this.save();
    return info;
  }

  async unlockApp(password: string): Promise<boolean> {
    if (!this.data.appLock) {
      this.locked = false;
      this.initTabsIfNeeded();
      this.tabs.setOverlayOpen(false);
      this.notifyState();
      return true;
    }
    const ok = await verifyPassword(password, this.data.appLock);
    if (!ok) {
      return false;
    }
    this.locked = false;
    this.initTabsIfNeeded();
    this.tabs.setOverlayOpen(false);
    this.notifyState();
    return true;
  }

  lockApp(): void {
    if (!this.data.appLock) {
      this.setOverlayOpen(true);
      this.openDialog('lock');
      return;
    }
    this.locked = true;
    this.decryptedNotes.clear();
    this.search.closeSearch();
    this.tabs.setOverlayOpen(true);
    this.notifyState();
    this.notifySearch(this.getSearchState());
  }

  async setAppLockPassword(newPassword: string, currentPassword?: string): Promise<boolean> {
    if (this.data.appLock) {
      const ok = await verifyPassword(currentPassword ?? '', this.data.appLock);
      if (!ok) {
        return false;
      }
    }
    this.data.appLock = await hashPassword(newPassword);
    this.save();
    this.notifyState();
    return true;
  }

  async removeAppLockPassword(currentPassword: string): Promise<boolean> {
    if (!this.data.appLock) {
      return true;
    }
    const ok = await verifyPassword(currentPassword, this.data.appLock);
    if (!ok) {
      return false;
    }
    this.data.appLock = null;
    this.locked = false;
    this.save();
    this.notifyState();
    return true;
  }

  saveLiveUrls(): void {
    if (this.tabsInitialized) {
      this.tabs.captureAllLiveUrls();
      this.save();
    }
  }

  dispose(): void {
    this.decryptedNotes.clear();
    this.search.dispose();
    this.tabs.dispose();
  }

  layout(): void {
    this.tabs.layout();
    this.search.layout();
  }

  setSuspendMinutes(minutes: number | null): void {
    this.data.suspendMinutes = minutes;
    this.save();
    this.tabs.setSuspendMinutes(minutes);
  }

  openSignInLink(accountId: string, url: string): void {
    this.tabs.openSignInLink(accountId, url);
  }

  addAccount(name: string, color: string): void {
    const number = nextAccountNumber(this.data.accounts);
    const id = `account-${number}`;
    const account: AccountRecord = {
      id,
      name,
      color,
      partition: `persist:${id}`,
    };
    this.data.accounts.push(account);
    this.save();
    this.notifyState();
    this.search.syncAccounts();
  }

  renameAccount(id: string, name: string): void {
    const account = this.requireAccount(id);
    account.name = name;
    this.save();
    this.notifyState();
    this.search.syncAccounts();
  }

  setAccountColor(id: string, color: string): void {
    const account = this.requireAccount(id);
    account.color = color;
    this.save();
    this.notifyState();
    this.search.syncAccounts();
  }

  async logoutAccount(id: string): Promise<void> {
    const account = this.requireAccount(id);
    this.search.removeAccount(id);
    this.tabs.closeAccountTabs(id);
    await session.fromPartition(account.partition).clearStorageData();
    if (this.locked) {
      return;
    }
    this.tabs.create(id, START_URL);
  }

  async deleteAccount(id: string): Promise<void> {
    if (this.data.accounts.length <= 1) {
      throw new Error('Cannot delete the last account');
    }
    const account = this.requireAccount(id);
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id);
    delete this.data.notes[id];
    this.decryptedNotes.delete(id);
    this.search.removeAccount(id);
    this.tabs.closeAccountTabs(id);
    await session.fromPartition(account.partition).clearStorageData();
    if (!this.locked) {
      this.tabs.ensureActiveTab();
    }
    this.save();
    this.notifyState();
  }

  private initTabsIfNeeded(): void {
    if (this.tabsInitialized) {
      return;
    }
    this.tabsInitialized = true;
    this.tabs.openInitial(this.data.tabs);
    this.save();
  }

  private async loadAllDecryptedNotes(): Promise<void> {
    for (const account of this.data.accounts) {
      if (this.locked) {
        return;
      }
      if (this.decryptedNotes.has(account.id)) {
        continue;
      }
      const encoded = this.data.notes[account.id];
      if (!encoded) {
        continue;
      }
      try {
        const { text, shouldReEncrypt } = await decryptMemoryNote(encoded);
        if (this.locked) {
          return;
        }
        this.decryptedNotes.set(account.id, text);
        if (shouldReEncrypt) {
          await this.reEncryptNote(account.id, text);
        }
      } catch {
        // Leave unreadable ciphertext untouched; user can clear or re-save in the Notes dialog.
      }
    }
  }

  private async reEncryptNote(accountId: string, text: string): Promise<void> {
    if (this.locked) {
      return;
    }
    try {
      this.data.notes[accountId] = await encryptMemoryNote(text);
      this.save();
    } catch {
      // Keep the existing encrypted note if re-encryption fails.
    }
  }

  private handleShortcut(action: ShortcutAction): void {
    if (this.locked) {
      return;
    }
    if (action === 'lock') {
      this.lockApp();
      return;
    }
    if (action === 'search') {
      if (this.search.isOpen()) {
        this.closeSearch();
      } else {
        this.openSearch();
        this.openDialog('search');
      }
      return;
    }
    if (this.search.isOpen()) {
      this.closeSearch();
    }
    if (action === 'new-tab') {
      this.tabs.setOverlayOpen(true);
      this.openDialog('new-tab');
      return;
    }
    if (action === 'close-tab') {
      this.tabs.closeActive();
      return;
    }
    if (action === 'next-tab') {
      this.tabs.cycle(1);
      return;
    }
    if (action === 'prev-tab') {
      this.tabs.cycle(-1);
      return;
    }
    if (action === 'reload') {
      this.tabs.reloadActive();
      return;
    }
    this.tabs.selectIndex(Number(action.slice('jump:'.length)));
  }

  private getAccount(id: string): AccountRecord | undefined {
    return this.data.accounts.find((a) => a.id === id);
  }

  private requireAccount(id: string): AccountRecord {
    const account = this.getAccount(id);
    if (!account) {
      throw new Error('Unknown account');
    }
    return account;
  }

  private save(): void {
    if (this.tabsInitialized) {
      this.data.tabs = this.tabs.savedTabs();
    }
    saveData(this.data);
  }

  private notifyState(): void {
    this.notify(this.getState());
  }
}
