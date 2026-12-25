import type { BrowserWindow, WebContents, WebContentsView } from 'electron';
import type { SearchPaneState, SearchPaneStatus, SearchState } from '../preload/api';
import {
  isChatResultUrl,
  isSearchConfigured,
  resolveSearchBaseUrl,
  SEARCH_BOX_SELECTOR,
  SEARCH_PANES_PER_PAGE,
} from './search-config';
import { buildFocusSearchBoxScript } from './search-focus';
import type { AccountRecord } from './store';
import { createAccountView } from './view';

interface SearchPane {
  readonly accountId: string;
  view: WebContentsView;
  status: SearchPaneStatus;
  loading: boolean;
  returning: boolean;
  pendingQuery: string | null;
}

export interface SearchManagerHooks {
  win: BrowserWindow;
  getAccounts: () => readonly AccountRecord[];
  onStateChanged: (state: SearchState) => void;
  onOpenChatTab: (accountId: string, url: string) => void;
  onViewCreated: (webContents: WebContents) => void;
}

export class SearchManager {
  private open = false;
  private overlayOpen = false;
  private hasUserSelection = false;
  private query = '';
  private selectedAccountIds: string[] = [];
  private page = 0;
  private topOffset = 140;
  private searchRunId = 0;
  private readonly panes = new Map<string, SearchPane>();

  constructor(private readonly hooks: SearchManagerHooks) {}

  isOpen(): boolean {
    return this.open;
  }

  getSelectedAccountIds(): readonly string[] {
    return this.selectedAccountIds;
  }

  /** Pure read — never mutates state. */
  getState(): SearchState {
    const accounts = this.hooks.getAccounts();
    const validIds = new Set(accounts.map((a) => a.id));
    const effectiveSelected = this.selectedAccountIds.filter((id) => validIds.has(id));
    const totalPages = Math.max(1, Math.ceil(effectiveSelected.length / SEARCH_PANES_PER_PAGE));
    const clampedPage = Math.min(Math.max(0, this.page), totalPages - 1);
    const start = clampedPage * SEARCH_PANES_PER_PAGE;
    const visibleIds = effectiveSelected.slice(start, start + SEARCH_PANES_PER_PAGE);

    const panes: SearchPaneState[] = [];
    for (const id of visibleIds) {
      const account = accounts.find((a) => a.id === id);
      if (!account) {
        continue;
      }
      const pane = this.panes.get(id);
      panes.push({
        accountId: account.id,
        accountName: account.name,
        color: account.color,
        status: pane?.status ?? (isSearchConfigured() ? 'idle' : 'unconfigured'),
      });
    }

    return {
      open: this.open,
      configured: isSearchConfigured(),
      query: this.query,
      selectedAccountIds: effectiveSelected,
      page: clampedPage,
      totalPages,
      panes,
    };
  }

  openSearch(): void {
    this.open = true;
    this.overlayOpen = false;
    if (!this.hasUserSelection) {
      this.selectedAccountIds = this.hooks.getAccounts().map((a) => a.id);
      this.hasUserSelection = true;
    } else {
      this.pruneDeletedAccounts();
    }
    this.syncViews();
    this.notify();
  }

  closeSearch(): void {
    if (!this.open && this.panes.size === 0) {
      return;
    }
    this.open = false;
    this.overlayOpen = false;
    this.searchRunId += 1;
    this.disposeViews();
    this.notify();
  }

  setOverlayOpen(open: boolean): void {
    this.overlayOpen = open;
    if (!this.open || this.hooks.win.isDestroyed()) {
      return;
    }
    if (open) {
      for (const pane of this.panes.values()) {
        this.hooks.win.contentView.removeChildView(pane.view);
      }
      this.hooks.win.webContents.focus();
    } else {
      for (const id of this.visibleAccountIds()) {
        const pane = this.panes.get(id);
        if (pane && !pane.view.webContents.isDestroyed()) {
          this.hooks.win.contentView.addChildView(pane.view);
        }
      }
      this.layout();
    }
  }

  removeAccount(accountId: string): void {
    this.selectedAccountIds = this.selectedAccountIds.filter((id) => id !== accountId);
    const pane = this.panes.get(accountId);
    if (pane) {
      this.destroyPane(pane);
      this.panes.delete(accountId);
    }
    if (this.open) {
      this.clampPage();
      this.syncViews();
    }
    this.notify();
  }

