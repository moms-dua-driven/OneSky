import { app } from 'electron';
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import * as path from 'node:path';
import { START_URL } from './constants';
import { isAppLockRecord, type AppLockRecord } from './app-lock';
import { isAllowedOrigin } from './url';

export const DATA_VERSION = 1;
export const DEFAULT_SUSPEND_MINUTES = 30;

export interface AccountRecord {
  id: string;
  name: string;
  color: string;
  partition: string;
}

export interface SavedTab {
  id: string;
  accountId: string;
  url: string;
}

export interface DataFile {
  version: number;
  accounts: AccountRecord[];
  tabs: SavedTab[];
  suspendMinutes: number | null;
  notes: Record<string, string>;
  appLock: AppLockRecord | null;
}

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
let tempCounter = 0;

export function dataFilePath(): string {
  return path.join(app.getPath('userData'), 'data.json');
}

export function defaultData(): DataFile {
  return {
    version: DATA_VERSION,
    accounts: [
      { id: 'account-1', name: 'Account 1', color: '#4f8cff', partition: 'persist:account-1' },
      { id: 'account-2', name: 'Account 2', color: '#e8855b', partition: 'persist:account-2' },
    ],
    tabs: [
      { id: 'tab-1', accountId: 'account-1', url: START_URL },
      { id: 'tab-2', accountId: 'account-2', url: START_URL },
    ],
    suspendMinutes: DEFAULT_SUSPEND_MINUTES,
    notes: {},
    appLock: null,
  };
}

function parseSuspendMinutes(value: unknown): number | null {
  if (value === null) {
    return null;
  }
  if (typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 1440) {
    return value;
  }
  return DEFAULT_SUSPEND_MINUTES;
}

function isAccountRecord(value: unknown): value is AccountRecord {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return typeof rec.id === 'string'
    && rec.id.length > 0
    && typeof rec.name === 'string'
    && rec.name.length > 0
    && typeof rec.color === 'string'
    && HEX_COLOR.test(rec.color)
    && typeof rec.partition === 'string'
    && rec.partition.startsWith('persist:');
}

function isSavedTab(value: unknown): value is SavedTab {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const rec = value as Record<string, unknown>;
  return typeof rec.id === 'string'
    && rec.id.length > 0
    && typeof rec.accountId === 'string'
    && rec.accountId.length > 0
    && typeof rec.url === 'string'
    && isAllowedOrigin(rec.url);
}

function parseNotes(value: unknown, accountIds: ReadonlySet<string>): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [id, encoded] of Object.entries(value as Record<string, unknown>)) {
    if (accountIds.has(id) && typeof encoded === 'string' && encoded.length > 0) {
      result[id] = encoded;
    }
  }
  return result;
}

export function loadData(): DataFile {
  const file = dataFilePath();
  if (!existsSync(file)) {
    return defaultData();
  }
  try {
    const raw: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof raw !== 'object' || raw === null) {
      return defaultData();
    }
    const rec = raw as Record<string, unknown>;
    if (rec.version !== DATA_VERSION || !Array.isArray(rec.accounts) || !Array.isArray(rec.tabs)) {
      return defaultData();
    }
    const accounts = rec.accounts.filter(isAccountRecord);
    if (accounts.length === 0) {
      return defaultData();
    }
    const accountIds = new Set(accounts.map((a) => a.id));
    const tabs = rec.tabs.filter(isSavedTab).filter((t) => accountIds.has(t.accountId));
    return {
      version: DATA_VERSION,
      accounts,
      tabs,
      suspendMinutes: parseSuspendMinutes(rec.suspendMinutes),
      notes: parseNotes(rec.notes, accountIds),
      appLock: isAppLockRecord(rec.appLock) ? rec.appLock : null,
    };
  } catch {
    return defaultData();
  }
}

export function saveData(data: DataFile): void {
  const file = dataFilePath();
  const tmp = `${file}.${process.pid}.${++tempCounter}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  if (process.platform === 'win32' && existsSync(file)) {
    rmSync(file);
  }
  renameSync(tmp, file);
}

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR.test(value);
}

export function nextAccountNumber(accounts: readonly AccountRecord[]): number {
  const used = new Set(accounts.map((a) => a.id));
  let n = 1;
  while (used.has(`account-${n}`)) {
    n += 1;
  }
  return n;
}
