import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarClock, CheckCircle2, Circle, Plus } from 'lucide-react';
import { Avatar, Button, EmptyState, ErrorState, PriorityBadge, Skeleton, TaskStatusBadge } from '@/components/common';
import { TaskFormModal, type TaskDefaults } from '@/components/crm/TaskFormModal';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { tasksApi } from '@/services/crm';
import type { Task } from '@/types';
import { cn } from '@/utils/cn';
import { friendlyDue, fullName } from '@/utils/format';

/** Tasks linked to a lead or contact, with quick-complete and "Add follow-up". */
export function EntityTasks({
  filter,
  defaults,
  onChange,
}: {
  filter: { leadId: string } | { contactId: string };
  defaults: TaskDefaults;
  onChange?: () => void;
}) {
  const { can, canOn } = useAuth();
  const key = JSON.stringify(filter);
  const { data, loading, error, refetch } = useQuery(() => tasksApi.list({ ...filter, limit: 100, sortBy: 'dueAt', sortOrder: 'asc' }), [key]);
  const [modal, setModal] = useState<{ open: boolean; task: Task | null }>({ open: false, task: null });
  const [completing, setCompleting] = useState<string | null>(null);

  const canEdit = (t: Task) => canOn('tasks:update', t.assignedToId, t.createdById);

  const complete = async (t: Task) => {
    setCompleting(t.id);
    try {
      await tasksApi.complete(t.id);
      toast.success('Task completed');
      await refetch();
      onChange?.();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setCompleting(null);
    }
  };

  const items = data?.items ?? [];
  const open = items.filter((t) => t.status === 'PENDING' || t.status === 'IN_PROGRESS');
  const done = items.filter((t) => t.status === 'COMPLETED' || t.status === 'CANCELLED');

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <p className="text-[13px] text-muted">
          {open.length} open · {done.length} closed
        </p>
        {can('tasks:create') && (
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setModal({ open: true, task: null })}>
            Add follow-up
          </Button>
        )}
      </div>

      {loading && !data ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={refetch} className="py-6" />
      ) : items.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="h-6 w-6" />}
          title="No tasks yet"
          description="Schedule a follow-up so nothing slips through the cracks."
          className="py-8"
        />
      ) : (
        <ul className="space-y-2">
          {[...open, ...done].map((t) => {
            const closed = t.status === 'COMPLETED' || t.status === 'CANCELLED';
            return (
              <li
                key={t.id}
                className={cn(
                  'flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 transition',
                  canEdit(t) && 'cursor-pointer hover:border-brand-200 hover:bg-brand-50/30',
                  closed && 'opacity-70',
                )}
                onClick={() => canEdit(t) && setModal({ open: true, task: t })}
              >
                <button
                  className="shrink-0 rounded-full text-subtle transition hover:text-emerald-600 disabled:cursor-default"
                  disabled={closed || !canEdit(t) || completing === t.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    void complete(t);
                  }}
                  aria-label={closed ? 'Task closed' : `Complete ${t.title}`}
                >
                  {t.status === 'COMPLETED' ? <CheckCircle2 className="h-5 w-5 text-emerald-500" /> : <Circle className="h-5 w-5" />}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={cn('truncate text-[13px] font-medium text-ink', t.status === 'COMPLETED' && 'line-through')}>{t.title}</p>
                  <p className={cn('text-xs', t.isOverdue ? 'font-medium text-rose-600' : 'text-muted')}>{friendlyDue(t.dueAt)}</p>
                </div>
                <div className="hidden items-center gap-2 sm:flex">
                  <PriorityBadge priority={t.priority} />
                  <TaskStatusBadge status={t.status} overdue={t.isOverdue} />
                </div>
                <Avatar user={t.assignedTo} size="xs" />
                <span className="sr-only">{fullName(t.assignedTo)}</span>
              </li>
            );
          })}
        </ul>
      )}

      <TaskFormModal
        open={modal.open}
        task={modal.task}
        defaults={defaults}
        onClose={() => setModal({ open: false, task: null })}
        onSaved={() => {
          void refetch();
          onChange?.();
        }}
      />
    </div>
  );
}
