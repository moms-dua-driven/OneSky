import { safeStorage } from 'electron';
import type { MemoryNoteMatch, MemoryStorageInfo } from '../preload/api';
import type { AccountRecord } from './store';

export async function getMemoryStorageInfo(): Promise<MemoryStorageInfo> {
  const available = await safeStorage.isAsyncEncryptionAvailable();
  if (!available) {
    return {
      available: false,
      weak: true,
      warning: 'OS encryption is unavailable on this system. Memory notes cannot be saved safely as encrypted data.',
    };
  }
  if (process.platform === 'linux') {
    const backend = safeStorage.getSelectedStorageBackend();
    if (backend === 'basic_text' || backend === 'unknown') {
      return {
        available: true,
        weak: true,
        warning: `Weak encryption backend (${backend}) detected. Configure gnome-keyring or KWallet for strong encryption.`,
      };
    }
  }
  return { available: true, weak: false, warning: null };
}

export async function encryptMemoryNote(plainText: string): Promise<string> {
  const info = await getMemoryStorageInfo();
  if (!info.available) {
    throw new Error('OS encryption is unavailable; refusing to save memory notes in plain text');
  }
  const encrypted = await safeStorage.encryptStringAsync(plainText);
  return encrypted.toString('base64');
}

export async function decryptMemoryNote(encoded: string): Promise<{ text: string; shouldReEncrypt: boolean }> {
  const buffer = Buffer.from(encoded, 'base64');
  const { result, shouldReEncrypt } = await safeStorage.decryptStringAsync(buffer);
  return { text: result, shouldReEncrypt };
}

/** Case-insensitive Arabic & English line search across decrypted notes. */
export function matchNoteLines(
  accounts: readonly AccountRecord[],
  decryptedNotes: ReadonlyMap<string, string>,
  rawQuery: string,
  allowedAccountIds?: ReadonlySet<string>,
): MemoryNoteMatch[] {
  const query = rawQuery.trim().normalize('NFC').toLowerCase();
  if (query.length === 0) {
    return [];
  }
  const matches: MemoryNoteMatch[] = [];
  for (const account of accounts) {
    if (allowedAccountIds && !allowedAccountIds.has(account.id)) {
      continue;
    }
    const note = decryptedNotes.get(account.id);
    if (!note) {
      continue;
    }
    const lines = note
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && line.normalize('NFC').toLowerCase().includes(query));
    if (lines.length > 0) {
      matches.push({
        accountId: account.id,
        accountName: account.name,
        color: account.color,
        lines,
      });
    }
  }
  return matches;
}
