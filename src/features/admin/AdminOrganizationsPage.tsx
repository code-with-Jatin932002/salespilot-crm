import { useState } from 'react';
import toast from 'react-hot-toast';
import { Building2, CheckCircle2, Eye, MoreHorizontal, Pencil, Plus, Power, PowerOff, ShieldCheck, Sparkles, UserRound, Users, UsersRound, XCircle } from 'lucide-react';
import { Badge, Button, ConfirmDialog, Dropdown, EmptyState, PageHeader, Pagination, SearchInput, StatCard } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { organizationsApi } from '@/services/crm';
import type { Organization } from '@/types';
import { formatDate, formatNumber } from '@/utils/format';
import { CreateOrganizationModal } from './CreateOrganizationModal';
import { OrganizationDetailModal } from './OrganizationDetailModal';

export default function AdminOrganizationsPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(search.trim());
  const stats = useQuery(() => organizationsApi.platformStats(), []);
  const orgs = useQuery(() => organizationsApi.list({ page, limit: 10, search: debounced, status }), [page, debounced, status]);
  const [selected, setSelected] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [toggling, setToggling] = useState<Organization | null>(null);
  const [busy, setBusy] = useState(false);

  const applyStatus = async () => {
    if (!toggling) return;
    const next = toggling.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    setBusy(true);
    try {
      await organizationsApi.setStatus(toggling.id, next);
      toast.success(`${toggling.name} ${next === 'ACTIVE' ? 'activated' : 'deactivated'}`);
      setToggling(null);
      void orgs.refetch();
      void stats.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<Organization>[] = [
    {
      key: 'name',
      header: 'Organization',
      cell: (o) => (
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-sm font-semibold text-brand-700">
            {o.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{o.name}</p>
            <p className="truncate text-xs text-muted">{o.slug}</p>
          </div>
        </div>
      ),
    },
    { key: 'industry', header: 'Industry', cell: (o) => o.industry ?? <span className="text-subtle">—</span>, hideOnMobile: true },
    { key: 'email', header: 'Email', cell: (o) => o.email ?? <span className="text-subtle">—</span>, hideOnMobile: true },
    { key: 'members', header: 'Members', cell: (o) => <span className="tabular-nums">{o.memberCount ?? 0}</span> },
    {
      key: 'status',
      header: 'Status',
      cell: (o) => (
        <Badge tone={o.status === 'ACTIVE' ? 'green' : 'red'} dot>
          {o.status === 'ACTIVE' ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    { key: 'created', header: 'Created', cell: (o) => formatDate(o.createdAt), hideOnMobile: true },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (o) => (
        <Dropdown
          trigger={
            <button className="rounded-md p-1.5 text-subtle hover:bg-slate-100 hover:text-ink" aria-label={`Actions for ${o.name}`}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          }
          items={[
            { label: 'View & edit', icon: <Pencil />, onClick: () => setSelected(o.id) },
            o.status === 'ACTIVE'
              ? { label: 'Deactivate', icon: <PowerOff />, danger: true, onClick: () => setToggling(o) }
              : { label: 'Activate', icon: <Power />, onClick: () => setToggling(o) },
          ]}
        />
      ),
    },
  ];

  const s = stats.data;
  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Organizations"
        description="Every tenant on the SalesPilot platform."
        breadcrumbs={[{ label: 'Platform' }, { label: 'Organizations' }]}
        actions={
          <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
            Create organization
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Organizations" value={formatNumber(s?.organizations.total)} loading={stats.loading} icon={<Building2 className="h-5 w-5" />} hint={s && `${s.organizations.newLast30Days} new in 30 days`} />
        <StatCard label="Active" value={formatNumber(s?.organizations.active)} loading={stats.loading} accent="green" icon={<CheckCircle2 className="h-5 w-5" />} />
        <StatCard label="Inactive" value={formatNumber(s?.organizations.inactive)} loading={stats.loading} accent="red" icon={<XCircle className="h-5 w-5" />} />
        <StatCard label="New (30 days)" value={formatNumber(s?.organizations.newLast30Days)} loading={stats.loading} accent="cyan" icon={<Sparkles className="h-5 w-5" />} />
        <StatCard label="Users" value={formatNumber(s?.users.total)} loading={stats.loading} accent="violet" icon={<Users className="h-5 w-5" />} hint={s && `${s.users.active} active`} />
        <StatCard label="Org admins" value={formatNumber(s?.members.orgAdmins)} loading={stats.loading} accent="amber" icon={<ShieldCheck className="h-5 w-5" />} />
        <StatCard label="Sales managers" value={formatNumber(s?.members.salesManagers)} loading={stats.loading} accent="violet" icon={<UsersRound className="h-5 w-5" />} />
        <StatCard label="Viewers" value={formatNumber(s?.members.viewers)} loading={stats.loading} accent="cyan" icon={<Eye className="h-5 w-5" />} />
        <StatCard label="Sales executives" value={formatNumber(s?.members.salesExecutives)} loading={stats.loading} accent="blue" icon={<UserRound className="h-5 w-5" />} />
      </div>
      {stats.error && <p className="text-[13px] text-rose-600">Couldn't load platform statistics: {stats.error}</p>}

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-3 sm:flex-row sm:items-center">
          <SearchInput
            className="sm:w-72"
            value={search}
            onChange={(v) => {
              setSearch(v);
              setPage(1);
            }}
            placeholder="Search by name or email…"
          />
          <FilterSelect
            className="sm:ml-auto sm:w-40"
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            placeholder="All statuses"
            options={[
              { value: 'ACTIVE', label: 'Active' },
              { value: 'INACTIVE', label: 'Inactive' },
            ]}
          />
        </div>
        <DataTable
          columns={columns}
          rows={orgs.data?.items}
          rowKey={(o) => o.id}
          loading={orgs.loading}
          refreshing={orgs.refreshing}
          error={orgs.error}
          onRetry={orgs.refetch}
          onRowClick={(o) => setSelected(o.id)}
          empty={<EmptyState icon={<Building2 className="h-6 w-6" />} title="No organizations found" description={debounced || status ? 'Try a different search or filter.' : 'Create the first organization and its admin to get started.'} />}
          footer={
            orgs.data && (
              <Pagination page={orgs.data.meta.page} totalPages={orgs.data.meta.totalPages} total={orgs.data.meta.total} limit={orgs.data.meta.limit} onPageChange={setPage} />
            )
          }
        />
      </div>

      <CreateOrganizationModal
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={() => {
          void orgs.refetch();
          void stats.refetch();
        }}
      />
      <OrganizationDetailModal orgId={selected} onClose={() => setSelected(null)} onSaved={() => void orgs.refetch()} />
      <ConfirmDialog
        open={Boolean(toggling)}
        onClose={() => setToggling(null)}
        onConfirm={applyStatus}
        loading={busy}
        tone={toggling?.status === 'ACTIVE' ? 'danger' : 'primary'}
        title={toggling?.status === 'ACTIVE' ? `Deactivate ${toggling?.name}?` : `Activate ${toggling?.name}?`}
        confirmLabel={toggling?.status === 'ACTIVE' ? 'Deactivate' : 'Activate'}
        message={
          toggling?.status === 'ACTIVE'
            ? 'All members of this organization will be signed out immediately and blocked from signing in. Their data is kept and access returns if you reactivate it.'
            : 'Members of this organization will be able to sign in again.'
        }
      />
    </div>
  );
}
