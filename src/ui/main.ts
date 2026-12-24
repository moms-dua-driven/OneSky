import type { AccountInfo, AppState, ClaudeTabsApi, TabInfo } from '../preload/api';

declare global {
  interface Window {
    claudeTabs?: ClaudeTabsApi;
  }
}

const PALETTE = ['#4f8cff', '#e8855b', '#56c596', '#c78bff', '#f2c14e', '#f2789f'] as const;

let api: ClaudeTabsApi | null = null;
let state: AppState = { accounts: [], tabs: [], suspendMinutes: 30 };
let draggedTabId: string | null = null;
let suppressClick = false;
let errorEl: HTMLElement | null = null;

const tabsEl = document.getElementById('tabs');
const overlay = document.getElementById('overlay');
const dialog = document.getElementById('dialog');
const backBtn = document.getElementById('back') as HTMLButtonElement | null;
const forwardBtn = document.getElementById('forward') as HTMLButtonElement | null;
const reloadBtn = document.getElementById('reload') as HTMLButtonElement | null;
const newTabBtn = document.getElementById('new-tab') as HTMLButtonElement | null;
const signInBtn = document.getElementById('signin-btn') as HTMLButtonElement | null;
const accountsBtn = document.getElementById('accounts-btn') as HTMLButtonElement | null;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function button(label: string, className = 'dialog-button'): HTMLButtonElement {
  const node = el('button', className, label);
  node.type = 'button';
  return node;
}

function swatch(color: string, className = 'color-swatch'): HTMLSpanElement {
  const node = el('span', className);
  node.style.backgroundColor = color;
  return node;
}

async function run(action: () => Promise<void>): Promise<void> {
  try {
    await action();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (errorEl) {
      errorEl.textContent = message;
    } else {
      console.error(message);
    }
  }
}

function activeTab(): TabInfo | undefined {
  return state.tabs.find((tab) => tab.active);
}

function renderTabs(): void {
  if (!tabsEl) {
    return;
  }
  tabsEl.replaceChildren();
  state.tabs.forEach((tab, index) => {
    const item = el('button', `tab${tab.active ? ' active' : ''}${tab.loaded ? '' : ' unloaded'}`);
    item.type = 'button';
    item.draggable = true;
    item.setAttribute('role', 'tab');
    item.setAttribute('aria-selected', String(tab.active));
    item.title = tab.loaded
      ? `${tab.accountName}: ${tab.title}`
      : `${tab.accountName}: ${tab.title} (suspended — click to reload)`;

    const color = el('span', 'tab-color');
    color.style.backgroundColor = tab.color;
    const account = el('span', 'tab-account', tab.accountName);
    const title = el('span', 'tab-title', tab.title);
    const close = el('button', 'tab-close', '\u00d7');
    close.type = 'button';
    close.title = 'Close tab';
    close.addEventListener('click', (event) => {
      event.stopPropagation();
      if (api) {
        void run(() => api!.closeTab(tab.id));
      }
    });

    item.addEventListener('click', () => {
      if (suppressClick) {
        suppressClick = false;
        return;
      }
      if (api) {
        void run(() => api!.selectTab(tab.id));
      }
    });

    item.addEventListener('dragstart', (event) => {
      draggedTabId = tab.id;
      event.dataTransfer?.setData('text/plain', tab.id);
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
      }
    });
    item.addEventListener('dragover', (event) => {
      event.preventDefault();
      item.classList.add('drag-over');
    });
    item.addEventListener('dragleave', () => {
      item.classList.remove('drag-over');
    });
    item.addEventListener('drop', (event) => {
      event.preventDefault();
      item.classList.remove('drag-over');
      const from = state.tabs.findIndex((t) => t.id === draggedTabId);
      draggedTabId = null;
      if (from >= 0 && api) {
        suppressClick = true;
        void run(() => api!.reorderTab(from, index));
      }
    });
    item.addEventListener('dragend', () => {
      draggedTabId = null;
      for (const node of tabsEl.querySelectorAll('.drag-over')) {
        node.classList.remove('drag-over');
      }
    });

    item.append(color, account, title, close);
    tabsEl.append(item);
  });

  const active = activeTab();
  if (backBtn) {
    backBtn.disabled = !active?.canGoBack;
  }
  if (forwardBtn) {
    forwardBtn.disabled = !active?.canGoForward;
  }
  if (reloadBtn) {
    reloadBtn.disabled = !active;
  }
}

async function openDialog(build: () => void): Promise<void> {
  if (!api || !overlay || !dialog) {
    return;
  }
  await api.setOverlayOpen(true);
  overlay.hidden = false;
  dialog.replaceChildren();
  errorEl = null;
  build();
}