  syncAccounts(): void {
    this.pruneDeletedAccounts();
    if (this.open) {
      this.clampPage();
      this.syncViews();
    }
    this.notify();
  }

  setTopOffset(offset: number): void {
    if (!Number.isFinite(offset) || offset < 0) {
      return;
    }
    this.topOffset = Math.round(offset);
    this.layout();
  }

  setSelectedAccounts(accountIds: readonly string[]): void {
    const valid = new Set(this.hooks.getAccounts().map((a) => a.id));
    this.hasUserSelection = true;
    this.selectedAccountIds = [...new Set(accountIds)].filter((id) => valid.has(id));
    this.page = 0;
    if (this.open) {
      this.syncViews();
    }
    this.notify();
  }

  setPage(page: number): void {
    const totalPages = Math.max(1, Math.ceil(this.selectedAccountIds.length / SEARCH_PANES_PER_PAGE));
    this.page = Math.min(Math.max(0, Math.trunc(page)), totalPages - 1);
    if (this.open) {
      this.syncViews();
      if (this.query.trim().length > 0 && isSearchConfigured()) {
        void this.runSearch(this.query);
      }
    }
    this.notify();
  }

  async runSearch(rawQuery: string): Promise<void> {
    this.query = rawQuery;
    if (!this.open) {
      this.openSearch();
    }
    const query = rawQuery.trim();
    if (!isSearchConfigured()) {
      for (const pane of this.panes.values()) {
        pane.pendingQuery = null;
        pane.status = 'unconfigured';
      }
      this.notify();
      return;
    }
    if (query.length === 0) {
      this.notify();
      return;
    }

    const runId = ++this.searchRunId;
    const script = buildFocusSearchBoxScript(SEARCH_BOX_SELECTOR);
    const visibleIds = this.visibleAccountIds();

    for (const accountId of visibleIds) {
      if (runId !== this.searchRunId || !this.open) {
        return;
      }
      const pane = this.panes.get(accountId);
      if (!pane || pane.view.webContents.isDestroyed()) {
        continue;
      }
      if (pane.loading) {
        pane.pendingQuery = query;
        pane.status = 'loading';
        this.notify();
        continue;
      }
      pane.pendingQuery = null;
      pane.status = 'searching';
      this.notify();
      await this.fillPaneSearchBox(pane, script, query, runId);
      if (runId !== this.searchRunId || !this.open) {
        return;
      }
      this.notify();
    }
  }

  layout(): void {
    if (!this.open || this.overlayOpen || this.hooks.win.isDestroyed()) {
      return;
    }
    const visible = this.visibleAccountIds()
      .map((id) => this.panes.get(id))
      .filter((pane): pane is SearchPane => !!pane && !pane.view.webContents.isDestroyed());
    if (visible.length === 0) {
      return;
    }
    const bounds = this.hooks.win.getContentBounds();
    const y = Math.min(this.topOffset, bounds.height);
    const height = Math.max(0, bounds.height - y);
    const paneWidth = Math.floor(bounds.width / visible.length);

    visible.forEach((pane, index) => {
      const x = index * paneWidth;
      const width = index === visible.length - 1 ? Math.max(0, bounds.width - x) : Math.max(0, paneWidth);
      pane.view.setBounds({ x, y, width, height });
    });
  }

  dispose(): void {
    this.open = false;
    this.overlayOpen = false;
    this.searchRunId += 1;
    this.disposeViews();
  }

  private pruneDeletedAccounts(): void {
    const valid = new Set(this.hooks.getAccounts().map((a) => a.id));
    this.selectedAccountIds = this.selectedAccountIds.filter((id) => valid.has(id));
  }

  private clampPage(): void {
    const totalPages = Math.max(1, Math.ceil(this.selectedAccountIds.length / SEARCH_PANES_PER_PAGE));
    this.page = Math.min(Math.max(0, this.page), totalPages - 1);
  }

  private visibleAccountIds(): string[] {
    this.clampPage();
    const start = this.page * SEARCH_PANES_PER_PAGE;
    return this.selectedAccountIds.slice(start, start + SEARCH_PANES_PER_PAGE);
  }

