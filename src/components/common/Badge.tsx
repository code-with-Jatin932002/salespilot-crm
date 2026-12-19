import type { ReactNode } from 'react';
import { cn } from '@/utils/cn';
import type { DealStage, LeadStatus, OrgRole, Priority, TaskStatus } from '@/types';
import { LEAD_STATUS_LABEL, PRIORITY_LABEL, ROLE_LABEL, STAGE_LABEL, TASK_STATUS_LABEL } from '@/utils/format';

export type Tone = 'gray' | 'blue' | 'indigo' | 'violet' | 'green' | 'amber' | 'red' | 'cyan';

const tones: Record<Tone, string> = {
  gray: 'bg-slate-100 text-slate-700 ring-slate-200',
  blue: 'bg-blue-50 text-blue-700 ring-blue-200',
  indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-700 ring-amber-200',
  red: 'bg-rose-50 text-rose-700 ring-rose-200',
  cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-200',
};
const dots: Record<Tone, string> = {
  gray: 'bg-slate-400',
  blue: 'bg-blue-500',
  indigo: 'bg-indigo-500',
  violet: 'bg-violet-500',
  green: 'bg-emerald-500',
  amber: 'bg-amber-500',
  red: 'bg-rose-500',
  cyan: 'bg-cyan-500',
};

export function Badge({ tone = 'gray', dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        tones[tone],
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', dots[tone])} />}
      {children}
    </span>
  );
}

const leadTone: Record<LeadStatus, Tone> = { NEW: 'blue', CONTACTED: 'cyan', QUALIFIED: 'violet', UNQUALIFIED: 'gray', CONVERTED: 'green' };
const priorityTone: Record<Priority, Tone> = { LOW: 'gray', MEDIUM: 'amber', HIGH: 'red' };
const stageTone: Record<DealStage, Tone> = {
  NEW: 'gray',
  CONTACTED: 'blue',
  QUALIFIED: 'indigo',
  PROPOSAL: 'violet',
  NEGOTIATION: 'amber',
  WON: 'green',
  LOST: 'red',
};
const taskTone: Record<TaskStatus, Tone> = { PENDING: 'amber', IN_PROGRESS: 'blue', COMPLETED: 'green', CANCELLED: 'gray' };

export const LeadStatusBadge = ({ status }: { status: LeadStatus }) => (
  <Badge tone={leadTone[status]} dot>
    {LEAD_STATUS_LABEL[status]}
  </Badge>
);
export const PriorityBadge = ({ priority }: { priority: Priority }) => <Badge tone={priorityTone[priority]}>{PRIORITY_LABEL[priority]}</Badge>;
export const StageBadge = ({ stage }: { stage: DealStage }) => (
  <Badge tone={stageTone[stage]} dot>
    {STAGE_LABEL[stage]}
  </Badge>
);
export const TaskStatusBadge = ({ status, overdue }: { status: TaskStatus; overdue?: boolean }) =>
  overdue ? (
    <Badge tone="red" dot>
      Overdue
    </Badge>
  ) : (
    <Badge tone={taskTone[status]} dot>
      {TASK_STATUS_LABEL[status]}
    </Badge>
  );
const roleTone: Record<OrgRole, Tone> = { ORG_ADMIN: 'indigo', SALES_MANAGER: 'violet', SALES_EXECUTIVE: 'gray', VIEWER: 'cyan' };
export const RoleBadge = ({ role }: { role: OrgRole }) => (
  <Badge tone={roleTone[role]}>{ROLE_LABEL[role]}</Badge>
);
