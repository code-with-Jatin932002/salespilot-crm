import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Download, Eye, FileUp, MoreHorizontal, Pencil, Plus, Repeat, Target, Trash2 } from 'lucide-react';
import {
  Avatar,
  Button,
  ConfirmDialog,
  Dropdown,
  EmptyState,
  LeadStatusBadge,
  PageHeader,
  Pagination,
  PriorityBadge,
  SearchInput,
  type MenuItem,
} from '@/components/common';
import { BulkBar } from '@/components/crm/BulkBar';
import { AiScoreCell } from '@/components/crm/ai/AiLeadScore';
import { ImportModal, type ImportField } from '@/components/crm/ImportModal';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import { leadsApi } from '@/services/crm';
import type { Lead, LeadStatus } from '@/types';
import { cn } from '@/utils/cn';
import {
  LEAD_SOURCES,
  LEAD_STATUSES,
  LEAD_STATUS_LABEL,
  PRIORITIES,
  PRIORITY_LABEL,
  formatCurrency,
  formatDate,
  fullName,
  sourceLabel,
} from '@/utils/format';
import { LeadFormModal } from './LeadFormModal';
import { useListParams } from './useListParams';

/** Matches "Social media" or "social-media" to SOCIAL_MEDIA; unknown text is reported by the server. */
const toEnum = (v: string) => v.trim().toUpperCase().replace(/[\s-]+/g, '_');
const IMPORT_FIELDS: ImportField[] = [
  { key: 'firstName', label: 'First name', required: true },
  { key: 'lastName', label: 'Last name', required: true },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'company', label: 'Company' },
  { key: 'jobTitle', label: 'Job title' },
  { key: 'industry', label: 'Industry' },
  { key: 'source', label: 'Source', parse: toEnum },
  { key: 'status', label: 'Status', parse: toEnum },
  { key: 'priority', label: 'Priority', parse: toEnum },
  { key: 'budget', label: 'Budget', parse: (v) => v.replace(/[^0-9.-]/g, '') },
  { key: 'requirements', label: 'Requirements' },
];

const DEFAULTS = { sortBy: 'createdAt', sortOrder: 'desc', page: '1' };
const LIMIT = 15;

const STATUS_ACCENT: Record<LeadStatus, string> = {
  NEW: 'bg-blue-500',
  CONTACTED: 'bg-cyan-500',
  QUALIFIED: 'bg-violet-500',
  UNQUALIFIED: 'bg-slate-400',
  CONVERTED: 'bg-emerald-500',
};

