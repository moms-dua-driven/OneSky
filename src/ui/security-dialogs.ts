import type { AccountInfo, ClaudeTabsApi } from '../preload/api';

interface SecurityDialogContext {
  api: ClaudeTabsApi;
  dialog: HTMLElement;
  hasAppLock: () => boolean;
  setEscapeAction: (action: () => void) => void;
  setErrorEl: (el: HTMLElement | null) => void;
  bindEnter: (node: HTMLElement, onSubmit: () => void) => void;
  run: (action: () => Promise<void>) => Promise<void>;
  refreshState: () => Promise<void>;
  onDone: () => void;
}

interface SecurityDialogsApi {
  openMemoryNoteDialog(ctx: SecurityDialogContext, account: AccountInfo): Promise<void>;
  openLockSettingsDialog(ctx: SecurityDialogContext, closeLabel: string): void;
}

declare global {
  interface Window {
    claudeTabsSecurityDialogs?: SecurityDialogsApi;
  }
}

function makeEl<K extends keyof HTMLElementTagNameMap>(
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

function makeBtn(label: string, className = 'dialog-button'): HTMLButtonElement {
  const node = makeEl('button', className, label);
  node.type = 'button';
  return node;
}

async function openMemoryNoteDialog(ctx: SecurityDialogContext, account: AccountInfo): Promise<void> {
  const [storageInfo, noteResult] = await Promise.all([
    ctx.api.getMemoryStorageInfo(),
    ctx.api.getMemoryNote(account.id),
  ]);
  ctx.setEscapeAction(ctx.onDone);
  ctx.dialog.replaceChildren();
  ctx.dialog.append(makeEl('h2', undefined, `Memory notes — ${account.name}`));
  ctx.dialog.append(makeEl(
    'p',
    'dialog-note',
    'Paste this account memory by hand. Notes are encrypted with OS safeStorage and searched in Arabic and English (case-insensitive).',
  ));
  if (storageInfo.warning) {
    ctx.dialog.append(makeEl('div', 'dialog-warning', storageInfo.warning));
  }
  if (noteResult.decryptFailed) {
    ctx.dialog.append(makeEl(
      'div',
      'dialog-warning',
      'The saved note could not be decrypted on this system (the OS keyring may have changed). Use Clear to remove it or enter a new note and Save to replace it.',
    ));
  }
  const errorEl = makeEl('div', 'dialog-error');
  ctx.setErrorEl(errorEl);
  ctx.dialog.append(errorEl);

  const textarea = makeEl('textarea', 'memory-textarea');
  textarea.dir = 'auto';
  textarea.value = noteResult.text;
  textarea.placeholder = 'Paste memory notes here...';
  textarea.disabled = !storageInfo.available;
  ctx.dialog.append(textarea);

  const actions = makeEl('div', 'dialog-actions');
  const save = makeBtn('Save');
  save.disabled = !storageInfo.available;
  save.addEventListener('click', () => void ctx.run(async () => {
    await ctx.api.saveMemoryNote(account.id, textarea.value);
    ctx.onDone();
  }));
  const clear = makeBtn('Clear');
  clear.addEventListener('click', () => void ctx.run(async () => {
    await ctx.api.saveMemoryNote(account.id, '');
    textarea.value = '';
    ctx.onDone();
  }));
  const back = makeBtn('Back');
  back.addEventListener('click', ctx.onDone);
  actions.append(save, clear, back);
  ctx.dialog.append(actions);
  if (storageInfo.available) {
    textarea.focus();
  }
}

function openLockSettingsDialog(ctx: SecurityDialogContext, closeLabel: string): void {
  const lockedConfigured = ctx.hasAppLock();
  ctx.setEscapeAction(ctx.onDone);
  ctx.dialog.replaceChildren();
  ctx.dialog.append(makeEl('h2', undefined, 'App lock'));
  ctx.dialog.append(makeEl(
    'p',
    'dialog-note',
    'This locks the screen only and does not encrypt session files. Stored only as a salted scrypt hash.',
  ));
  const errorEl = makeEl('div', 'dialog-error');
  ctx.setErrorEl(errorEl);
  ctx.dialog.append(errorEl);

  let currentInput: HTMLInputElement | null = null;
  if (lockedConfigured) {
    currentInput = makeEl('input');
    currentInput.type = 'password';
    currentInput.placeholder = 'Current password (required to change or remove)';
    currentInput.autocomplete = 'current-password';
    const currentForm = makeEl('div', 'dialog-form');
    currentForm.append(currentInput);
    ctx.dialog.append(currentForm);
  }

  const newPassInput = makeEl('input');
  newPassInput.type = 'password';
  newPassInput.placeholder = lockedConfigured ? 'New password (min 4 chars)' : 'Password (min 4 chars)';
  newPassInput.autocomplete = 'new-password';
  const submitSet = (): void => {
    void ctx.run(async () => {
      const ok = await ctx.api.setAppLockPassword(
        newPassInput.value,
        currentInput ? currentInput.value : undefined,
      );
      if (!ok) {
        errorEl.textContent = 'Incorrect current password';
        currentInput?.focus();
        return;
      }
      newPassInput.value = '';
      if (currentInput) {
        currentInput.value = '';
      }
      await ctx.refreshState();
      ctx.onDone();
    });
  };
  const setBtn = makeBtn(lockedConfigured ? 'Update password' : 'Enable lock');
  setBtn.addEventListener('click', submitSet);
  ctx.bindEnter(newPassInput, submitSet);
  const setForm = makeEl('div', 'dialog-form');
  setForm.append(newPassInput, setBtn);
  ctx.dialog.append(setForm);

  if (lockedConfigured && currentInput) {
    const currentField = currentInput;
    const submitRemove = (): void => {
      void ctx.run(async () => {
        const ok = await ctx.api.removeAppLockPassword(currentField.value);
        if (!ok) {
          errorEl.textContent = 'Incorrect current password';
          currentField.focus();
          return;
        }
        currentField.value = '';
        await ctx.refreshState();
        ctx.onDone();
      });
    };
    const removeBtn = makeBtn('Remove lock', 'dialog-button danger');
    removeBtn.addEventListener('click', submitRemove);
    ctx.bindEnter(currentField, submitRemove);
    const removeForm = makeEl('div', 'dialog-form');
    removeForm.append(removeBtn);
    ctx.dialog.append(removeForm);
  }

  const actions = makeEl('div', 'dialog-actions');
  const back = makeBtn(closeLabel);
  back.addEventListener('click', ctx.onDone);
  actions.append(back);
  ctx.dialog.append(actions);
  (currentInput ?? newPassInput).focus();
}

window.claudeTabsSecurityDialogs = {
  openMemoryNoteDialog,
  openLockSettingsDialog,
};
