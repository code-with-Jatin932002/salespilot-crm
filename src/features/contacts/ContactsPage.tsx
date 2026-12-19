import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Contact as ContactIcon, Download, Eye, FileUp, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { Avatar, Button, ConfirmDialog, Dropdown, EmptyState, PageHeader, Pagination, SearchInput, type MenuItem } from '@/components/common';
import { BulkBar } from '@/components/crm/BulkBar';
import { ImportModal, type ImportField } from '@/components/crm/ImportModal';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage, httpStatus } from '@/services/api';
import { contactsApi } from '@/services/crm';
import type { Contact } from '@/types';
import { cn } from '@/utils/cn';
import { formatDate, fullName } from '@/utils/format';
import { useListParams } from '../leads/useListParams';
import { ContactFormModal } from './ContactFormModal';

const IMPORT_FIELDS: ImportField[] = [
  { key: 'firstName', label: 'First name', required: true },
  { key: 'lastName', label: 'Last name', required: true },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
  { key: 'company', label: 'Company' },
  { key: 'jobTitle', label: 'Job title' },
  { key: 'industry', label: 'Industry' },
  { key: 'address', label: 'Address' },
  { key: 'description', label: 'Description' },
];

const DEFAULTS = { sortBy: 'createdAt', sortOrder: 'desc', page: '1' };
const LIMIT = 15;

