import { isAllowedOrigin } from './url';

/**
 * Single source of truth for Claude library search settings.
 * Paste the real values from your browser (never guess claude.ai URLs or selectors):
 * 1. LIBRARY_SEARCH_URL: address of the Claude library chat search page (must start with https://claude.ai/).
 * 2. SEARCH_BOX_SELECTOR: CSS selector for the search input from DevTools (Inspect -> Copy -> Copy outerHTML).
 * 3. CHAT_URL_PREFIX: URL path prefix for opened chats (e.g. from opening a chat and checking the address bar),
 *    so login/home redirects never get mistaken for clicked search results.
 */
export const LIBRARY_SEARCH_URL = '';
export const SEARCH_BOX_SELECTOR = '';
export const CHAT_URL_PREFIX = '';
export const SEARCH_PANES_PER_PAGE = 4;

export function isSearchConfigured(): boolean {
  return (
    LIBRARY_SEARCH_URL.length > 0 &&
    SEARCH_BOX_SELECTOR.length > 0 &&
    isAllowedOrigin(LIBRARY_SEARCH_URL)
  );
}

export function isChatResultUrl(rawUrl: string): boolean {
  if (!isSearchConfigured() || CHAT_URL_PREFIX.length === 0 || !isAllowedOrigin(rawUrl)) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return parsed.pathname.startsWith(CHAT_URL_PREFIX);
  } catch {
    return false;
  }
}

export function resolveSearchBaseUrl(): string {
  return isAllowedOrigin(LIBRARY_SEARCH_URL) ? LIBRARY_SEARCH_URL : 'https://claude.ai';
}
