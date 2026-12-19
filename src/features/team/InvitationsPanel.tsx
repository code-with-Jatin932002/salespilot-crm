import { useState } from 'react';
import toast from 'react-hot-toast';
import { MailPlus, MoreHorizontal, RefreshCw, XCircle } from 'lucide-react';
import { Badge, ConfirmDialog, Dropdown, EmptyState, RoleBadge } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import type { QueryState } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { invitationsApi } from '@/services/crm';
import type { Invitation, OrgRole } from '@/types';
import { formatDate, fullName, timeAgo } from '@/utils/format';

function InviteStatus({ inv }: { inv: Invitation }) {
  if (inv.status === 'ACCEPTED') return <Badge tone="green" dot>Accepted</Badge>;
  if (inv.status === 'REVOKED') return <Badge tone="gray" dot>Revoked</Badge>;
  if (inv.isExpired) return <Badge tone="red" dot>Expired</Badge>;
  return <Badge tone="amber" dot>Pending</Badge>;
}

export function InvitationsPanel({
  query,
  status,
  onStatusChange,
  canManage,
  onResend,
}: {
  query: QueryState<Invitation[]>;
  status: string;
  onStatusChange: (s: string) => void;
  canManage: boolean;
  onResend: (v: { email: string; role: OrgRole }) => void;
}) {
  const [revoking, setRevoking] = useState<Invitation | null>(null);
  const [busy, setBusy] = useState(false);

  const revoke = async () => {
    if (!revoking) return;
    setBusy(true);
    try {
      await invitationsApi.revoke(revoking.id);
      toast.success('Invitation revoked');
      setRevoking(null);
      await query.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<Invitation>[] = [
    { key: 'email', header: 'Email', cell: (i) => <span className="font-medium text-ink">{i.email}</span> },
    { key: 'role', header: 'Role', cell: (i) => <RoleBadge role={i.role} /> },
    { key: 'invitedBy', header: 'Invited by', cell: (i) => fullName(i.invitedBy), hideOnMobile: true },
    { key: 'status', header: 'Status', cell: (i) => <InviteStatus inv={i} /> },
    {
      key: 'expires',
      header: 'Expires',
      hideOnMobile: true,
      cell: (i) =>
        i.status === 'ACCEPTED' ? (
          <span className="text-muted">Accepted {timeAgo(i.acceptedAt)}</span>
        ) : (
          <span className={i.isExpired ? 'text-rose-600' : ''} title={formatDate(i.expiresAt)}>
            {i.isExpired ? 'Expired ' : ''}
            {timeAgo(i.expiresAt)}
          </span>
        ),
    },
    { key: 'created', header: 'Sent', cell: (i) => formatDate(i.createdAt), hideOnMobile: true },
    ...(canManage
      ? [
          {
            key: 'actions',
            header: '',
            className: 'text-right',
            cell: (i: Invitation) =>
              i.status === 'ACCEPTED' ? null : (
                <Dropdown
                  trigger={
                    <button className="rounded-md p-1.5 text-subtle hover:bg-slate-100 hover:text-ink" aria-label="Invitation actions">
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  }
                  items={[
                    { label: 'Re-send (new link)', icon: <RefreshCw />, onClick: () => onResend({ email: i.email, role: i.role }) },
                    ...(i.status === 'PENDING' ? [{ label: 'Revoke', icon: <XCircle />, danger: true, onClick: () => setRevoking(i) }] : []),
                  ]}
                />
              ),
          },
        ]
      : []),
  ];

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <p className="text-[13px] text-muted">Invitation links are single-use and expire after 72 hours.</p>
        <FilterSelect
          className="w-40"
          value={status}
          onChange={onStatusChange}
          placeholder="All statuses"
          options={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'ACCEPTED', label: 'Accepted' },
            { value: 'REVOKED', label: 'Revoked' },
          ]}
        />
      </div>
      <DataTable
        columns={columns}
        rows={query.data}
        rowKey={(i) => i.id}
        loading={query.loading}
        refreshing={query.refreshing}
        error={query.error}
        onRetry={query.refetch}
        empty={<EmptyState icon={<MailPlus className="h-6 w-6" />} title="No invitations" description="Invite teammates to collaborate in SalesPilot." />}
      />
      <ConfirmDialog
        open={Boolean(revoking)}
        onClose={() => setRevoking(null)}
        onConfirm={revoke}
        loading={busy}
        title="Revoke invitation?"
        message={
          <>
            The invitation link sent to <strong>{revoking?.email}</strong> will stop working immediately.
          </>
        }
        confirmLabel="Revoke"
      />
    </div>
  );
}
