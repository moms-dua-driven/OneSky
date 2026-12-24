import { session, type BrowserWindow } from 'electron';
import type { AppState } from '../preload/api';
import { START_URL } from './constants';
import { loadData, nextAccountNumber, saveData, type AccountRecord, type DataFile } from './store';
import { TabManager } from './tab-manager';

export class AccountController {
  private data: DataFile;
  readonly tabs: TabManager;

  constructor(
    win: BrowserWindow,
    private readonly notify: (state: AppState) => void,
  ) {
    this.data = loadData();
    this.tabs = new TabManager(
      win,
      (id) => this.getAccount(id),
      () => this.data.accounts[0],
      () => this.notifyState(),
      () => this.save(),
    );
    this.tabs.openInitial(this.data.tabs);
    this.save();
    this.notifyState();
  }

  getState(): AppState {
    return {
      accounts: this.data.accounts.map((a) => ({ id: a.id, name: a.name, color: a.color })),
      tabs: this.tabs.getInfos(),
    };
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
