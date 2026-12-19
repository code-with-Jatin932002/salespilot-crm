import { useState } from 'react';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2, UsersRound } from 'lucide-react';
import { Avatar, Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from '@/components/common';
import type { QueryState } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { salesTeamsApi } from '@/services/crm';
import type { SalesTeam } from '@/types';
import { fullName } from '@/utils/format';
import { SalesTeamModal } from './SalesTeamModal';

/** Sales teams: admins manage all of them, sales managers see the ones they run. */
export function SalesTeamsPanel({ query, canManage, onChanged }: { query: QueryState<SalesTeam[]>; canManage: boolean; onChanged: () => void }) {
  const [form, setForm] = useState<{ team: SalesTeam | null } | null>(null);
  const [deleting, setDeleting] = useState<SalesTeam | null>(null);
  const [busy, setBusy] = useState(false);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await salesTeamsApi.remove(deleting.id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      onChanged();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const create = canManage && (
    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setForm({ team: null })}>
      Create team
    </Button>
  );

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3">
        <p className="text-[13px] text-muted">
          {canManage ? 'A sales manager can work on the records of everyone in their teams.' : 'The teams you manage.'}
        </p>
        {Boolean(query.data?.length) && create}
      </div>
      {query.loading && !query.data ? (
        <div className="space-y-3 p-5">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : query.error ? (
        <ErrorState message={query.error} onRetry={query.refetch} />
      ) : !query.data?.length ? (
        <EmptyState
          icon={<UsersRound className="h-6 w-6" />}
          title="No sales teams yet"
          description={
            canManage
              ? 'Create a team, choose its sales manager and add sales executives.'
              : 'Your organization admin has not assigned you a team yet. Until then you only see your own records.'
          }
          action={create || undefined}
        />
      ) : (
        <ul className="divide-y divide-line">
          {query.data.map((t) => (
            <li key={t.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
              <div className="min-w-0 sm:w-64">
                <p className="truncate font-medium text-ink">{t.name}</p>
                <p className="truncate text-xs text-muted">
                  {t.manager ? `Managed by ${fullName(t.manager)}` : <span className="font-medium text-amber-700">No manager assigned</span>}
                </p>
              </div>
              <div className="flex min-w-0 flex-1 flex-wrap gap-2">
                {t.members.length === 0 && <span className="text-[13px] text-subtle">No members</span>}
                {t.members.map((m) => (
                  <span key={m.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-slate-50 py-0.5 pr-2.5 pl-0.5 text-[13px] text-ink-2">
                    <Avatar user={m} size="xs" />
                    {fullName(m)}
                    {m.status === 'INACTIVE' && <span className="text-xs text-subtle">(inactive)</span>}
                  </span>
                ))}
              </div>
              {canManage && (
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => setForm({ team: t })} aria-label={`Edit ${t.name}`}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setDeleting(t)} aria-label={`Delete ${t.name}`}>
                    Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {form && <SalesTeamModal team={form.team} onClose={() => setForm(null)} onSaved={onChanged} />}
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title={`Delete ${deleting?.name}?`}
        message="The manager loses access to these members' records. Members keep their accounts and all their records."
        confirmLabel="Delete team"
      />
    </div>
  );
}
