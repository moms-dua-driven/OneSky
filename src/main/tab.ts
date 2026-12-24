import type { WebContentsView } from 'electron';
import type { TabInfo } from '../preload/api';
import type { FixedTab } from './constants';
import { createAccountView } from './view';

export interface Tab {
  readonly spec: FixedTab;
  readonly view: WebContentsView;
  title: string;
  getInfo(active: boolean): TabInfo;
}

export function createTab(spec: FixedTab, onTitleChanged: () => void): Tab {
  const view = createAccountView(spec.partition);
  const tab: Tab = {
    spec,
    view,
    title: spec.accountName,
    getInfo(active: boolean): TabInfo {
      return {
        id: spec.id,
        accountName: spec.accountName,
        color: spec.color,
        title: this.title,
        active,
      };
    },
  };

  view.webContents.on('page-title-updated', (_event, title) => {
    tab.title = title;
    onTitleChanged();
  });

  return tab;
}
