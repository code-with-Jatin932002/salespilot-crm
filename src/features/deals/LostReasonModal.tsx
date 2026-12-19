import { useState } from 'react';
import { Button, Modal } from '@/components/common';
import { Textarea } from '@/components/forms/Field';

const QUICK_REASONS = ['Budget constraints', 'Chose a competitor', 'Project postponed', 'No decision maker buy-in', 'Pricing too high'];

/** Asks for an optional reason before a deal is marked as lost. */
export function LostReasonModal({
  open,
  dealTitle,
  onCancel,
  onConfirm,
  loading,
}: {
  open: boolean;
  dealTitle?: string;
  onCancel: () => void;
  onConfirm: (reason: string | undefined) => void;
  loading?: boolean;
}) {
  const [reason, setReason] = useState('');
  const close = () => {
    setReason('');
    onCancel();
  };
  const confirm = () => {
    const r = reason.trim();
    setReason('');
    onConfirm(r ? r.slice(0, 500) : undefined);
  };
  return (
    <Modal
      open={open}
      onClose={close}
      size="sm"
      busy={loading}
      title="Mark deal as lost"
      description={dealTitle}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={loading}>
            Cancel
          </Button>
          <Button variant="danger" onClick={confirm} loading={loading}>
            Mark as lost
          </Button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-1.5">
        {QUICK_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setReason(r)}
            className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
              reason === r ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-line text-ink-2 hover:bg-slate-50'
            }`}
          >
            {r}
          </button>
        ))}
      </div>
      <Textarea
        label="Reason (optional)"
        rows={3}
        maxLength={500}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Why was this deal lost? This helps reporting."
      />
    </Modal>
  );
}
