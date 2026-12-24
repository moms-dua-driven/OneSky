import type { ClaudeTabsApi, TabInfo } from '../preload/api';

declare global {
  interface Window {
    claudeTabs?: ClaudeTabsApi;
  }
}

const tabbar = document.getElementById('tabbar');

function render(tabs: TabInfo[], select: (index: number) => void): void {
  if (!tabbar) {
    return;
  }
  tabbar.replaceChildren();
  tabs.forEach((tab, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = tab.active ? 'tab active' : 'tab';
    button.setAttribute('aria-selected', String(tab.active));
    button.addEventListener('click', () => select(index));

    const color = document.createElement('span');
    color.className = 'tab-color';
    color.style.backgroundColor = tab.color;

    const account = document.createElement('span');
    account.className = 'tab-account';
    account.textContent = tab.accountName;

    const title = document.createElement('span');
    title.className = 'tab-title';
    title.textContent = tab.title;

    button.append(color, account, title);
    tabbar.append(button);
  });
}

async function start(): Promise<void> {
  const api = window.claudeTabs;
  if (!api) {
    return;
  }
  const select = (index: number): void => api.selectTab(index);
  render(await api.getTabs(), select);
  api.onTabsUpdated((tabs) => render(tabs, select));
}

void start();