  private syncViews(): void {
    if (this.hooks.win.isDestroyed()) {
      return;
    }
    const visible = new Set(this.visibleAccountIds());
    for (const [id, pane] of this.panes.entries()) {
      if (!visible.has(id)) {
        this.destroyPane(pane);
        this.panes.delete(id);
      }
    }

    const baseUrl = resolveSearchBaseUrl();
    const accounts = this.hooks.getAccounts();
    for (const id of visible) {
      if (this.panes.has(id)) {
        continue;
      }
      const account = accounts.find((a) => a.id === id);
      if (!account) {
        continue;
      }
      const pane = this.createPane(account, baseUrl);
      this.panes.set(id, pane);
      if (!this.overlayOpen) {
        this.hooks.win.contentView.addChildView(pane.view);
      }
    }
    this.layout();
  }

  private createPane(account: AccountRecord, baseUrl: string): SearchPane {
    const view = createAccountView(account.partition, baseUrl, this.hooks.win, {
      onAllowedPopup: (url) => {
        if (isChatResultUrl(url)) {
          this.hooks.onOpenChatTab(account.id, url);
        }
      },
    });
    const pane: SearchPane = {
      accountId: account.id,
      view,
      status: isSearchConfigured() ? 'loading' : 'unconfigured',
      loading: true,
      returning: false,
      pendingQuery: null,
    };

    const { webContents } = view;
    webContents.on('did-finish-load', () => {
      pane.loading = false;
      pane.returning = false;
      if (!isSearchConfigured()) {
        pane.status = 'unconfigured';
        this.notify();
        return;
      }
      if (pane.pendingQuery && this.open) {
        const queued = pane.pendingQuery;
        pane.pendingQuery = null;
        const script = buildFocusSearchBoxScript(SEARCH_BOX_SELECTOR);
        const runId = this.searchRunId;
        pane.status = 'searching';
        this.notify();
        void this.fillPaneSearchBox(pane, script, queued, runId).then(() => {
          if (runId === this.searchRunId && this.open) {
            this.notify();
          }
        });
        return;
      }
      pane.status = 'ready';
      this.notify();
    });
    webContents.on('did-navigate', (_event, url) => {
      this.handleResultNavigation(pane, url, baseUrl);
    });
    webContents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
      if (isMainFrame) {
        this.handleResultNavigation(pane, url, baseUrl);
      }
    });
    this.hooks.onViewCreated(webContents);
    return pane;
  }

  private handleResultNavigation(pane: SearchPane, url: string, baseUrl: string): void {
    if (pane.returning || !isChatResultUrl(url)) {
      return;
    }
    pane.returning = true;
    pane.loading = true;
    pane.status = 'opened-tab';
    this.hooks.onOpenChatTab(pane.accountId, url);
    if (!pane.view.webContents.isDestroyed()) {
      void pane.view.webContents.loadURL(baseUrl).catch(() => {
        pane.returning = false;
        pane.loading = false;
      });
    }
    this.notify();
  }

  private async fillPaneSearchBox(
    pane: SearchPane,
    script: string,
    query: string,
    runId: number,
  ): Promise<void> {
    try {
      const found = (await pane.view.webContents.executeJavaScript(script, true)) === true;
      if (runId !== this.searchRunId || pane.view.webContents.isDestroyed()) {
        return;
      }
      if (!found) {
        pane.status = 'not-found';
        return;
      }
      await pane.view.webContents.insertText(query);
      pane.status = 'done';
    } catch {
      if (runId === this.searchRunId) {
        pane.status = 'not-found';
      }
    }
  }

  private destroyPane(pane: SearchPane): void {
    if (!this.hooks.win.isDestroyed()) {
      this.hooks.win.contentView.removeChildView(pane.view);
    }
    if (!pane.view.webContents.isDestroyed()) {
      pane.view.webContents.close();
    }
  }

  private disposeViews(): void {
    for (const pane of this.panes.values()) {
      this.destroyPane(pane);
    }
    this.panes.clear();
  }

  private notify(): void {
    this.hooks.onStateChanged(this.getState());
  }
}
