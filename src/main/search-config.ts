import { isAllowedOrigin } from './url';

/**
 * Single source of truth for Claude library search settings (live-verified on claude.ai).
 * 1. LIBRARY_SEARCH_URL: Claude library recents/history search page.
 * 2. SEARCH_BOX_SELECTOR: stable selector matching the <input type="search" aria-label="Search">
 *    (avoids dynamic base-ui-* IDs). Replace via DevTools Copy outerHTML if Claude changes it.
 * 3. CHAT_URL_PREFIX: URL path prefix for opened chats, so /login, /new, and /recents
 *    redirects never get mistaken for clicked search results.
 */
export const LIBRARY_SEARCH_URL = 'https://claude.ai/recents?view=history&tab=active&of=recents';
export const SEARCH_BOX_SELECTOR = 'input[type="search"][aria-label="Search"], input[type="search"]';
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
