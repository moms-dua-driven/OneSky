export interface AccountInfo {
  id: string;
  name: string;
  color: string;
}

export interface TabInfo {
  id: string;
  accountId: string;
  accountName: string;
  color: string;
  title: string;
  active: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export interface AppState {
  accounts: AccountInfo[];
  tabs: TabInfo[];
}

export interface ClaudeTabsApi {
  getState(): Promise<AppState>;
  onStateUpdated(listener: (state: AppState) => void): () => void;
  selectTab(id: string): Promise<void>;
  closeTab(id: string): Promise<void>;
  reorderTab(fromIndex: number, toIndex: number): Promise<void>;
  newTab(accountId: string): Promise<void>;
  goBack(tabId: string): Promise<void>;
  goForward(tabId: string): Promise<void>;
  reload(tabId: string): Promise<void>;
  addAccount(name: string, color: string): Promise<void>;
  renameAccount(id: string, name: string): Promise<void>;
  setAccountColor(id: string, color: string): Promise<void>;
  logoutAccount(id: string): Promise<void>;
  deleteAccount(id: string): Promise<void>;
  setOverlayOpen(open: boolean): Promise<void>;
}
