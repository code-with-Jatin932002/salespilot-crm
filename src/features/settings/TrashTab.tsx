import { useState } from 'react';
import toast from 'react-hot-toast';
import { RotateCcw, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState } from '@/components/common';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { trashApi } from '@/services/crm';
import type { TrashItem } from '@/types';
import { timeAgo } from '@/utils/format';

const LABEL: Record<TrashItem['type'], string> = { lead: 'Lead', contact: 'Contact', deal: 'Deal', company: 'Company' };

export function TrashTab() {
  const q = useQuery(() => trashApi.list(), []);
  const [purging, setPurging] = useState<TrashItem | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const act = async (item: TrashItem, fn: (i: TrashItem) => Promise<unknown>, message: string) => {
    setBusy(item.id);
    try {
      await fn(item);
      toast.success(message);
      await q.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
      setPurging(null);
    }
  };

  const columns: Column<TrashItem>[] = [
    { key: 'name', header: 'Name', cell: (i) => <span className="font-medium text-ink">{i.name}</span> },
    { key: 'type', header: 'Type', cell: (i) => LABEL[i.type] },
    { key: 'deleted', header: 'Deleted', cell: (i) => <span className="text-muted">{timeAgo(i.deletedAt)}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      className: 'text-right',
      cell: (i) => (
        <span className="inline-flex gap-2">
          <Button size="sm" variant="secondary" loading={busy === i.id && !purging} icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => void act(i, trashApi.restore, `${LABEL[i.type]} restored`)}>
            Restore
          </Button>
          <Button size="sm" variant="ghost" className="text-rose-600" aria-label={`Delete ${i.name} permanently`} icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setPurging(i)} />
        </span>
      ),
    },
  ];

  return (
    <div className="card overflow-hidden">
      <p className="border-b border-line px-5 py-4 text-[13px] text-muted">Deleted records stay here for {q.data?.retentionDays ?? 30} days and are then removed permanently.</p>
      <DataTable
        columns={columns}
        rows={q.data?.items}
        rowKey={(i) => `${i.type}-${i.id}`}
        loading={q.loading}
        refreshing={q.refreshing}
        error={q.error}
        onRetry={q.refetch}
        empty={<EmptyState icon={<Trash2 className="h-6 w-6" />} title="The recycle bin is empty" description="Deleted leads, contacts, deals and companies appear here." />}
      />
      <ConfirmDialog
        open={Boolean(purging)}
        onClose={() => setPurging(null)}
        onConfirm={() => purging && void act(purging, trashApi.purge, 'Permanently deleted')}
        loading={Boolean(busy)}
        title="Delete permanently?"
        message={<><strong>{purging?.name}</strong>, its notes and its files will be removed. This can't be undone.</>}
        confirmLabel="Delete permanently"
      />
    </div>
  );
}