async function closeDialog(): Promise<void> {
  if (!api || !overlay || !dialog || overlay.hidden) {
    return;
  }
  overlay.hidden = true;
  dialog.replaceChildren();
  errorEl = null;
  await api.setOverlayOpen(false);
}

async function refreshState(): Promise<void> {
  if (api) {
    state = await api.getState();
    renderTabs();
  }
}

function addErrorLine(): void {
  errorEl = el('div', 'dialog-error');
  dialog?.append(errorEl);
}

function addCloseButton(): void {
  const actions = el('div', 'dialog-actions');
  const cancel = button('Close');
  cancel.addEventListener('click', () => void run(closeDialog));
  actions.append(cancel);
  dialog?.append(actions);
}

function buildAccountsDialog(): void {
  if (!dialog) {
    return;
  }
  dialog.replaceChildren();
  dialog.append(el('h2', undefined, 'Accounts'));
  addErrorLine();

  for (const account of state.accounts) {
    const row = el('div', 'dialog-row');
    const label = el('div', 'account-label');
    label.append(swatch(account.color), el('span', 'account-name', account.name));
    row.append(label);

    const rename = button('Rename');
    rename.addEventListener('click', () => openRenameDialog(account));
    const recolor = button('Color');
    recolor.addEventListener('click', () => openColorDialog(account));
    const logout = button('Log out');
    logout.addEventListener('click', () => void run(async () => {
      await api!.logoutAccount(account.id);
      await refreshState();
    }));
    const remove = button('Delete', 'dialog-button danger');
    remove.addEventListener('click', () => openDeleteConfirm(account));

    row.append(rename, recolor, logout, remove);
    dialog.append(row);
  }

  dialog.append(el('div', 'dialog-section', 'Add account'));
  const form = el('div', 'dialog-form');
  const nameInput = el('input');
  nameInput.type = 'text';
  nameInput.placeholder = 'Account name';
  nameInput.maxLength = 60;
  const colorInput = el('input');
  colorInput.type = 'color';
  colorInput.value = PALETTE[state.accounts.length % PALETTE.length] ?? PALETTE[0]!;
  const add = button('Add');
  add.addEventListener('click', () => void run(async () => {
    await api!.addAccount(nameInput.value, colorInput.value);
    await refreshState();
    buildAccountsDialog();
  }));
  form.append(nameInput, colorInput, add);
  dialog.append(form);

  dialog.append(el('div', 'dialog-section', 'Suspend idle tabs'));
  const suspendForm = el('div', 'dialog-form');
  const select = el('select');
  const choices: Array<[string, string]> = [
    ['', 'Off'],
    ['1', '1 minute (testing)'],
    ['30', '30 minutes'],
  ];
  if (state.suspendMinutes !== null && !['1', '30'].includes(String(state.suspendMinutes))) {
    choices.push([String(state.suspendMinutes), `${state.suspendMinutes} minutes`]);
  }
  for (const [value, label] of choices) {
    const option = el('option', undefined, label);
    option.value = value;
    select.append(option);
  }
  select.value = state.suspendMinutes === null ? '' : String(state.suspendMinutes);
  select.addEventListener('change', () => void run(async () => {
    const minutes = select.value === '' ? null : Number(select.value);
    await api!.setSuspendMinutes(minutes);
    await refreshState();
  }));
  suspendForm.append(el('span', undefined, 'After'), select, el('span', undefined, 'inactive'));
  dialog.append(suspendForm);
  addCloseButton();
}

function openRenameDialog(account: AccountInfo): void {
  if (!dialog) {
    return;
  }
  dialog.replaceChildren();
  dialog.append(el('h2', undefined, `Rename ${account.name}`));
  addErrorLine();
  const form = el('div', 'dialog-form');
  const input = el('input');
  input.type = 'text';
  input.value = account.name;
  input.maxLength = 60;
  const save = button('Save');
  save.addEventListener('click', () => void run(async () => {
    await api!.renameAccount(account.id, input.value);
    await refreshState();
    buildAccountsDialog();
  }));
  const cancel = button('Cancel');
  cancel.addEventListener('click', () => buildAccountsDialog());
  form.append(input, save, cancel);
  dialog.append(form);
}

function openColorDialog(account: AccountInfo): void {
  if (!dialog) {
    return;
  }
  dialog.replaceChildren();
  dialog.append(el('h2', undefined, `Color for ${account.name}`));
  addErrorLine();
  const form = el('div', 'dialog-form');
  const input = el('input');
  input.type = 'color';
  input.value = account.color;
  const save = button('Save');
  save.addEventListener('click', () => void run(async () => {
    await api!.setAccountColor(account.id, input.value);
    await refreshState();
    buildAccountsDialog();
  }));
  const cancel = button('Cancel');
  cancel.addEventListener('click', () => buildAccountsDialog());
  form.append(input, save, cancel);
  dialog.append(form);
}

