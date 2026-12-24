export const TAB_BAR_HEIGHT = 40;
export const ALLOWED_ORIGIN = 'https://claude.ai';
export const START_URL = 'https://claude.ai';

export interface FixedTab {
  id: string;
  accountName: string;
  color: string;
  partition: string;
}

export const FIXED_TABS: readonly FixedTab[] = [
  { id: 'account-1', accountName: 'Account 1', color: '#4f8cff', partition: 'persist:account-1' },
  { id: 'account-2', accountName: 'Account 2', color: '#e8855b', partition: 'persist:account-2' },
];
