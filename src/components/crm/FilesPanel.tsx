import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Download, FileText, Trash2, Upload } from 'lucide-react';
import { Button, ConfirmDialog, EmptyState, ErrorState, Skeleton } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { attachmentsApi, type NoteTarget } from '@/services/crm';
import type { Attachment } from '@/types';
import { formatDateTime, fullName } from '@/utils/format';

const MAX_BYTES = 10 * 1024 * 1024;
const size = (b: number) => (b < 1024 ? `${b} B` : b < 1024 * 1024 ? `${Math.round(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

export function FilesPanel({ target, onChange }: { target: NoteTarget; onChange?: () => void }) {
  const { can, user } = useAuth();
  const files = useQuery(() => attachmentsApi.list(target), [JSON.stringify(target)]);
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<Attachment | null>(null);

  const upload = async (list: FileList | null) => {
    const chosen = [...(list ?? [])];
    if (!chosen.length) return;
    setBusy(true);
    for (const f of chosen) {
      if (f.size > MAX_BYTES) {
        toast.error(`${f.name} is larger than 10 MB`);
        continue;
      }
      try {
        await attachmentsApi.upload(target, f);
        toast.success(`${f.name} uploaded`);
      } catch (e) {
        toast.error(`${f.name}: ${errorMessage(e)}`);
      }
    }
    setBusy(false);
    if (input.current) input.current.value = '';
    void files.refetch();
    onChange?.();
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await attachmentsApi.remove(deleting.id);
      toast.success('File deleted');
      void files.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
      setDeleting(null);
    }
  };

  if (files.error && !files.data) return <ErrorState message={files.error} onRetry={files.refetch} />;
  return (
    <div className="space-y-4">
      {can('notes:manage') && (
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" loading={busy && !deleting} icon={<Upload className="h-3.5 w-3.5" />} onClick={() => input.current?.click()}>
            Upload files
          </Button>
          <span className="text-xs text-muted">Up to 10 MB each</span>
          <input ref={input} type="file" multiple hidden aria-label="Upload files" onChange={(e) => void upload(e.target.files)} />
        </div>
      )}
      {!files.data ? (
        <Skeleton className="h-16 w-full" />
      ) : files.data.length === 0 ? (
        <EmptyState title="No files yet" description="Quotes, contracts and other documents appear here." className="py-8" />
      ) : (
        <ul className="divide-y divide-line">
          {files.data.map((f) => (
            <li key={f.id} className="flex items-center gap-3 py-2.5">
              <FileText className="h-5 w-5 shrink-0 text-brand-600" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-ink">{f.fileName}</span>
                <span className="block truncate text-xs text-muted">
                  {size(f.size)} · {fullName(f.uploadedBy, 'Deleted user')} · {formatDateTime(f.createdAt)}
                </span>
              </span>
              <Button variant="ghost" size="icon" aria-label={`Download ${f.fileName}`} icon={<Download className="h-4 w-4" />} onClick={() => attachmentsApi.download(f).catch((e) => toast.error(errorMessage(e)))} />
              {can('notes:manage') && (f.uploadedById === user?.id || can('notes:moderate')) && (
                <Button variant="ghost" size="icon" aria-label={`Delete ${f.fileName}`} icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(f)} />
              )}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={Boolean(deleting)} onClose={() => setDeleting(null)} onConfirm={remove} loading={busy} title="Delete file?" message={`“${deleting?.fileName}” will be permanently removed.`} confirmLabel="Delete file" />
    </div>
  );
}
