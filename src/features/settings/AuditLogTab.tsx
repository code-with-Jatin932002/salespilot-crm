import { useState } from 'react';
import { Pagination } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { auditApi } from '@/services/crm';
import type { AuditLogEntry } from '@/types';
import { formatDateTime, fullName } from '@/utils/format';

const GROUPS = [
  { value: 'auth', label: 'Sign-in & security' },
  { value: 'lead', label: 'Leads' },
  { value: 'contact', label: 'Contacts' },
  { value: 'company', label: 'Companies' },
  { value: 'deal', label: 'Deals' },
  { value: 'invitation', label: 'Invitations' },
  { value: 'member', label: 'Members' },
  { value: 'organization', label: 'Organization' },
];

/** "lead.deleted" → "Lead deleted" */
const actionLabel = (a: string) => {
  const s = a.replace(/[._]/g, ' ');
  return s[0].toUpperCase() + s.slice(1);
};
const details = (m: Record<string, unknown>) =>
  Object.entries(m)
    .filter(([k, v]) => v !== null && !/id$/i.test(k))
    .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : String(v)}`)
    .join(' · ');

const COLUMNS: Column<AuditLogEntry>[] = [
  { key: 'when', header: 'When', cell: (l) => <span className="whitespace-nowrap text-muted">{formatDateTime(l.createdAt)}</span> },
  { key: 'who', header: 'Who', cell: (l) => <span className="font-medium text-ink">{fullName(l.actor, 'System')}</span> },
  { key: 'what', header: 'Action', cell: (l) => actionLabel(l.action) },
  { key: 'details', header: 'Details', cell: (l) => <span className="line-clamp-2 text-muted">{details(l.metadata) || '—'}</span> },
  { key: 'ip', header: 'IP address', hideOnMobile: true, cell: (l) => <span className="text-muted">{l.ipAddress ?? '—'}</span> },
];

export function AuditLogTab() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [actorId, setActorId] = useState('');
  const team = useTeamOptions();
  const q = useQuery(() => auditApi.list({ page, limit: 25, action, actorId }), [page, action, actorId]);
  const filter = (fn: (v: string) => void) => (v: string) => {
    fn(v);
    setPage(1);
  };
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap gap-2 border-b border-line p-4">
        <FilterSelect className="w-48" value={action} onChange={filter(setAction)} placeholder="All actions" options={GROUPS} />
        <FilterSelect className="w-48" value={actorId} onChange={filter(setActorId)} placeholder="Everyone" options={team.options} />
      </div>
      <DataTable
        columns={COLUMNS}
        rows={q.data?.items}
        rowKey={(l) => l.id}
        loading={q.loading}
        refreshing={q.refreshing}
        error={q.error}
        onRetry={q.refetch}
        footer={q.data && <Pagination {...q.data.meta} onPageChange={setPage} />}
      />
    </div>
  );
}
