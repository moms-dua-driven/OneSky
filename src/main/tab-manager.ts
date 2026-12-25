import type { BrowserWindow, WebContents } from 'electron';
import type { TabInfo } from '../preload/api';
import { START_URL, TAB_BAR_HEIGHT } from './constants';
import type { AccountRecord, SavedTab } from './store';
import { createUnloadedTab, loadTabView, type Tab } from './tab';
import { isAllowedOrigin } from './url';

export class TabManager {
  private readonly tabs: Tab[] = [];
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly lastViewedAt = new Map<string, number>();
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
    private readonly onViewCreated: (webContents: WebContents) => void,
    private readonly onAllowedPopup: (accountId: string, url: string) => void,
    private suspendMinutes: number | null,
  ) {}

  openInitial(saved: readonly SavedTab[]): void {
    for (const item of saved) {
      const account = this.getAccount(item.accountId);
      if (account) {
        this.tabs.push(createUnloadedTab(item.id, item.accountId, item.url, account.name));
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

  setSuspendMinutes(minutes: number | null): void {
    this.suspendMinutes = minutes;
    this.scheduleTimers();
    this.onChange();
  }

  create(accountId: string, url: string = START_URL): void {
    const account = this.getAccount(accountId);
    if (!account) {
      throw new Error('Unknown account');
    }
    const tab = createUnloadedTab(`tab-${++this.idCounter}`, account.id, url, account.name);
    this.tabs.push(tab);
    this.select(tab.id);
    this.persist();
    this.onChange();
  }

  /** Opens a pasted sign-in link in a new tab of the chosen account; its URL is never persisted. */
  openSignInLink(accountId: string, url: string): void {
    const account = this.getAccount(accountId);
    if (!account) {
      throw new Error('Unknown account');
    }
    const tab = createUnloadedTab(`tab-${++this.idCounter}`, account.id, START_URL, account.name, false);
    this.tabs.push(tab);
    this.select(tab.id, url);
    this.persist();
    this.onChange();
  }

  select(id: string, loadUrl?: string): void {
    const tab = this.tabs.find((item) => item.id === id);
    if (!tab) {
      throw new Error('Unknown tab');
    }
    this.detach();
    this.clearTimer(id);
    this.activeId = id;
    this.ensureView(tab, loadUrl);
    this.lastViewedAt.set(id, Date.now());
    this.scheduleTimers();
    this.attach();
    this.layout();
    this.onChange();
  }

  selectIndex(index: number): void {
    const tab = this.tabs[index];
    if (tab) {
      this.select(tab.id);
    }
  }

  cycle(delta: 1 | -1): void {
    if (this.tabs.length === 0) {
      return;
    }
    const current = this.tabs.findIndex((tab) => tab.id === this.activeId);
    const next = (current + delta + this.tabs.length) % this.tabs.length;
    this.select(this.tabs[next]!.id);
  }

  closeActive(): void {
    if (this.activeId) {
      this.close(this.activeId);
    }
  }

  reloadActive(): void {
    if (this.activeId) {
      this.reload(this.activeId);
    }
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
    if (this.activeId) {
      const active = this.tabs.find((tab) => tab.id === this.activeId);
      if (active) {
        this.ensureView(active);
        this.clearTimer(active.id);
        this.lastViewedAt.set(active.id, Date.now());
        this.attach();
        this.layout();
        this.scheduleTimers();
        return;
      }
    }
    this.select(this.tabs[0]!.id);
  }

  goBack(id: string): void {
    const tab = this.requireTab(id);
    const contents = tab.view?.webContents;
    if (contents && !contents.isDestroyed() && contents.navigationHistory.canGoBack()) {
      contents.navigationHistory.goBack();
    }
  }

  goForward(id: string): void {
    const tab = this.requireTab(id);
    const contents = tab.view?.webContents;
    if (contents && !contents.isDestroyed() && contents.navigationHistory.canGoForward()) {
      contents.navigationHistory.goForward();
    }
  }

  reload(id: string): void {
    const tab = this.requireTab(id);
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.reload();
    }
  }

  setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
    if (open) {
      this.detach();
      if (!this.win.isDestroyed()) {
        this.win.webContents.focus();
      }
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
      tab.view?.setBounds(viewBounds);
    }
  }

  captureAllLiveUrls(): void {
    let changed = false;
    for (const tab of this.tabs) {
      if (this.captureLiveUrl(tab)) {
        changed = true;
      }
    }
    if (changed) {
      this.persist();
    }
  }

  dispose(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    let urlChanged = false;
    for (const tab of this.tabs) {
      if (this.captureLiveUrl(tab)) {
        urlChanged = true;
      }
      if (tab.view && !tab.view.webContents.isDestroyed()) {
        tab.view.webContents.close();
      }
      tab.view = null;
    }
    if (urlChanged) {
      this.persist();
    }
  }

  private requireTab(id: string): Tab {
    const tab = this.tabs.find((item) => item.id === id);
    if (!tab) {
      throw new Error('Unknown tab');
    }
    return tab;
  }

  private ensureView(tab: Tab, startUrl?: string): void {
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      return;
    }
    const account = this.getAccount(tab.accountId);
    if (!account) {
      return;
    }
    loadTabView(
      tab,
      account,
      {
        win: this.win,
        onChange: this.onChange,
        onUrlChanged: () => this.persist(),
        onViewCreated: this.onViewCreated,
        onAllowedPopup: (url) => this.onAllowedPopup(tab.accountId, url),
      },
      startUrl,
    );
  }

  private scheduleTimers(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
    if (this.suspendMinutes === null || this.win.isDestroyed()) {
      return;
    }
    const delayMs = this.suspendMinutes * 60_000;
    const now = Date.now();
    for (const tab of this.tabs) {
      if (tab.id === this.activeId || !tab.view) {
        continue;
      }
      const elapsed = now - (this.lastViewedAt.get(tab.id) ?? now);
      const timer = setTimeout(() => this.suspendTab(tab.id), Math.max(0, delayMs - elapsed));
      this.timers.set(tab.id, timer);
    }
  }

  private suspendTab(id: string): void {
    this.timers.delete(id);
    if (id === this.activeId) {
      return;
    }
    const tab = this.tabs.find((item) => item.id === id);
    if (!tab?.view) {
      return;
    }
    if (this.attachedId === id) {
      this.detach();
    }
    if (this.captureLiveUrl(tab)) {
      this.persist();
    }
    if (!tab.view.webContents.isDestroyed()) {
      tab.view.webContents.close();
    }
    tab.view = null;
    this.onChange();
  }

  private captureLiveUrl(tab: Tab): boolean {
    if (!tab.persistUrl || !tab.view || tab.view.webContents.isDestroyed()) {
      return false;
    }
    const currentUrl = tab.view.webContents.getURL();
    if (!isAllowedOrigin(currentUrl) || currentUrl === tab.url) {
      return false;
    }
    tab.url = currentUrl;
    return true;
  }

  private clearTimer(id: string): void {
    const timer = this.timers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }

  private removeAt(index: number): void {
    const [tab] = this.tabs.splice(index, 1);
    if (!tab) {
      return;
    }
    this.clearTimer(tab.id);
    this.lastViewedAt.delete(tab.id);
    if (this.attachedId === tab.id) {
      this.detach();
    }
    if (tab.view && !tab.view.webContents.isDestroyed()) {
      tab.view.webContents.close();
    }
    tab.view = null;
  }

  private attach(): void {
    if (this.overlayOpen || this.win.isDestroyed() || this.attachedId) {
      return;
    }
    const tab = this.tabs.find((item) => item.id === this.activeId);
    if (tab?.view) {
      this.win.contentView.addChildView(tab.view);
      this.attachedId = tab.id;
      if (!tab.view.webContents.isDestroyed()) {
        tab.view.webContents.focus();
      }
    }
  }

  private detach(): void {
    if (!this.attachedId || this.win.isDestroyed()) {
      return;
    }
    const tab = this.tabs.find((item) => item.id === this.attachedId);
    if (tab?.view) {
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
