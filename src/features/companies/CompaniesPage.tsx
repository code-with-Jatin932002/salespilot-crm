import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building, Plus } from 'lucide-react';
import { Avatar, Button, EmptyState, PageHeader, Pagination, SearchInput } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { companiesApi } from '@/services/crm';
import type { Company } from '@/types';
import { formatDate, fullName } from '@/utils/format';
import { useListParams } from '../leads/useListParams';
import { CompanyFormModal } from './CompanyFormModal';

const DEFAULTS = { sortBy: 'createdAt', sortOrder: 'desc', page: '1' };

const COLUMNS: Column<Company>[] = [
  {
    key: 'name',
    header: 'Company',
    sortKey: 'name',
    cell: (c) => (
      <div className="flex items-center gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
          <Building className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{c.name}</p>
          <p className="truncate text-xs text-muted">{c.website ?? c.industry ?? '—'}</p>
        </div>
      </div>
    ),
  },
  { key: 'contacts', header: 'Contacts', className: 'tabular-nums', cell: (c) => c._count?.contacts ?? 0 },
  { key: 'phone', header: 'Phone', hideOnMobile: true, cell: (c) => c.phone ?? '—' },
  {
    key: 'owner',
    header: 'Owner',
    hideOnMobile: true,
    cell: (c) => (
      <div className="flex items-center gap-2">
        <Avatar user={c.owner} size="xs" />
        <span className="truncate">{fullName(c.owner, 'No owner')}</span>
      </div>
    ),
  },
  { key: 'created', header: 'Created', sortKey: 'createdAt', hideOnMobile: true, cell: (c) => <span className="text-muted">{formatDate(c.createdAt)}</span> },
];

export default function CompaniesPage() {
  const navigate = useNavigate();
  const { can, canBeyondOwn } = useAuth();
  const { get, set } = useListParams(DEFAULTS);
  const canFilterOwner = canBeyondOwn('companies:read');
  const team = useTeamOptions(canFilterOwner);
  const [searchText, setSearchText] = useState(get('search'));
  const debounced = useDebounce(searchText, 300);
  const [creating, setCreating] = useState(false);
  useEffect(() => {
    if (debounced !== get('search')) set({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const params = { page: Number(get('page')) || 1, limit: 15, search: get('search'), owner: get('owner'), sortBy: get('sortBy'), sortOrder: get('sortOrder') };
  const list = useQuery(() => companiesApi.list(params), [JSON.stringify(params)]);
  const newButton = can('companies:create') && (
    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setCreating(true)}>
      New company
    </Button>
  );

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Companies"
        description="The businesses your contacts work for. Typing a company on a contact adds it here."
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Companies' }]}
        actions={newButton}
      />
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
          <SearchInput value={searchText} onChange={setSearchText} placeholder="Search name, email, website…" className="sm:w-80" />
          {canFilterOwner && (
            <FilterSelect value={params.owner} onChange={(v) => set({ owner: v })} placeholder="All owners" options={[{ value: 'me', label: 'Owned by me' }, ...team.options]} className="sm:w-44" />
          )}
        </div>
        <DataTable
          columns={COLUMNS}
          rows={list.data?.items}
          rowKey={(c) => c.id}
          loading={list.loading}
          refreshing={list.refreshing}
          error={list.error}
          onRetry={list.refetch}
          onRowClick={(c) => navigate(`/companies/${c.id}`)}
          sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder as 'asc' | 'desc' }}
          onSortChange={(s) => set({ sortBy: s.sortBy, sortOrder: s.sortOrder })}
          empty={params.search || params.owner ? undefined : <EmptyState icon={<Building className="h-6 w-6" />} title="No companies yet" description="Add a company, or fill in the company field on a contact." action={newButton} />}
          footer={list.data && <Pagination {...list.data.meta} onPageChange={(p) => set({ page: p })} />}
        />
      </div>
      <CompanyFormModal open={creating} onClose={() => setCreating(false)} onSaved={(c) => navigate(`/companies/${c.id}`)} />
    </div>
  );
}