export default function LeadsPage() {
  const navigate = useNavigate();
  const { can, canOn, canBeyondOwn, aiOn } = useAuth();
  const { get, set } = useListParams(DEFAULTS);
  const canSeeAll = can('leads:read:all');
  const canFilterOwner = canBeyondOwn('leads:read');
  const team = useTeamOptions(canFilterOwner);

  const [searchText, setSearchText] = useState(get('search'));
  const debounced = useDebounce(searchText, 300);
  useEffect(() => {
    if (debounced !== get('search')) set({ search: debounced });
    // Only react to the debounced text, not to URL changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const params = {
    page: Number(get('page')) || 1,
    limit: LIMIT,
    search: get('search'),
    status: get('status'),
    priority: get('priority'),
    source: get('source'),
    assignedTo: get('assignedTo'),
    sortBy: get('sortBy'),
    sortOrder: get('sortOrder'),
  };
  const list = useQuery(() => leadsApi.list(params), [JSON.stringify(params)]);

  // Status counts for the KPI strip (scoped by the backend to what the user can see).
  const counts = useQuery(async () => {
    const results = await Promise.all(LEAD_STATUSES.map((s) => leadsApi.list({ status: s, limit: 1 })));
    return Object.fromEntries(LEAD_STATUSES.map((s, i) => [s, results[i].meta.total])) as Record<LeadStatus, number>;
  }, []);

  const [modal, setModal] = useState<{ open: boolean; lead: Lead | null }>({ open: false, lead: null });
  const [deleting, setDeleting] = useState<Lead | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const canBulk = canBeyondOwn('leads:update') || can('leads:update:own');

  const refresh = () => {
    void list.refetch();
    void counts.refetch();
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      await leadsApi.export({ ...params, page: undefined, limit: undefined });
    } catch {
      toast.error('Could not export the leads');
    } finally {
      setExporting(false);
    }
  };

  const canUpdate = (l: Lead) => canOn('leads:update', l.assignedToId);

  const changeStatus = async (l: Lead, status: LeadStatus) => {
    try {
      await leadsApi.update(l.id, { status });
      toast.success(`Marked as ${LEAD_STATUS_LABEL[status]}`);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await leadsApi.remove(deleting.id);
      toast.success('Lead deleted');
      setDeleting(null);
      refresh();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const rowMenu = (l: Lead): MenuItem[] => {
    const items: MenuItem[] = [{ label: 'View details', icon: <Eye />, onClick: () => navigate(`/leads/${l.id}`) }];
    if (canUpdate(l)) {
      items.push({ label: 'Edit', icon: <Pencil />, onClick: () => setModal({ open: true, lead: l }) });
      if (l.status !== 'CONVERTED') {
        LEAD_STATUSES.filter((s) => s !== 'CONVERTED' && s !== l.status).forEach((s) =>
          items.push({ label: `Mark ${LEAD_STATUS_LABEL[s]}`, icon: <Repeat />, onClick: () => void changeStatus(l, s) }),
        );
      }
    }
    if (can('leads:delete')) items.push({ label: 'Delete', icon: <Trash2 />, danger: true, onClick: () => setDeleting(l) });
    return items;
  };

  const columns: Column<Lead>[] = [
    {
      key: 'name',
      header: 'Lead',
      sortKey: 'firstName',
      cell: (l) => (
        <div className="flex items-center gap-3">
          <Avatar user={l} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {l.firstName} {l.lastName}
            </p>
            <p className="truncate text-xs text-muted">{l.email ?? l.phone ?? '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Company',
      sortKey: 'company',
      cell: (l) => (
        <div className="min-w-0">
          <p className="truncate text-ink-2">{l.company ?? '—'}</p>
          {l.jobTitle && <p className="truncate text-xs text-muted">{l.jobTitle}</p>}
        </div>
      ),
    },
    { key: 'status', header: 'Status', sortKey: 'status', cell: (l) => <LeadStatusBadge status={l.status} /> },
    { key: 'priority', header: 'Priority', sortKey: 'priority', hideOnMobile: true, cell: (l) => <PriorityBadge priority={l.priority} /> },
    ...(aiOn('LEAD_SCORING')
      ? [
          {
            key: 'aiScore',
            header: 'AI Score',
            sortKey: 'aiScore',
            // Keyed by the saved time so a reloaded list shows fresh scores.
            cell: (l: Lead) => <AiScoreCell key={`${l.id}:${l.aiScoredAt ?? ''}`} lead={l} canScore={canUpdate(l)} />,
          } satisfies Column<Lead>,
        ]
      : []),
    { key: 'source', header: 'Source', hideOnMobile: true, cell: (l) => <span className="text-muted">{sourceLabel(l.source)}</span> },
    {
      key: 'budget',
      header: 'Budget',
      sortKey: 'budget',
      hideOnMobile: true,
      className: 'tabular-nums',
      cell: (l) => <span className="font-medium text-ink-2">{formatCurrency(l.budget)}</span>,
    },
    {
      key: 'assignee',
      header: 'Owner',
      hideOnMobile: true,
      cell: (l) => (
        <div className="flex items-center gap-2">
          <Avatar user={l.assignedTo} size="xs" />
          <span className={cn('truncate', !l.assignedTo && 'text-subtle')}>{fullName(l.assignedTo)}</span>
        </div>
      ),
    },
    { key: 'created', header: 'Created', sortKey: 'createdAt', hideOnMobile: true, cell: (l) => <span className="text-muted">{formatDate(l.createdAt)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-10 text-right',
      cell: (l) => (
        <Dropdown
          trigger={
            <button className="rounded-md p-1.5 text-subtle transition hover:bg-slate-100 hover:text-ink" aria-label={`Actions for ${l.firstName} ${l.lastName}`}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          }
          items={rowMenu(l)}
        />
      ),
    },
  ];

  const hasFilters = Boolean(params.search || params.status || params.priority || params.source || params.assignedTo);
  const total = counts.data ? Object.values(counts.data).reduce((a, b) => a + b, 0) : undefined;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Leads"
        description={canSeeAll ? 'Every prospect in your organization.' : canFilterOwner ? 'Leads assigned to you and your sales teams.' : 'Leads assigned to you.'}
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Leads' }]}
        actions={
          <>
            {can('data:export') && (
              <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={exporting} onClick={exportCsv}>
                Export
              </Button>
            )}
            {can('leads:create') && (
              <>
                <Button variant="secondary" icon={<FileUp className="h-4 w-4" />} onClick={() => setImporting(true)}>
                  Import
                </Button>
                <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModal({ open: true, lead: null })}>
                  New lead
                </Button>
              </>
            )}
          </>
        }
      />

      {/* Status KPI strip – click to filter */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          onClick={() => set({ status: undefined })}
          className={cn('card p-4 text-left transition hover:border-brand-200', !params.status && 'border-brand-300 ring-4 ring-brand-50')}
        >
          <p className="text-xs font-medium text-muted">All leads</p>
          <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{total ?? '—'}</p>
        </button>
        {LEAD_STATUSES.map((s) => (
          <button
            key={s}
            onClick={() => set({ status: params.status === s ? undefined : s })}
            className={cn('card p-4 text-left transition hover:border-brand-200', params.status === s && 'border-brand-300 ring-4 ring-brand-50')}
          >
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted">
              <span className={cn('h-1.5 w-1.5 rounded-full', STATUS_ACCENT[s])} />
              {LEAD_STATUS_LABEL[s]}
            </p>
            <p className="mt-1 text-xl font-semibold text-ink tabular-nums">{counts.data?.[s] ?? '—'}</p>
          </button>
        ))}
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <SearchInput value={searchText} onChange={setSearchText} placeholder="Search name, email, company, phone…" className="lg:w-80" />
          <div className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <FilterSelect
              value={params.status}
              onChange={(v) => set({ status: v })}
              placeholder="All statuses"
              options={LEAD_STATUSES.map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))}
              className="sm:w-36"
            />
            <FilterSelect
              value={params.priority}
              onChange={(v) => set({ priority: v })}
              placeholder="All priorities"
              options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
              className="sm:w-36"
            />
            <FilterSelect
              value={params.source}
              onChange={(v) => set({ source: v })}
              placeholder="All sources"
              options={LEAD_SOURCES.map((s) => ({ value: s, label: sourceLabel(s) }))}
              className="sm:w-40"
            />
            {canFilterOwner && (
              <FilterSelect
                value={params.assignedTo}
                onChange={(v) => set({ assignedTo: v })}
                placeholder="All owners"
                options={[{ value: 'me', label: 'Assigned to me' }, ...(canSeeAll ? [{ value: 'unassigned', label: 'Unassigned' }] : []), ...team.options]}
                className="sm:w-44"
              />
            )}
            {hasFilters && (
              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setSearchText('');
                  set({ search: undefined, status: undefined, priority: undefined, source: undefined, assignedTo: undefined });
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        <BulkBar
          selected={selected}
          onClear={() => setSelected(new Set())}
          onDone={refresh}
          run={leadsApi.bulk}
          canAssign={can('leads:assign')}
          canDelete={can('leads:delete')}
          statuses={LEAD_STATUSES.filter((s) => s !== 'CONVERTED').map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))}
        />
        <DataTable
          selection={canBulk ? { selected, onChange: setSelected } : undefined}
          columns={columns}
          rows={list.data?.items}
          rowKey={(l) => l.id}
          loading={list.loading}
          refreshing={list.refreshing}
          error={list.error}
          onRetry={list.refetch}
          onRowClick={(l) => navigate(`/leads/${l.id}`)}
          sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder as 'asc' | 'desc' }}
          onSortChange={(s) => set({ sortBy: s.sortBy, sortOrder: s.sortOrder })}
          empty={
            hasFilters ? undefined : (
              <EmptyState
                icon={<Target className="h-6 w-6" />}
                title="No leads yet"
                description="Add your first lead to start building your pipeline."
                action={
                  can('leads:create') && (
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModal({ open: true, lead: null })}>
                      New lead
                    </Button>
                  )
                }
              />
            )
          }
          footer={
            list.data && (
              <Pagination
                page={list.data.meta.page}
                totalPages={list.data.meta.totalPages}
                total={list.data.meta.total}
                limit={list.data.meta.limit}
                onPageChange={(p) => set({ page: p })}
              />
            )
          }
        />
      </div>

      <LeadFormModal open={modal.open} lead={modal.lead} onClose={() => setModal({ open: false, lead: null })} onSaved={refresh} />
      <ImportModal open={importing} onClose={() => setImporting(false)} onDone={refresh} noun="leads" fields={IMPORT_FIELDS} assignPermission="leads:assign" send={leadsApi.import} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title="Delete lead?"
        message={
          <>
            <strong>
              {deleting?.firstName} {deleting?.lastName}
            </strong>{' '}
            moves to the recycle bin, where an admin can restore it for 30 days.
          </>
        }
        confirmLabel="Delete lead"
      />
    </div>
  );
}
