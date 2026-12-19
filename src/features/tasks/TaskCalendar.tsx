import { useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button, Card, EmptyState, ErrorState, Skeleton } from '@/components/common';
import { useQuery } from '@/hooks/useQuery';
import { tasksApi, type Params } from '@/services/crm';
import type { Task } from '@/types';
import { cn } from '@/utils/cn';
import { PRIORITY_LABEL } from '@/utils/format';
import { CompleteCheckbox, LinkedEntity, type TaskActions } from './TaskRow';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function chipClass(t: Task) {
  if (t.status === 'COMPLETED') return 'bg-emerald-50 text-emerald-700 line-through decoration-emerald-300';
  if (t.status === 'CANCELLED') return 'bg-slate-100 text-slate-500 line-through';
  if (t.isOverdue) return 'bg-rose-50 text-rose-700 ring-1 ring-rose-200';
  if (t.priority === 'HIGH') return 'bg-amber-50 text-amber-800';
  if (t.priority === 'MEDIUM') return 'bg-brand-50 text-brand-700';
  return 'bg-slate-100 text-slate-700';
}

function TaskLine({ task, actions }: { task: Task; actions: TaskActions }) {
  const editable = actions.canEdit(task);
  return (
    <li className="flex items-start gap-2.5 py-2.5">
      <span className="mt-0.5">
        <CompleteCheckbox task={task} onComplete={() => actions.onComplete(task)} disabled={!editable} />
      </span>
      <button className="min-w-0 flex-1 text-left disabled:cursor-default" disabled={!editable} onClick={() => actions.onEdit(task)}>
        <p className={cn('truncate text-[13px] font-medium', task.status === 'COMPLETED' ? 'text-muted line-through' : 'text-ink')}>{task.title}</p>
        <p className={cn('text-xs', task.isOverdue ? 'text-rose-600' : 'text-muted')}>
          {task.dueAt ? format(parseISO(task.dueAt), 'h:mm a') : 'Any time'} · {PRIORITY_LABEL[task.priority]}
        </p>
      </button>
      <span className="max-w-[40%]">
        <LinkedEntity task={task} />
      </span>
    </li>
  );
}

