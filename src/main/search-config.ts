import { isAllowedOrigin } from './url';

/**
 * Single source of truth for Claude library search settings.
 * Verify these against your live claude.ai account in DevTools if the UI changes:
 * 1. LIBRARY_SEARCH_URL: Claude recents/chat history page (must start with https://claude.ai/).
 * 2. SEARCH_BOX_SELECTOR: attribute-based CSS selector for the search input. If Claude uses a
 *    different element, replace this with the selector from Inspect -> Copy -> Copy outerHTML.
 * 3. CHAT_URL_PREFIX: URL path prefix for opened chats, so /login and /new redirects never
 *    get mistaken for clicked search results.
 */
export const LIBRARY_SEARCH_URL = 'https://claude.ai/recents';
export const SEARCH_BOX_SELECTOR = 'input[type="search"], input[placeholder*="Search" i], [role="searchbox"]';
export const CHAT_URL_PREFIX = '/chat/';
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
