import { format, startOfYear, subDays, subMonths } from 'date-fns';

export type RangeKey = '30d' | '90d' | '12m' | 'all';

export const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: '12m', label: '12 months' },
  { value: 'all', label: 'All time' },
];

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');

/** KPI window start (`from`) and how many months the trend charts should show. */
export function rangeParams(key: RangeKey, now = new Date()): { from?: string; months: number } {
  switch (key) {
    case '30d':
      return { from: ymd(subDays(now, 30)), months: 6 };
    case '90d':
      return { from: ymd(subDays(now, 90)), months: 6 };
    case '12m':
      return { from: ymd(subMonths(now, 12)), months: 12 };
    default:
      return { months: 24 };
  }
}

export type ReportPreset = '30d' | '90d' | 'ytd' | '12m' | 'all';

export const REPORT_PRESETS: { value: ReportPreset; label: string }[] = [
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: 'ytd', label: 'Year to date' },
  { value: '12m', label: 'Last 12 months' },
  { value: 'all', label: 'All time' },
];

export function presetRange(p: ReportPreset, now = new Date()): { from: string; to: string } {
  const to = ymd(now);
  switch (p) {
    case '30d':
      return { from: ymd(subDays(now, 30)), to };
    case '90d':
      return { from: ymd(subDays(now, 90)), to };
    case 'ytd':
      return { from: ymd(startOfYear(now)), to };
    case '12m':
      return { from: ymd(subMonths(now, 12)), to };
    default:
      return { from: '', to: '' };
  }
}
