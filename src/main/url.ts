import { shell } from 'electron';
import { ALLOWED_ORIGIN } from './constants';

interface NavigationDetails {
  url: string;
  isMainFrame: boolean;
  preventDefault: () => void;
}

export function isAllowedOrigin(rawUrl: string): boolean {
  try {
    return new URL(rawUrl).origin === ALLOWED_ORIGIN;
  } catch {
    return false;
  }
}

export function isExternalWebUrl(rawUrl: string): boolean {
  try {
    const { protocol } = new URL(rawUrl);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

export function openExternalWebUrl(rawUrl: string): void {
  if (isExternalWebUrl(rawUrl)) {
    void shell.openExternal(rawUrl);
  }
}

/** Returns true when a main-frame navigation was blocked or sent to the default browser. */
export function handleExternalNavigation(details: NavigationDetails): boolean {
  if (!details.isMainFrame || isAllowedOrigin(details.url)) {
    return false;
  }
  details.preventDefault();
  openExternalWebUrl(details.url);
  return true;
}
