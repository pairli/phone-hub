export type RenewalState = 'none' | 'ok' | 'soon' | 'expired';

export interface RenewalInfo {
  state: RenewalState;
  daysLeft: number | null;
  label: string;
  shortLabel: string;
}

const SOON_THRESHOLD_DAYS = 7;

export function getRenewalInfo(dateStr?: string | null): RenewalInfo {
  const raw = (dateStr ?? '').trim();
  if (!raw) {
    return { state: 'none', daysLeft: null, label: '', shortLabel: '' };
  }

  const match = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!match) {
    return { state: 'ok', daysLeft: null, label: raw, shortLabel: '' };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const target = new Date(year, month - 1, day);
  if (Number.isNaN(target.getTime())) {
    return { state: 'ok', daysLeft: null, label: raw, shortLabel: '' };
  }

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round(
    (target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (daysLeft < 0) {
    const overdueDays = Math.abs(daysLeft);
    return {
      state: 'expired',
      daysLeft,
      label: `已过期 ${overdueDays} 天`,
      shortLabel: `已过期${overdueDays}天`,
    };
  }

  if (daysLeft === 0) {
    return {
      state: 'soon',
      daysLeft: 0,
      label: '今天到期',
      shortLabel: '今日到期',
    };
  }

  if (daysLeft <= SOON_THRESHOLD_DAYS) {
    return {
      state: 'soon',
      daysLeft,
      label: `${daysLeft} 天后到期`,
      shortLabel: `${daysLeft}天到期`,
    };
  }

  return {
    state: 'ok',
    daysLeft,
    label: `${daysLeft} 天后到期`,
    shortLabel: '',
  };
}

export function isRenewalAlert(dateStr?: string | null): boolean {
  const { state } = getRenewalInfo(dateStr);
  return state === 'expired' || state === 'soon';
}
