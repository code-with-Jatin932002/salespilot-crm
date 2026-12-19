import { Link } from 'react-router-dom';
import { Ban, Check, Contact as ContactIcon, Handshake, MoreHorizontal, Pencil, PlayCircle, RotateCcw, Target, Trash2 } from 'lucide-react';
import { Avatar, Dropdown, PriorityBadge, TaskStatusBadge, type MenuItem } from '@/components/common';
import type { Task } from '@/types';
import { cn } from '@/utils/cn';
import { friendlyDue, fullName } from '@/utils/format';

export interface TaskActions {
  canEdit: (t: Task) => boolean;
  canDelete: (t: Task) => boolean;
  onComplete: (t: Task) => void;
  onEdit: (t: Task) => void;
  onStatus: (t: Task, status: Task['status']) => void;
  onDelete: (t: Task) => void;
}

export function LinkedEntity({ task }: { task: Task }) {
  const cls = 'inline-flex max-w-full items-center gap-1 truncate text-xs text-muted hover:text-brand-700';
  if (task.deal)
    return (
      <Link to={`/deals/${task.deal.id}`} className={cls} onClick={(e) => e.stopPropagation()}>
        <Handshake className="h-3 w-3 shrink-0" />
        <span className="truncate">{task.deal.title}</span>
      </Link>
    );
  if (task.lead)
    return (
      <Link to={`/leads/${task.lead.id}`} className={cls} onClick={(e) => e.stopPropagation()}>
        <Target className="h-3 w-3 shrink-0" />
        <span className="truncate">
          {task.lead.firstName} {task.lead.lastName}
        </span>
      </Link>
    );
  if (task.contact)
    return (
      <Link to={`/contacts/${task.contact.id}`} className={cls} onClick={(e) => e.stopPropagation()}>
        <ContactIcon className="h-3 w-3 shrink-0" />
        <span className="truncate">
          {task.contact.firstName} {task.contact.lastName}
        </span>
      </Link>
    );
  return null;
}

export function taskMenu(t: Task, a: TaskActions): MenuItem[] {
  const items: MenuItem[] = [];
  if (a.canEdit(t)) {
    items.push({ label: 'Edit', icon: <Pencil />, onClick: () => a.onEdit(t) });
    if (t.status === 'PENDING') items.push({ label: 'Mark in progress', icon: <PlayCircle />, onClick: () => a.onStatus(t, 'IN_PROGRESS') });
    if (t.status === 'COMPLETED' || t.status === 'CANCELLED') items.push({ label: 'Re-open', icon: <RotateCcw />, onClick: () => a.onStatus(t, 'PENDING') });
    if (t.status === 'PENDING' || t.status === 'IN_PROGRESS') items.push({ label: 'Cancel task', icon: <Ban />, onClick: () => a.onStatus(t, 'CANCELLED') });
  }
  if (a.canDelete(t)) items.push({ label: 'Delete', icon: <Trash2 />, danger: true, onClick: () => a.onDelete(t) });
  return items;
}

export function CompleteCheckbox({ task, onComplete, disabled }: { task: Task; onComplete: () => void; disabled?: boolean }) {
  const done = task.status === 'COMPLETED';
  const cancelled = task.status === 'CANCELLED';
  return (
    <button
      type="button"
      disabled={done || cancelled || disabled}
      onClick={(e) => {
        e.stopPropagation();
        onComplete();
      }}
      aria-label={done ? 'Completed' : `Mark “${task.title}” as complete`}
      className={cn(
        'group flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition disabled:cursor-default',
        done ? 'border-emerald-500 bg-emerald-500 text-white' : cancelled ? 'border-slate-300 bg-slate-100' : 'border-line-strong hover:border-emerald-500 hover:bg-emerald-50',
      )}
    >
      {done ? <Check className="h-3 w-3" /> : !cancelled && !disabled && <Check className="h-3 w-3 text-emerald-500 opacity-0 group-hover:opacity-100" />}
    </button>
  );
}

export function TaskRow({ task, actions }: { task: Task; actions: TaskActions }) {
  const done = task.status === 'COMPLETED';
  const muted = done || task.status === 'CANCELLED';
  const menu = taskMenu(task, actions);
  const editable = actions.canEdit(task);
  return (
    <li
      className={cn('group flex items-center gap-3 px-4 py-3 transition-colors sm:px-5', editable && 'cursor-pointer hover:bg-brand-50/40')}
      onClick={editable ? () => actions.onEdit(task) : undefined}
    >
      <CompleteCheckbox task={task} onComplete={() => actions.onComplete(task)} disabled={!editable} />
      <div className="min-w-0 flex-1">
        <p className={cn('truncate text-[13.5px] font-medium', muted ? 'text-muted line-through decoration-slate-300' : 'text-ink')}>{task.title}</p>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
          <span className={cn('text-xs whitespace-nowrap', task.isOverdue ? 'font-medium text-rose-600' : 'text-muted')}>
            {task.isOverdue && 'Overdue · '}
            {friendlyDue(task.dueAt)}
          </span>
          <LinkedEntity task={task} />
        </div>
      </div>
      <span className="hidden md:block">
        <PriorityBadge priority={task.priority} />
      </span>
      <span className="hidden sm:block">
        <TaskStatusBadge status={task.status} overdue={task.isOverdue} />
      </span>
      <span className="hidden items-center gap-2 lg:flex lg:w-40">
        <Avatar user={task.assignedTo} size="xs" />
        <span className="truncate text-xs text-muted">{fullName(task.assignedTo)}</span>
      </span>
      {menu.length > 0 ? (
        <Dropdown
          items={menu}
          trigger={
            <button className="rounded-md p-1 text-subtle hover:bg-slate-100 hover:text-ink" aria-label={`Actions for ${task.title}`}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          }
        />
      ) : (
        <span className="w-6" />
      )}
    </li>
  );
}
