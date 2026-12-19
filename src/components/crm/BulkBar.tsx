import { useState } from 'react';
import toast from 'react-hot-toast';
import { Trash2, X } from 'lucide-react';
import { Button, ConfirmDialog } from '@/components/common';
import { FilterSelect, type Option } from '@/components/forms/Field';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import type { BulkResult } from '@/types';

/** Actions for the selected rows of a list. */
export function BulkBar({
  selected,
  onClear,
  onDone,
  run,
  canAssign,
  canDelete,
  statuses,
}: {
  selected: Set<string>;
  onClear: () => void;
  onDone: () => void;
  run: (body: Record<string, unknown>) => Promise<BulkResult>;
  canAssign: boolean;
  canDelete: boolean;
  statuses?: Option[];
}) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const team = useTeamOptions(canAssign && selected.size > 0, 'assign');
  if (!selected.size) return null;

  const act = async (body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const r = await run({ ...body, ids: [...selected] });
      if (r.updated) toast.success(`${r.updated} updated`);
      if (r.failed.length) toast.error(`${r.failed.length} not changed: ${r.failed[0].message}`, { duration: 6000 });
      onClear();
      onDone();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/60 px-4 py-2.5">
      <p className="mr-2 text-[13px] font-semibold text-brand-800">{selected.size} selected</p>
      {canAssign && <FilterSelect value="" disabled={busy} onChange={(v) => v && void act({ action: 'assign', assignedToId: v })} placeholder="Assign to…" options={team.options} className="w-44" />}
      {statuses && <FilterSelect value="" disabled={busy} onChange={(v) => v && void act({ action: 'status', status: v })} placeholder="Set status…" options={statuses} className="w-40" />}
      {canDelete && (
        <Button variant="secondary" size="sm" disabled={busy} className="text-rose-600" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => setConfirming(true)}>
          Delete
        </Button>
      )}
      <Button variant="ghost" size="sm" disabled={busy} icon={<X className="h-3.5 w-3.5" />} onClick={onClear}>
        Clear
      </Button>
      <ConfirmDialog
        open={confirming}
        onClose={() => setConfirming(false)}
        onConfirm={() => void act({ action: 'delete' })}
        loading={busy}
        title={`Delete ${selected.size} records?`}
        message="They move to the recycle bin, where an admin can restore them."
        confirmLabel="Delete"
      />
    </div>
  );
}
