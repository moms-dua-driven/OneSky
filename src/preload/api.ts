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
  loaded: boolean;
  canGoBack: boolean;
  canGoForward: boolean;
}

export type DialogKind = 'new-tab' | 'accounts' | 'search' | 'lock';

export type SearchPaneStatus =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'searching'
  | 'done'
  | 'not-found'
  | 'opened-tab'
  | 'unconfigured';

export interface SearchPaneState {
  accountId: string;
  accountName: string;
  color: string;
  status: SearchPaneStatus;
}

export interface SearchState {
  open: boolean;
  configured: boolean;
  query: string;
  selectedAccountIds: string[];
  page: number;
  totalPages: number;
  panes: SearchPaneState[];
}

export interface MemoryStorageInfo {
  available: boolean;
  weak: boolean;
  warning: string | null;
}

export interface MemoryNoteReadResult {
  text: string;
  decryptFailed: boolean;
}

export interface MemoryNoteMatch {
  accountId: string;
  accountName: string;
  color: string;
  lines: string[];
}

export interface AppState {
  accounts: AccountInfo[];
  tabs: TabInfo[];
  suspendMinutes: number | null;
  locked: boolean;
  hasAppLock: boolean;
}

export interface ClaudeTabsApi {
  getState(): Promise<AppState>;
  onStateUpdated(listener: (state: AppState) => void): () => void;
  onSearchUpdated(listener: (state: SearchState) => void): () => void;
  onOpenDialog(listener: (dialog: DialogKind) => void): () => void;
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
  openSignInLink(accountId: string, url: string): Promise<void>;
  setSuspendMinutes(minutes: number | null): Promise<void>;
  setOverlayOpen(open: boolean): Promise<void>;
  getSearchState(): Promise<SearchState>;
  openSearch(): Promise<void>;
  closeSearch(): Promise<void>;
  setSearchTopOffset(offset: number): Promise<void>;
  setSearchAccounts(accountIds: string[]): Promise<void>;
  setSearchPage(page: number): Promise<void>;
  runSearch(query: string): Promise<MemoryNoteMatch[]>;
  getMemoryStorageInfo(): Promise<MemoryStorageInfo>;
  getMemoryNote(accountId: string): Promise<MemoryNoteReadResult>;
  saveMemoryNote(accountId: string, text: string): Promise<MemoryStorageInfo>;
  unlockApp(password: string): Promise<boolean>;
  lockApp(): Promise<void>;
  setAppLockPassword(newPassword: string, currentPassword?: string): Promise<boolean>;
  removeAppLockPassword(currentPassword: string): Promise<boolean>;
}