export default function ContactsPage() {
  const navigate = useNavigate();
  const { can, canOn, canBeyondOwn } = useAuth();
  const { get, set } = useListParams(DEFAULTS);
  const canSeeAll = can('contacts:read:all');
  const canFilterOwner = canBeyondOwn('contacts:read');
  const team = useTeamOptions(canFilterOwner);

  const [searchText, setSearchText] = useState(get('search'));
  const [industryText, setIndustryText] = useState(get('industry'));
  const debounced = useDebounce(searchText, 300);
  const debouncedIndustry = useDebounce(industryText, 400);
  useEffect(() => {
    if (debounced !== get('search')) set({ search: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);
  useEffect(() => {
    if (debouncedIndustry !== get('industry')) set({ industry: debouncedIndustry });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedIndustry]);

  const params = {
    page: Number(get('page')) || 1,
    limit: LIMIT,
    search: get('search'),
    industry: get('industry'),
    owner: get('owner'),
    sortBy: get('sortBy'),
    sortOrder: get('sortOrder'),
  };
  const list = useQuery(() => contactsApi.list(params), [JSON.stringify(params)]);

  const [modal, setModal] = useState<{ open: boolean; contact: Contact | null }>({ open: false, contact: null });
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const canBulk = can('contacts:assign', 'contacts:delete');

  const exportCsv = async () => {
    setExporting(true);
    try {
      await contactsApi.export({ ...params, page: undefined, limit: undefined });
    } catch {
      toast.error('Could not export the contacts');
    } finally {
      setExporting(false);
    }
  };

  const canUpdate = (c: Contact) => canOn('contacts:update', c.ownerId);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await contactsApi.remove(deleting.id);
      toast.success('Contact deleted');
      setDeleting(null);
      void list.refetch();
    } catch (e) {
      toast.error(httpStatus(e) === 409 ? errorMessage(e) : errorMessage(e, 'Could not delete this contact'), { duration: 6000 });
      setDeleting(null);
    } finally {
      setBusy(false);
    }
  };

  const rowMenu = (c: Contact): MenuItem[] => {
    const items: MenuItem[] = [{ label: 'View details', icon: <Eye />, onClick: () => navigate(`/contacts/${c.id}`) }];
    if (canUpdate(c)) items.push({ label: 'Edit', icon: <Pencil />, onClick: () => setModal({ open: true, contact: c }) });
    if (can('contacts:delete')) items.push({ label: 'Delete', icon: <Trash2 />, danger: true, onClick: () => setDeleting(c) });
    return items;
  };

  const columns: Column<Contact>[] = [
    {
      key: 'name',
      header: 'Name',
      sortKey: 'firstName',
      cell: (c) => (
        <div className="flex items-center gap-3">
          <Avatar user={c} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {c.firstName} {c.lastName}
            </p>
            <p className="truncate text-xs text-muted">{c.jobTitle ?? '—'}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'company',
      header: 'Company',
      sortKey: 'company',
      cell: (c) => (
        <div className="min-w-0">
          <p className="truncate text-ink-2">{c.company ?? '—'}</p>
          {c.industry && <p className="truncate text-xs text-muted">{c.industry}</p>}
        </div>
      ),
    },
    {
      key: 'contact',
      header: 'Email / Phone',
      hideOnMobile: true,
      cell: (c) => (
        <div className="min-w-0">
          <p className="truncate text-ink-2">{c.email ?? '—'}</p>
          {c.phone && <p className="truncate text-xs text-muted">{c.phone}</p>}
        </div>
      ),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideOnMobile: true,
      cell: (c) => (
        <div className="flex items-center gap-2">
          <Avatar user={c.owner} size="xs" />
          <span className={cn('truncate', !c.owner && 'text-subtle')}>{fullName(c.owner, 'No owner')}</span>
        </div>
      ),
    },
    {
      key: 'deals',
      header: 'Deals',
      hideOnMobile: true,
      className: 'tabular-nums',
      cell: (c) => (
        <span className={cn('inline-flex min-w-6 justify-center rounded-full px-2 py-0.5 text-xs font-medium', c._count?.deals ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-muted')}>
          {c._count?.deals ?? 0}
        </span>
      ),
    },
    { key: 'created', header: 'Created', sortKey: 'createdAt', hideOnMobile: true, cell: (c) => <span className="text-muted">{formatDate(c.createdAt)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'w-10 text-right',
      cell: (c) => (
        <Dropdown
          trigger={
            <button className="rounded-md p-1.5 text-subtle transition hover:bg-slate-100 hover:text-ink" aria-label={`Actions for ${c.firstName} ${c.lastName}`}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          }
          items={rowMenu(c)}
        />
      ),
    },
  ];

  const hasFilters = Boolean(params.search || params.industry || params.owner);

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Contacts"
        description={canSeeAll ? 'Customers and stakeholders across your organization.' : canFilterOwner ? 'Contacts you and your sales teams work with.' : 'Contacts you own or work with.'}
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Contacts' }]}
        actions={
          <>
            {can('data:export') && (
              <Button variant="secondary" icon={<Download className="h-4 w-4" />} loading={exporting} onClick={exportCsv}>
                Export
              </Button>
            )}
            {can('contacts:create') && (
              <>
                <Button variant="secondary" icon={<FileUp className="h-4 w-4" />} onClick={() => setImporting(true)}>
                  Import
                </Button>
                <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModal({ open: true, contact: null })}>
                  New contact
                </Button>
              </>
            )}
          </>
        }
      />

      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-line p-4 lg:flex-row lg:items-center">
          <SearchInput value={searchText} onChange={setSearchText} placeholder="Search name, email, company, phone…" className="lg:w-80" />
          <div className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
            <input
              value={industryText}
              onChange={(e) => setIndustryText(e.target.value)}
              placeholder="Industry"
              aria-label="Filter by industry"
              className="h-9 rounded-lg border border-line-strong bg-white px-3 text-[13px] shadow-[0_1px_2px_rgb(16_24_40/0.04)] placeholder:text-subtle focus:border-brand-500 focus:ring-4 focus:ring-brand-100 focus:outline-none sm:w-40"
            />
            {canFilterOwner && (
              <FilterSelect
                value={params.owner}
                onChange={(v) => set({ owner: v })}
                placeholder="All owners"
                options={[{ value: 'me', label: 'Owned by me' }, ...(canSeeAll ? [{ value: 'unassigned', label: 'No owner' }] : []), ...team.options]}
                className="sm:w-44"
              />
            )}
            {hasFilters && (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearchText('');
                  setIndustryText('');
                  set({ search: undefined, industry: undefined, owner: undefined });
                }}
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        <BulkBar selected={selected} onClear={() => setSelected(new Set())} onDone={() => void list.refetch()} run={contactsApi.bulk} canAssign={can('contacts:assign')} canDelete={can('contacts:delete')} />
        <DataTable
          selection={canBulk ? { selected, onChange: setSelected } : undefined}
          columns={columns}
          rows={list.data?.items}
          rowKey={(c) => c.id}
          loading={list.loading}
          refreshing={list.refreshing}
          error={list.error}
          onRetry={list.refetch}
          onRowClick={(c) => navigate(`/contacts/${c.id}`)}
          sort={{ sortBy: params.sortBy, sortOrder: params.sortOrder as 'asc' | 'desc' }}
          onSortChange={(s) => set({ sortBy: s.sortBy, sortOrder: s.sortOrder })}
          empty={
            hasFilters ? undefined : (
              <EmptyState
                icon={<ContactIcon className="h-6 w-6" />}
                title="No contacts yet"
                description="Create contacts directly or convert qualified leads."
                action={
                  can('contacts:create') && (
                    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setModal({ open: true, contact: null })}>
                      New contact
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

      <ContactFormModal open={modal.open} contact={modal.contact} onClose={() => setModal({ open: false, contact: null })} onSaved={() => void list.refetch()} />
      <ImportModal open={importing} onClose={() => setImporting(false)} onDone={() => void list.refetch()} noun="contacts" fields={IMPORT_FIELDS} assignPermission="contacts:assign" send={contactsApi.import} />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title="Delete contact?"
        message={
          <>
            <strong>
              {deleting?.firstName} {deleting?.lastName}
            </strong>{' '}
            moves to the recycle bin, where an admin can restore it for 30 days. Contacts created from a converted lead
            can't be deleted.
          </>
        }
        confirmLabel="Delete contact"
      />
    </div>
  );
}