/** Month calendar of tasks by due date, with a day panel (desktop) or agenda list (mobile). */
export function TaskCalendar({
  filters,
  actions,
  reloadKey,
  onCreate,
  canCreate,
}: {
  filters: Params;
  actions: TaskActions;
  reloadKey: number;
  onCreate: () => void;
  canCreate: boolean;
}) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const [selected, setSelected] = useState<Date | null>(null);

  const { gridStart, gridEnd, days } = useMemo(() => {
    const start = startOfWeek(startOfMonth(month), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(month), { weekStartsOn: 1 });
    return { gridStart: start, gridEnd: end, days: eachDayOfInterval({ start, end }) };
  }, [month]);

  const filterKey = JSON.stringify(filters);
  const q = useQuery(
    () =>
      tasksApi.list({
        ...filters,
        dueFrom: gridStart.toISOString(),
        dueTo: new Date(gridEnd.getFullYear(), gridEnd.getMonth(), gridEnd.getDate(), 23, 59, 59, 999).toISOString(),
        limit: 500,
        page: 1,
        sortBy: 'dueAt',
        sortOrder: 'asc',
      }),
    [month.getTime(), filterKey, reloadKey],
  );

  const byDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of q.data?.items ?? []) {
      if (!t.dueAt) continue;
      const key = format(parseISO(t.dueAt), 'yyyy-MM-dd');
      map.set(key, [...(map.get(key) ?? []), t]);
    }
    return map;
  }, [q.data]);

  const tasksOn = (d: Date) => byDay.get(format(d, 'yyyy-MM-dd')) ?? [];
  const selectedTasks = selected ? tasksOn(selected) : [];
  const monthDays = days.filter((d) => isSameMonth(d, month) && tasksOn(d).length > 0);

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
      <h2 className="text-base font-semibold text-ink">{format(month, 'MMMM yyyy')}</h2>
      <div className="flex items-center gap-1.5">
        <Button variant="secondary" size="sm" onClick={() => setMonth(startOfMonth(new Date()))}>
          Today
        </Button>
        <Button variant="ghost" size="icon" aria-label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );

  if (q.error && !q.data) {
    return (
      <Card bodyClassName="p-0">
        {header}
        <ErrorState message={q.error} onRetry={q.refetch} />
      </Card>
    );
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
      <Card bodyClassName="p-0" className="overflow-hidden">
        {header}
        {/* Desktop / tablet month grid */}
        <div className={cn('hidden md:block', q.refreshing && 'opacity-70 transition-opacity')}>
          <div className="grid grid-cols-7 border-b border-line bg-slate-50/70">
            {WEEKDAYS.map((d) => (
              <div key={d} className="px-2 py-2 text-center text-[11px] font-semibold tracking-wide text-muted uppercase">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const list = tasksOn(day);
              const inMonth = isSameMonth(day, month);
              const isSel = selected && isSameDay(day, selected);
              return (
                <div
                  key={day.toISOString()}
                  role="button"
                  tabIndex={0}
                  aria-label={`${format(day, 'EEEE, MMMM d')}: ${list.length} tasks`}
                  onClick={() => setSelected(day)}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setSelected(day)}
                  className={cn(
                    'min-h-[112px] cursor-pointer border-r border-b border-line p-1.5 transition-colors last:border-r-0 [&:nth-child(7n)]:border-r-0',
                    inMonth ? 'bg-white hover:bg-slate-50/70' : 'bg-slate-50/50 text-subtle',
                    isSel && 'bg-brand-50/60 ring-2 ring-brand-300 ring-inset',
                  )}
                >
                  <div className="mb-1 flex justify-end">
                    <span
                      className={cn(
                        'flex h-6 w-6 items-center justify-center rounded-full text-xs font-medium',
                        isToday(day) ? 'bg-brand-600 text-white' : inMonth ? 'text-ink-2' : 'text-subtle',
                      )}
                    >
                      {format(day, 'd')}
                    </span>
                  </div>
                  {q.loading && !q.data ? (
                    inMonth && day.getDate() % 3 === 0 ? <Skeleton className="h-4 w-full" /> : null
                  ) : (
                    <div className="space-y-1">
                      {list.slice(0, 3).map((t) => (
                        <button
                          key={t.id}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (actions.canEdit(t)) actions.onEdit(t);
                            else setSelected(day);
                          }}
                          title={t.title}
                          className={cn('block w-full truncate rounded px-1.5 py-0.5 text-left text-[11px] font-medium', chipClass(t))}
                        >
                          {t.dueAt && <span className="opacity-70">{format(parseISO(t.dueAt), 'HH:mm')} </span>}
                          {t.title}
                        </button>
                      ))}
                      {list.length > 3 && <p className="px-1.5 text-[11px] font-medium text-brand-700">+{list.length - 3} more</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Mobile agenda */}
        <div className="md:hidden">
          {q.loading && !q.data ? (
            <div className="space-y-2 p-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : monthDays.length === 0 ? (
            <EmptyState icon={<CalendarDays className="h-6 w-6" />} title="No tasks this month" className="py-10" />
          ) : (
            <div className="divide-y divide-line">
              {monthDays.map((d) => (
                <section key={d.toISOString()} className="px-4 py-3">
                  <h3 className={cn('text-xs font-semibold tracking-wide uppercase', isToday(d) ? 'text-brand-700' : 'text-muted')}>
                    {isToday(d) ? 'Today · ' : ''}
                    {format(d, 'EEE, MMM d')}
                  </h3>
                  <ul className="divide-y divide-line">
                    {tasksOn(d).map((t) => (
                      <TaskLine key={t.id} task={t} actions={actions} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Day panel */}
      <Card
        className="hidden md:block xl:self-start"
        title={selected ? format(selected, 'EEEE, MMMM d') : 'Select a day'}
        subtitle={selected ? `${selectedTasks.length} task${selectedTasks.length === 1 ? '' : 's'} due` : 'Click a day to see its tasks'}
        action={
          canCreate ? (
            <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={onCreate}>
              New
            </Button>
          ) : undefined
        }
      >
        {!selected ? (
          <EmptyState icon={<CalendarDays className="h-6 w-6" />} title="No day selected" className="py-6" />
        ) : selectedTasks.length === 0 ? (
          <EmptyState title="Nothing due" description="Enjoy the free time — or plan a follow-up." className="py-6" />
        ) : (
          <ul className="-my-2.5 divide-y divide-line">
            {selectedTasks.map((t) => (
              <TaskLine key={t.id} task={t} actions={actions} />
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