function openDeleteConfirm(account: AccountInfo): void {
  if (!dialog) {
    return;
  }
  dialog.replaceChildren();
  dialog.append(el('h2', undefined, `Delete ${account.name}?`));
  dialog.append(el('p', undefined, 'This closes its tabs and clears its saved sign-in. Other accounts are not affected.'));
  addErrorLine();
  const actions = el('div', 'dialog-actions');
  const confirm = button('Delete account', 'dialog-button danger');
  confirm.addEventListener('click', () => void run(async () => {
    await api!.deleteAccount(account.id);
    await refreshState();
    buildAccountsDialog();
  }));
  const cancel = button('Cancel');
  cancel.addEventListener('click', () => buildAccountsDialog());
  actions.append(confirm, cancel);
  dialog.append(actions);
}

function openNewTabDialog(): Promise<void> {
  return openDialog(() => {
    if (!dialog) {
      return;
    }
    dialog.append(el('h2', undefined, 'New tab — choose account'));
    addErrorLine();
    for (const account of state.accounts) {
      const choice = button('', 'dialog-button');
      choice.style.display = 'flex';
      choice.style.alignItems = 'center';
      choice.style.gap = '8px';
      choice.append(swatch(account.color), el('span', undefined, account.name));
      choice.addEventListener('click', () => void run(async () => {
        await api!.newTab(account.id);
        await closeDialog();
      }));
      dialog.append(choice);
    }
    addCloseButton();
  });
}

function openSignInLinkDialog(): Promise<void> {
  return openDialog(() => {
    if (!dialog || !api) {
      return;
    }
    dialog.append(el('h2', undefined, 'Open sign-in link'));
    dialog.append(el('p', undefined, 'Paste a https://claude.ai/ sign-in link. It opens in a new tab of the chosen account and is never saved or logged.'));
    addErrorLine();

    const accountSelect = el('select');
    for (const account of state.accounts) {
      const option = el('option', undefined, account.name);
      option.value = account.id;
      accountSelect.append(option);
    }
    accountSelect.value = activeTab()?.accountId ?? state.accounts[0]?.id ?? '';

    const accountForm = el('div', 'dialog-form');
    accountForm.append(el('span', undefined, 'Account'), accountSelect);
    dialog.append(accountForm);

    const linkInput = el('input');
    linkInput.type = 'url';
    linkInput.placeholder = 'https://claude.ai/...';
    linkInput.spellcheck = false;
    const linkForm = el('div', 'dialog-form');
    linkForm.append(linkInput);
    dialog.append(linkForm);

    const actions = el('div', 'dialog-actions');
    const openLink = button('Open link');
    openLink.addEventListener('click', () => {
      void (async () => {
        try {
          await api!.openSignInLink(accountSelect.value, linkInput.value);
          linkInput.value = '';
          await closeDialog();
        } catch {
          if (errorEl) {
            errorEl.textContent = 'Only https://claude.ai/ links are allowed';
          }
        }
      })();
    });
    const cancel = button('Close');
    cancel.addEventListener('click', () => void run(closeDialog));
    actions.append(openLink, cancel);
    dialog.append(actions);
  });
}

function openAccountsDialog(): Promise<void> {
  return openDialog(buildAccountsDialog);
}

async function start(): Promise<void> {
  if (!window.claudeTabs) {
    return;
  }
  api = window.claudeTabs;

  backBtn?.addEventListener('click', () => {
    const tab = activeTab();
    if (api && tab) {
      void run(() => api!.goBack(tab.id));
    }
  });
  forwardBtn?.addEventListener('click', () => {
    const tab = activeTab();
    if (api && tab) {
      void run(() => api!.goForward(tab.id));
    }
  });
  reloadBtn?.addEventListener('click', () => {
    const tab = activeTab();
    if (api && tab) {
      void run(() => api!.reload(tab.id));
    }
  });
  newTabBtn?.addEventListener('click', () => void run(openNewTabDialog));
  signInBtn?.addEventListener('click', () => void run(openSignInLinkDialog));
  accountsBtn?.addEventListener('click', () => void run(openAccountsDialog));

  state = await api.getState();
  renderTabs();
  api.onStateUpdated((next) => {
    state = next;
    renderTabs();
  });
  api.onOpenDialog((kind) => {
    void run(() => (kind === 'new-tab' ? openNewTabDialog() : openAccountsDialog()));
  });
}

void start();
