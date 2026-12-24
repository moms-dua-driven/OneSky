import { session, type BrowserWindow, type WebContents } from 'electron';
import type { AppState, DialogKind } from '../preload/api';
import { START_URL } from './constants';
import { attachShortcuts, type ShortcutAction } from './shortcuts';
import { loadData, nextAccountNumber, saveData, type AccountRecord, type DataFile } from './store';
import { TabManager } from './tab-manager';

export class AccountController {
  private data: DataFile;
  readonly tabs: TabManager;

  constructor(
    win: BrowserWindow,
    private readonly notify: (state: AppState) => void,
    private readonly openDialog: (dialog: DialogKind) => void,
  ) {
    this.data = loadData();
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
    this.tabs.openInitial(this.data.tabs);
    this.save();
    this.notifyState();
  }

  attachShortcutsTo(webContents: WebContents): void {
    attachShortcuts(webContents, (action) => this.handleShortcut(action));
  }

  getState(): AppState {
    return {
      accounts: this.data.accounts.map((a) => ({ id: a.id, name: a.name, color: a.color })),
      tabs: this.tabs.getInfos(),
      suspendMinutes: this.data.suspendMinutes,
    };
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
  }

  renameAccount(id: string, name: string): void {
    const account = this.requireAccount(id);
    account.name = name;
    this.save();
    this.notifyState();
  }

  setAccountColor(id: string, color: string): void {
    const account = this.requireAccount(id);
    account.color = color;
    this.save();
    this.notifyState();
  }

  async logoutAccount(id: string): Promise<void> {
    const account = this.requireAccount(id);
    this.tabs.closeAccountTabs(id);
    await session.fromPartition(account.partition).clearStorageData();
    this.tabs.create(id, START_URL);
  }

  async deleteAccount(id: string): Promise<void> {
    if (this.data.accounts.length <= 1) {
      throw new Error('Cannot delete the last account');
    }
    const account = this.requireAccount(id);
    this.data.accounts = this.data.accounts.filter((a) => a.id !== id);
    this.tabs.closeAccountTabs(id);
    await session.fromPartition(account.partition).clearStorageData();
    this.tabs.ensureActiveTab();
    this.save();
    this.notifyState();
  }

  private handleShortcut(action: ShortcutAction): void {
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
    this.data.tabs = this.tabs.savedTabs();
    saveData(this.data);
  }

  private notifyState(): void {
    this.notify(this.getState());
  }
}
