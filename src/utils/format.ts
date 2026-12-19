import { format, formatDistanceToNowStrict, isToday, isTomorrow, isYesterday, parseISO } from 'date-fns';
import type { DealStage, LeadSource, LeadStatus, OrgRole, Priority, TaskStatus } from '@/types';

const toDate = (d: string | Date) => (typeof d === 'string' ? parseISO(d) : d);

let defaultCurrency = 'USD';
/** The organization's currency; set when the session loads. */
export const setDefaultCurrency = (c: string | undefined) => {
  defaultCurrency = c ?? 'USD';
};
export const getDefaultCurrency = () => defaultCurrency;

export function formatCurrency(value: number | null | undefined, currency = defaultCurrency, opts: { compact?: boolean } = {}) {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    notation: opts.compact ? 'compact' : 'standard',
    maximumFractionDigits: opts.compact ? 1 : value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export const formatNumber = (n: number | null | undefined) =>
  n === null || n === undefined ? '—' : new Intl.NumberFormat('en-US').format(n);

export const formatPercent = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n}%`);

export const formatDate = (d: string | Date | null | undefined, pattern = 'MMM d, yyyy') => (d ? format(toDate(d), pattern) : '—');

export const formatDateTime = (d: string | Date | null | undefined) => (d ? format(toDate(d), 'MMM d, yyyy · h:mm a') : '—');

export const timeAgo = (d: string | Date | null | undefined) =>
  d ? formatDistanceToNowStrict(toDate(d), { addSuffix: true }) : '—';

export function friendlyDue(d: string | null | undefined) {
  if (!d) return 'No due date';
  const date = toDate(d);
  const time = format(date, 'h:mm a');
  if (isToday(date)) return `Today, ${time}`;
  if (isTomorrow(date)) return `Tomorrow, ${time}`;
  if (isYesterday(date)) return `Yesterday, ${time}`;
  return format(date, 'MMM d, h:mm a');
}

export const monthLabel = (ym: string) => format(parseISO(`${ym}-01`), 'MMM yy');

export const fullName = (u: { firstName: string; lastName: string } | null | undefined, fallback = 'Unassigned') =>
  u ? `${u.firstName} ${u.lastName}` : fallback;

export const initials = (u: { firstName: string; lastName: string } | null | undefined) =>
  u ? `${u.firstName[0] ?? ''}${u.lastName[0] ?? ''}`.toUpperCase() : '?';

const titleCase = (s: string) =>
  s
    .toLowerCase()
    .split('_')
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');

export const LEAD_STATUS_LABEL: Record<LeadStatus, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  UNQUALIFIED: 'Unqualified',
  CONVERTED: 'Converted',
};
export const PRIORITY_LABEL: Record<Priority, string> = { LOW: 'Low', MEDIUM: 'Medium', HIGH: 'High' };
export const STAGE_LABEL: Record<DealStage, string> = {
  NEW: 'New',
  CONTACTED: 'Contacted',
  QUALIFIED: 'Qualified',
  PROPOSAL: 'Proposal',
  NEGOTIATION: 'Negotiation',
  WON: 'Won',
  LOST: 'Lost',
};
export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  PENDING: 'Pending',
  IN_PROGRESS: 'In progress',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
};
export const ROLE_LABEL: Record<OrgRole, string> = {
  ORG_ADMIN: 'Admin',
  SALES_MANAGER: 'Sales Manager',
  SALES_EXECUTIVE: 'Sales Executive',
  VIEWER: 'Viewer',
};
export const ORG_ROLES = Object.keys(ROLE_LABEL) as OrgRole[];
export const ROLE_DESCRIPTION: Record<OrgRole, string> = {
  ORG_ADMIN: 'Full access: team, settings and every CRM record.',
  SALES_MANAGER: 'Works on the records of the sales teams they manage. Assign teams in the Sales teams tab.',
  SALES_EXECUTIVE: 'Works on their own leads, contacts, deals and tasks.',
  VIEWER: 'Can see all CRM records and reports but not change anything.',
};
export const sourceLabel = (s: LeadSource) => (s === 'EMAIL_CAMPAIGN' ? 'Email Campaign' : titleCase(s));

export const LEAD_STATUSES: LeadStatus[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED'];
export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH'];
export const LEAD_SOURCES: LeadSource[] = [
  'WEBSITE',
  'REFERRAL',
  'SOCIAL_MEDIA',
  'EMAIL_CAMPAIGN',
  'COLD_CALL',
  'EVENT',
  'PARTNER',
  'ADVERTISING',
  'OTHER',
];
export const DEAL_STAGES: DealStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST'];
export const TASK_STATUSES: TaskStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];

/** Stage colors used by Kanban, badges and charts – one source of truth. */
export const STAGE_COLOR: Record<DealStage, string> = {
  NEW: '#94a3b8',
  CONTACTED: '#60a5fa',
  QUALIFIED: '#818cf8',
  PROPOSAL: '#a78bfa',
  NEGOTIATION: '#f59e0b',
  WON: '#10b981',
  LOST: '#f43f5e',
};

export const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#06b6d4', '#f97316', '#64748b', '#84cc16'];

/** Converts an ISO date to the value format of <input type="date">. */
export const toDateInput = (d: string | null | undefined) => (d ? format(toDate(d), 'yyyy-MM-dd') : '');
export const toTimeInput = (d: string | null | undefined) => (d ? format(toDate(d), 'HH:mm') : '');
