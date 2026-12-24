export interface TabInfo {
  id: string;
  accountName: string;
  color: string;
  title: string;
  active: boolean;
}

export interface ClaudeTabsApi {
  getTabs(): Promise<TabInfo[]>;
  selectTab(index: number): void;
  onTabsUpdated(listener: (tabs: TabInfo[]) => void): () => void;
}
