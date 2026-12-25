import type {
  AccountInfo,
  ClaudeTabsApi,
  MemoryNoteMatch,
  SearchPaneStatus,
  SearchState,
} from '../preload/api';

interface SearchPanelController {
  init(api: ClaudeTabsApi, getAccounts: () => readonly AccountInfo[]): void;
  render(state: SearchState): void;
  focusInput(): void;
  hide(): void;
}

declare global {
  interface Window {
    claudeTabsSearch?: SearchPanelController;
  }
}

function statusLabel(status: SearchPaneStatus): { text: string; kind: '' | 'warn' | 'ok' } {
  switch (status) {
    case 'loading':
      return { text: 'Loading...', kind: '' };
    case 'ready':
      return { text: 'Ready', kind: 'ok' };
    case 'searching':
      return { text: 'Searching...', kind: '' };
    case 'done':
      return { text: 'Searched', kind: 'ok' };
    case 'not-found':
      return { text: 'Search box not found', kind: 'warn' };
    case 'opened-tab':
      return { text: 'Opened in new tab', kind: 'ok' };
    case 'unconfigured':
      return { text: 'Search not configured', kind: 'warn' };
    default:
      return { text: '', kind: '' };
  }
}

(function registerSearchPanel(): void {
  const panel = document.getElementById('search-panel');
  const input = document.getElementById('search-input') as HTMLInputElement | null;
  const submitBtn = document.getElementById('search-submit') as HTMLButtonElement | null;
  const prevBtn = document.getElementById('search-prev') as HTMLButtonElement | null;
  const nextBtn = document.getElementById('search-next') as HTMLButtonElement | null;
  const closeBtn = document.getElementById('search-close') as HTMLButtonElement | null;
  const pageInfo = document.getElementById('search-page-info');
  const accountsRow = document.getElementById('search-accounts');
  const warningEl = document.getElementById('search-warning');
  const matchesEl = document.getElementById('memory-matches');
  const paneHeadersEl = document.getElementById('pane-headers');

  let apiRef: ClaudeTabsApi | null = null;
  let getAccountsRef: (() => readonly AccountInfo[]) | null = null;
  let lastState: SearchState | null = null;
  let lastTopOffset = -1;

  function syncTopOffset(): void {
    if (!apiRef || !panel || panel.hidden) {
      return;
    }
    const bottom = Math.ceil(panel.getBoundingClientRect().bottom);
    if (bottom !== lastTopOffset) {
      lastTopOffset = bottom;
      void apiRef.setSearchTopOffset(bottom);
    }
  }

  function renderMatches(matches: readonly MemoryNoteMatch[]): void {
    if (!matchesEl) {
      return;
    }
    matchesEl.replaceChildren();
    if (matches.length === 0) {
      matchesEl.hidden = true;
      syncTopOffset();
      return;
    }
    matchesEl.hidden = false;
    for (const match of matches) {
      const group = document.createElement('div');
      group.className = 'memory-match-group';

      const header = document.createElement('div');
      header.className = 'memory-match-header';
      const dot = document.createElement('span');
      dot.className = 'color-swatch';
      dot.style.backgroundColor = match.color;
      const name = document.createElement('span');
      name.textContent = match.accountName;
      header.append(dot, name);
      group.append(header);

      for (const line of match.lines) {
        const lineEl = document.createElement('div');
        lineEl.className = 'memory-match-line';
        const bdi = document.createElement('bdi');
        bdi.dir = 'auto';
        bdi.textContent = line;
        lineEl.append(bdi);
        group.append(lineEl);
      }
      matchesEl.append(group);
    }
    syncTopOffset();
  }

  function render(state: SearchState): void {
    lastState = state;
    if (!panel) {
      return;
    }
    panel.hidden = !state.open;
    if (!state.open) {
      lastTopOffset = -1;
      return;
    }

    if (input && input.value.length === 0 && state.query.length > 0) {
      input.value = state.query;
    }
    if (pageInfo) {
      pageInfo.textContent = `Page ${state.page + 1} / ${state.totalPages}`;
    }
    if (prevBtn) {
      prevBtn.disabled = state.page <= 0;
    }
    if (nextBtn) {
      nextBtn.disabled = state.page >= state.totalPages - 1;
    }
    if (warningEl) {
      if (!state.configured) {
        warningEl.hidden = false;
        warningEl.textContent = 'Set LIBRARY_SEARCH_URL, SEARCH_BOX_SELECTOR, and CHAT_URL_PREFIX in src/main/search-config.ts to enable automatic search box focusing and chat tab routing. You can still type inside the panes by hand.';
      } else if (state.selectedAccountIds.length === 0) {
        warningEl.hidden = false;
        warningEl.textContent = 'Select at least one account above to search.';
      } else {
        warningEl.hidden = true;
      }
    }

    if (accountsRow && getAccountsRef) {
      accountsRow.replaceChildren();
      const selected = new Set(state.selectedAccountIds);
      for (const account of getAccountsRef()) {
        const label = document.createElement('label');
        label.className = 'search-account-chip';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = selected.has(account.id);
        checkbox.addEventListener('change', () => {
          if (!apiRef || !lastState) {
            return;
          }
          const next = new Set(lastState.selectedAccountIds);
          if (checkbox.checked) {
            next.add(account.id);
          } else {
            next.delete(account.id);
          }
          void apiRef.setSearchAccounts([...next]);
        });
        const dot = document.createElement('span');
        dot.className = 'color-swatch';
        dot.style.backgroundColor = account.color;
        const name = document.createElement('span');
        name.textContent = account.name;
        label.append(checkbox, dot, name);
        accountsRow.append(label);
      }
    }

    if (paneHeadersEl) {
      paneHeadersEl.replaceChildren();
      paneHeadersEl.style.gridTemplateColumns = `repeat(${Math.max(1, state.panes.length)}, 1fr)`;
      for (const pane of state.panes) {
        const header = document.createElement('div');
        header.className = 'pane-header';
        const dot = document.createElement('span');
        dot.className = 'color-swatch';
        dot.style.backgroundColor = pane.color;
        const name = document.createElement('span');
        name.className = 'pane-name';
        name.textContent = pane.accountName;
        const statusInfo = statusLabel(pane.status);
        const status = document.createElement('span');
        status.className = statusInfo.kind ? `pane-status ${statusInfo.kind}` : 'pane-status';
        status.textContent = statusInfo.text;
        header.append(dot, name, status);
        paneHeadersEl.append(header);
      }
    }

    requestAnimationFrame(syncTopOffset);
  }

  function runCurrentSearch(): void {
    if (!apiRef || !input) {
      return;
    }
    void apiRef.runSearch(input.value).then(renderMatches).catch(() => {});
  }

  function hide(): void {
    if (panel) {
      panel.hidden = true;
    }
    lastTopOffset = -1;
    if (matchesEl) {
      matchesEl.replaceChildren();
      matchesEl.hidden = true;
    }
  }

  function init(api: ClaudeTabsApi, getAccounts: () => readonly AccountInfo[]): void {
    apiRef = api;
    getAccountsRef = getAccounts;

    submitBtn?.addEventListener('click', runCurrentSearch);
    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        runCurrentSearch();
      }
    });
    prevBtn?.addEventListener('click', () => {
      if (apiRef && lastState && lastState.page > 0) {
        void apiRef.setSearchPage(lastState.page - 1);
      }
    });
    nextBtn?.addEventListener('click', () => {
      if (apiRef && lastState && lastState.page < lastState.totalPages - 1) {
        void apiRef.setSearchPage(lastState.page + 1);
      }
    });
    closeBtn?.addEventListener('click', () => {
      if (apiRef) {
        void apiRef.closeSearch();
      }
    });
    panel?.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && !event.isComposing && apiRef) {
        event.preventDefault();
        void apiRef.closeSearch();
      }
    });
    if (panel && typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => syncTopOffset());
      observer.observe(panel);
    }
    window.addEventListener('resize', syncTopOffset);
  }

  window.claudeTabsSearch = {
    init,
    render,
    focusInput: () => {
      input?.focus();
      input?.select();
    },
    hide,
  };
})();
