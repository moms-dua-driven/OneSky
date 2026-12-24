import type { BrowserWindow } from 'electron';
import type { TabInfo } from '../preload/api';
import { START_URL, TAB_BAR_HEIGHT } from './constants';
import type { AccountRecord, SavedTab } from './store';
import { createTab, type Tab } from './tab';

export class TabManager {
  private readonly tabs: Tab[] = [];
  private activeId: string | null = null;
  private attachedId: string | null = null;
  private overlayOpen = false;
  private idCounter = 0;

  constructor(
    private readonly win: BrowserWindow,
    private readonly getAccount: (id: string) => AccountRecord | undefined,
    private readonly firstAccount: () => AccountRecord | undefined,
    private readonly onChange: () => void,
    private readonly onPersist: (tabs: SavedTab[]) => void,
  ) {}

  openInitial(saved: readonly SavedTab[]): void {
    for (const item of saved) {
      const account = this.getAccount(item.accountId);
      if (account) {
        this.tabs.push(createTab(item.id, account, item.url, this.onChange));
        this.idCounter = Math.max(this.idCounter, this.numericId(item.id));
      }
    }
    if (this.tabs.length === 0) {
      const first = this.firstAccount();
      if (first) {
        this.create(first.id, START_URL);
        return;
      }
    }
    this.select(this.tabs[0]!.id);
    this.layout();
  }

  getInfos(): TabInfo[] {
    return this.tabs.map((tab) => {
      const account = this.getAccount(tab.accountId);
      return tab.getInfo(account?.name ?? tab.accountId, account?.color ?? '#888888', tab.id === this.activeId);
    });
  }

  savedTabs(): SavedTab[] {
    return this.tabs.map((tab) => ({ id: tab.id, accountId: tab.accountId, url: tab.url }));
  }

  create(accountId: string, url: string = START_URL): void {
    const account = this.getAccount(accountId);
    if (!account) {
      throw new Error('Unknown account');
    }
    const tab = createTab(`tab-${++this.idCounter}`, account, url, this.onChange);
    this.tabs.push(tab);
    this.select(tab.id);
    this.persist();
    this.onChange();
  }

  select(id: string): void {
    if (!this.tabs.some((tab) => tab.id === id)) {
      throw new Error('Unknown tab');
    }
    this.detach();
    this.activeId = id;
    this.attach();
    this.layout();
    this.onChange();
  }

  close(id: string): void {
    const index = this.tabs.findIndex((tab) => tab.id === id);
    if (index < 0) {
      throw new Error('Unknown tab');
    }
    this.removeAt(index);
    this.ensureActiveTab();
    this.layout();
    this.persist();
    this.onChange();
  }

  reorder(fromIndex: number, toIndex: number): void {
    if (fromIndex < 0 || fromIndex >= this.tabs.length || toIndex < 0 || toIndex >= this.tabs.length) {
      throw new Error('Invalid tab index');
    }
    if (fromIndex === toIndex) {
      return;
    }
    const [moved] = this.tabs.splice(fromIndex, 1);
    if (!moved) {
      return;
    }
    this.tabs.splice(toIndex, 0, moved);
    this.layout();
    this.persist();
    this.onChange();
  }

  closeAccountTabs(accountId: string): void {
    let removed = false;
    for (let i = this.tabs.length - 1; i >= 0; i -= 1) {
      if (this.tabs[i]?.accountId === accountId) {
        this.removeAt(i);
        removed = true;
      }
    }
    if (removed) {
      if (!this.activeId || !this.tabs.some((tab) => tab.id === this.activeId)) {
        this.activeId = null;
      }
      this.persist();
      this.onChange();
    }
  }

  ensureActiveTab(): void {
    if (this.tabs.length === 0) {
      const account = this.firstAccount();
      if (account) {
        this.create(account.id, START_URL);
        return;
      }
      this.activeId = null;
      return;
    }
    if (this.activeId && this.tabs.some((tab) => tab.id === this.activeId)) {
      this.attach();
      this.layout();
      return;
    }
    this.select(this.tabs[0]!.id);
  }

  goBack(id: string): void {
    const tab = this.requireTab(id);
    if (tab.view.webContents.navigationHistory.canGoBack()) {
      tab.view.webContents.navigationHistory.goBack();
    }
  }

  goForward(id: string): void {
    const tab = this.requireTab(id);
    if (tab.view.webContents.navigationHistory.canGoForward()) {
      tab.view.webContents.navigationHistory.goForward();
    }
  }

  reload(id: string): void {
    const tab = this.requireTab(id);
    if (!tab.view.webContents.isDestroyed()) {
      tab.view.webContents.reload();
    }
  }

  setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
    if (open) {
      this.detach();
    } else {
      this.attach();
      this.layout();
    }
  }

  layout(): void {
    if (this.win.isDestroyed()) {
      return;
    }
    const bounds = this.win.getContentBounds();
    const viewBounds = {
      x: 0,
      y: TAB_BAR_HEIGHT,
      width: Math.max(0, bounds.width),
      height: Math.max(0, bounds.height - TAB_BAR_HEIGHT),
    };
    for (const tab of this.tabs) {
      tab.view.setBounds(viewBounds);
    }
  }

  dispose(): void {
    for (const tab of this.tabs) {
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
    }
  }

  private requireTab(id: string): Tab {
    const tab = this.tabs.find((item) => item.id === id);
    if (!tab) {
      throw new Error('Unknown tab');
    }
    return tab;
  }

  private removeAt(index: number): void {
    const [tab] = this.tabs.splice(index, 1);
    if (!tab) {
      return;
    }
    if (this.attachedId === tab.id) {
      this.detach();
    }
    if (!tab.view.webContents.isDestroyed()) {
      tab.view.webContents.close();
    }
  }

  private attach(): void {
    if (this.overlayOpen || this.win.isDestroyed() || this.attachedId) {
      return;
    }
    const tab = this.tabs.find((item) => item.id === this.activeId);
    if (tab) {
      this.win.contentView.addChildView(tab.view);
      this.attachedId = tab.id;
    }
  }

  private detach(): void {
    if (!this.attachedId || this.win.isDestroyed()) {
      return;
    }
    const tab = this.tabs.find((item) => item.id === this.attachedId);
    if (tab) {
      this.win.contentView.removeChildView(tab.view);
    }
    this.attachedId = null;
  }

  private persist(): void {
    this.onPersist(this.savedTabs());
  }

  private numericId(id: string): number {
    const match = /^tab-(\d+)$/.exec(id);
    return match ? Number(match[1]) : 0;
  }
}
