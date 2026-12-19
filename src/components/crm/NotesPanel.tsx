import { useState } from 'react';
import toast from 'react-hot-toast';
import { MessageSquarePlus, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { notesApi, type NoteTarget } from '@/services/crm';
import type { Note } from '@/types';
import { formatDateTime, fullName, timeAgo } from '@/utils/format';
import { Avatar, Button, ConfirmDialog, Dropdown, EmptyState, ErrorState, Skeleton } from '../common';

/** Internal notes for a lead, contact or deal. */
export function NotesPanel({ target, onChange }: { target: NoteTarget; onChange?: () => void }) {
  const { user, can } = useAuth();
  const key = JSON.stringify(target);
  const { data, loading, error, refetch, setData } = useQuery(() => notesApi.list(target), [key]);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<{ id: string; content: string } | null>(null);
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async () => {
    if (!draft.trim()) return;
    setSaving(true);
    try {
      const note = await notesApi.create(target, draft.trim());
      setData((prev) => [note, ...(prev ?? [])]);
      setDraft('');
      toast.success('Note added');
      onChange?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async () => {
    if (!editing?.content.trim()) return;
    setBusy(true);
    try {
      const updated = await notesApi.update(editing.id, editing.content.trim());
      setData((prev) => prev?.map((n) => (n.id === updated.id ? updated : n)));
      setEditing(null);
      toast.success('Note updated');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await notesApi.remove(deleting.id);
      setData((prev) => prev?.filter((n) => n.id !== deleting.id));
      setDeleting(null);
      toast.success('Note deleted');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const canEdit = (n: Note) => can('notes:manage') && (n.authorId === user?.id || can('notes:moderate'));

  return (
    <div>
      {can('notes:manage') && (
      <div className="mb-5 rounded-xl border border-line bg-slate-50/50 p-3 focus-within:border-brand-300 focus-within:ring-4 focus-within:ring-brand-50">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void add();
          }}
          placeholder="Write an internal note…"
          aria-label="New note"
          rows={3}
          maxLength={10000}
          className="w-full resize-none bg-transparent text-sm placeholder:text-subtle focus:outline-none"
        />
        <div className="flex items-center justify-between">
          <span className="text-xs text-subtle">⌘/Ctrl + Enter to save</span>
          <Button size="sm" onClick={add} loading={saving} disabled={!draft.trim()} icon={<MessageSquarePlus className="h-3.5 w-3.5" />}>
            Add note
          </Button>
        </div>
      </div>
      )}

      <div className="space-y-3">
        {loading && !data ? (
          Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-20 w-full rounded-xl" />)
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} className="py-6" />
        ) : !data?.length ? (
          <EmptyState title="No notes yet" description="Notes are visible to your team only." className="py-6" />
        ) : (
          data.map((n) => (
            <article key={n.id} className="rounded-xl border border-line bg-white p-4">
              <header className="mb-2 flex items-center gap-2.5">
                <Avatar user={n.author} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-medium text-ink">{fullName(n.author, 'Former member')}</p>
                  <p className="text-xs text-subtle" title={formatDateTime(n.createdAt)}>
                    {timeAgo(n.createdAt)}
                    {n.updatedAt !== n.createdAt && ' · edited'}
                  </p>
                </div>
                {canEdit(n) && (
                  <Dropdown
                    trigger={
                      <button className="rounded-md p-1 text-subtle hover:bg-slate-100 hover:text-ink" aria-label="Note actions">
                        <MoreHorizontal className="h-4 w-4" />
                      </button>
                    }
                    items={[
                      { label: 'Edit', icon: <Pencil />, onClick: () => setEditing({ id: n.id, content: n.content }) },
                      { label: 'Delete', icon: <Trash2 />, danger: true, onClick: () => setDeleting(n) },
                    ]}
                  />
                )}
              </header>
              {editing?.id === n.id ? (
                <div>
                  <textarea
                    className="input"
                    rows={3}
                    value={editing.content}
                    aria-label="Edit note"
                    onChange={(e) => setEditing({ ...editing, content: e.target.value })}
                  />
                  <div className="mt-2 flex justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                    <Button size="sm" onClick={saveEdit} loading={busy}>
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm leading-relaxed whitespace-pre-wrap text-ink-2">{n.content}</p>
              )}
            </article>
          ))
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={busy}
        title="Delete note?"
        message="This note will be permanently removed."
        confirmLabel="Delete"
      />
    </div>
  );
}
