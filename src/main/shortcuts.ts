import type { Event, Input, WebContents } from 'electron';

export type ShortcutAction =
  | 'new-tab'
  | 'close-tab'
  | 'next-tab'
  | 'prev-tab'
  | 'reload'
  | 'search'
  | 'lock'
  | `jump:${number}`;

export function shortcutFromInput(input: Input): ShortcutAction | null {
  if (!input.control || input.alt || input.meta || input.isAutoRepeat) {
    return null;
  }
  const key = input.key.toLowerCase();
  if (input.shift) {
    if (key === 'tab') {
      return 'prev-tab';
    }
    if (key === 'f') {
      return 'search';
    }
    if (key === 'l') {
      return 'lock';
    }
    return null;
  }
  if (key === 'tab') {
    return 'next-tab';
  }
  if (key === 't') {
    return 'new-tab';
  }
  if (key === 'w') {
    return 'close-tab';
  }
  if (key === 'r') {
    return 'reload';
  }
  const digit = /^Digit([1-9])$/.exec(input.code);
  if (digit?.[1]) {
    return `jump:${Number(digit[1]) - 1}`;
  }
  return null;
}

export function attachShortcuts(
  webContents: WebContents,
  onAction: (action: ShortcutAction) => void,
): void {
  webContents.on('before-input-event', (event: Event, input: Input) => {
    if (input.type !== 'keyDown' || input.isAutoRepeat || input.isComposing) {
      return;
    }
    const action = shortcutFromInput(input);
    if (!action) {
      return;
    }
    event.preventDefault();
    onAction(action);
  });
}
