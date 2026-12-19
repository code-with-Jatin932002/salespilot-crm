import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarDays, CheckSquare, List, Plus } from 'lucide-react';
import { TaskFormModal } from '@/components/crm/TaskFormModal';
import { Button, Card, ConfirmDialog, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, Skeleton, Tabs } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import { tasksApi } from '@/services/crm';
import type { Task, TaskStatus } from '@/types';
import { PRIORITIES, PRIORITY_LABEL, TASK_STATUS_LABEL } from '@/utils/format';
import { TaskCalendar } from './TaskCalendar';
import { TaskRow, type TaskActions } from './TaskRow';

type TaskView = 'all' | 'mine' | 'pending' | 'completed' | 'overdue';
type Mode = 'list' | 'calendar';

export default function TasksPage() {
  const { can, user, canOn, canBeyondOwn } = useAuth();
  const canReadAll = can('tasks:read:all');
  const canFilterAssignee = canBeyondOwn('tasks:read');
  const team = useTeamOptions(canFilterAssignee);

  const [view, setView] = useState<TaskView>('all');
  const [mode, setMode] = useState<Mode>('list');
  const [search, setSearch] = useState('');
  const [priority, setPriority] = useState('');
  const [assignee, setAssignee] = useState('');
  const [page, setPage] = useState(1);
  const debounced = useDebounce(search.trim(), 300);
  const [reloadKey, setReloadKey] = useState(0);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [busy, setBusy] = useState(false);

  const filters = { view, search: debounced, priority, assignedTo: assignee };
  // Pending/overdue: soonest due first; completed: most recent first.
  const sort = view === 'completed' ? { sortBy: 'dueAt', sortOrder: 'desc' } : { sortBy: 'dueAt', sortOrder: 'asc' };

  const list = useQuery(
    () => tasksApi.list({ ...filters, ...sort, page, limit: 20 }),
    [view, debounced, priority, assignee, page, reloadKey, mode],
    { enabled: mode === 'list' },
  );
  // Summary counts for the view tabs (independent of the active view/search).
  const summaryQ = useQuery(() => tasksApi.list({ limit: 1 }), [reloadKey]);
  const summary = (list.data?.meta.summary ?? summaryQ.data?.meta.summary) as
    | { pending: number; completed: number; overdue: number; cancelled: number }
    | undefined;

  const reload = () => {
    setReloadKey((k) => k + 1);
  };

  const patchLocal = (id: string, patch: Partial<Task>) =>
    list.setData((d) => d && { ...d, items: d.items.map((x) => (x.id === id ? { ...x, ...patch } : x)) });

  const actions: TaskActions = {
    canEdit: (t) => canOn('tasks:update', t.assignedToId, t.createdById),
    canDelete: (t) => can('tasks:delete') || (can('tasks:create') && t.createdById === user?.id),
    onEdit: (t) => setEditing(t),
    onDelete: (t) => setDeleting(t),
    onComplete: async (t) => {
      patchLocal(t.id, { status: 'COMPLETED', isOverdue: false, completedAt: new Date().toISOString() });
      try {
        await tasksApi.complete(t.id);
        toast.success('Task completed');
      } catch (e) {
        patchLocal(t.id, { status: t.status, isOverdue: t.isOverdue, completedAt: t.completedAt });
        toast.error(errorMessage(e));
      } finally {
        reload();
      }
    },
    onStatus: async (t, status: TaskStatus) => {
      patchLocal(t.id, { status, isOverdue: status === 'PENDING' || status === 'IN_PROGRESS' ? t.isOverdue : false });
      try {
        await tasksApi.update(t.id, { status });
        toast.success(`Task ${status === 'CANCELLED' ? 'cancelled' : `marked ${TASK_STATUS_LABEL[status].toLowerCase()}`}`);
      } catch (e) {
        patchLocal(t.id, { status: t.status, isOverdue: t.isOverdue });
        toast.error(errorMessage(e));
      } finally {
        reload();
      }
    },
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await tasksApi.remove(deleting.id);
      toast.success('Task deleted');
      setDeleting(null);
      reload();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const resetPage = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(1);
  };

  const hasFilters = Boolean(debounced || priority || assignee);
  const items = list.data?.items;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Tasks & follow-ups"
        description="Stay on top of calls, demos and every promised follow-up."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Tasks' }]}
        actions={
          <>
            <Tabs<Mode>
              value={mode}
              onChange={setMode}
              tabs={[
                {
                  value: 'list',
                  label: (
                    <span className="flex items-center gap-1.5">
                      <List className="h-3.5 w-3.5" /> List
                    </span>
                  ),
                },
                {
                  value: 'calendar',
                  label: (
                    <span className="flex items-center gap-1.5">
                      <CalendarDays className="h-3.5 w-3.5" /> Calendar
                    </span>
                  ),
                },
              ]}
            />
            {can('tasks:create') && (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
                New task
              </Button>
            )}
          </>
        }
      />

      <Tabs<TaskView>
        value={view}
        onChange={resetPage(setView)}
        className="mb-4 w-full sm:w-fit"
        tabs={[
          { value: 'all', label: 'All tasks' },
          { value: 'mine', label: 'My tasks' },
          { value: 'pending', label: 'Pending', count: summary?.pending },
          { value: 'completed', label: 'Completed', count: summary?.completed },
          { value: 'overdue', label: 'Overdue', count: summary?.overdue },
        ]}
      />

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={search} onChange={resetPage(setSearch)} placeholder="Search tasks…" className="sm:w-72" />
        <FilterSelect
          value={priority}
          onChange={resetPage(setPriority)}
          placeholder="Any priority"
          options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))}
          className="sm:w-40"
        />
        {canFilterAssignee && (
          <FilterSelect
            value={assignee}
            onChange={resetPage(setAssignee)}
            placeholder="All assignees"
            options={[{ value: 'me', label: 'Assigned to me' }, ...team.options, ...(canReadAll ? [{ value: 'unassigned', label: 'Unassigned' }] : [])]}
            className="sm:w-48"
          />
        )}
        {summary && summary.overdue > 0 && view !== 'overdue' && (
          <button onClick={() => resetPage(setView)('overdue')} className="text-[13px] font-medium text-rose-600 hover:underline sm:ml-auto">
            {summary.overdue} overdue task{summary.overdue === 1 ? '' : 's'} need attention →
          </button>
        )}
      </div>

      {mode === 'calendar' ? (
        <TaskCalendar
          filters={filters}
          actions={actions}
          reloadKey={reloadKey}
          canCreate={can('tasks:create')}
          onCreate={() => setFormOpen(true)}
        />
      ) : (
        <Card bodyClassName="p-0">
          {list.error && !list.data ? (
            <ErrorState message={list.error} onRetry={list.refetch} />
          ) : !items ? (
            <div className="divide-y divide-line">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 px-5 py-3.5">
                  <Skeleton className="h-5 w-5 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-1/2" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-full" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              icon={<CheckSquare className="h-6 w-6" />}
              title={
                hasFilters
                  ? 'No tasks match your filters'
                  : view === 'overdue'
                    ? 'Nothing overdue 🎉'
                    : view === 'completed'
                      ? 'No completed tasks yet'
                      : 'No tasks yet'
              }
              description={hasFilters ? 'Try a different search or filter.' : 'Create a task to plan your next follow-up.'}
              action={
                !hasFilters && view !== 'overdue' && can('tasks:create') ? (
                  <Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
                    New task
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <ul className={`divide-y divide-line transition-opacity ${list.refreshing ? 'opacity-60' : ''}`}>
                {items.map((t) => (
                  <TaskRow key={t.id} task={t} actions={actions} />
                ))}
              </ul>
              <Pagination
                page={list.data!.meta.page}
                totalPages={list.data!.meta.totalPages}
                total={list.data!.meta.total}
                limit={list.data!.meta.limit}
                onPageChange={setPage}
              />
            </>
          )}
        </Card>
      )}

      <TaskFormModal
        open={formOpen || Boolean(editing)}
        task={editing}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={reload}
      />
      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={confirmDelete}
        loading={busy}
        title="Delete task?"
        message={
          <>
            <strong>{deleting?.title}</strong> will be permanently removed.
          </>
        }
        confirmLabel="Delete task"
      />
    </div>
  );
}
