import { Link } from 'react-router-dom';
import {
  ArrowRightLeft,
  Briefcase,
  CheckCircle2,
  CircleDot,
  ClipboardList,
  Handshake,
  CalendarDays,
  Mail,
  MessageSquare,
  Paperclip,
  Pencil,
  PhoneCall,
  Repeat,
  Sparkles,
  UserPlus,
  Users,
} from 'lucide-react';
import type { Activity, ActivityType } from '@/types';
import { cn } from '@/utils/cn';
import { formatDateTime, fullName, timeAgo } from '@/utils/format';
import { EmptyState, Skeleton } from '../common/States';

const META: Record<ActivityType, { icon: typeof CircleDot; color: string }> = {
  LEAD_CREATED: { icon: Sparkles, color: 'bg-blue-50 text-blue-600 ring-blue-100' },
  LEAD_UPDATED: { icon: Pencil, color: 'bg-slate-50 text-slate-600 ring-slate-100' },
  LEAD_ASSIGNED: { icon: UserPlus, color: 'bg-cyan-50 text-cyan-600 ring-cyan-100' },
  LEAD_STATUS_CHANGED: { icon: Repeat, color: 'bg-violet-50 text-violet-600 ring-violet-100' },
  LEAD_CONVERTED: { icon: ArrowRightLeft, color: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  CONTACT_CREATED: { icon: Users, color: 'bg-indigo-50 text-indigo-600 ring-indigo-100' },
  CONTACT_UPDATED: { icon: Pencil, color: 'bg-slate-50 text-slate-600 ring-slate-100' },
  DEAL_CREATED: { icon: Briefcase, color: 'bg-amber-50 text-amber-600 ring-amber-100' },
  DEAL_UPDATED: { icon: Pencil, color: 'bg-slate-50 text-slate-600 ring-slate-100' },
  DEAL_ASSIGNED: { icon: UserPlus, color: 'bg-cyan-50 text-cyan-600 ring-cyan-100' },
  DEAL_STAGE_CHANGED: { icon: Handshake, color: 'bg-violet-50 text-violet-600 ring-violet-100' },
  TASK_CREATED: { icon: ClipboardList, color: 'bg-sky-50 text-sky-600 ring-sky-100' },
  TASK_UPDATED: { icon: Pencil, color: 'bg-slate-50 text-slate-600 ring-slate-100' },
  TASK_COMPLETED: { icon: CheckCircle2, color: 'bg-emerald-50 text-emerald-600 ring-emerald-100' },
  NOTE_ADDED: { icon: MessageSquare, color: 'bg-rose-50 text-rose-500 ring-rose-100' },
  CALL_LOGGED: { icon: PhoneCall, color: 'bg-teal-50 text-teal-600 ring-teal-100' },
  MEETING_LOGGED: { icon: CalendarDays, color: 'bg-teal-50 text-teal-600 ring-teal-100' },
  EMAIL_SENT: { icon: Mail, color: 'bg-blue-50 text-blue-600 ring-blue-100' },
  FILE_ADDED: { icon: Paperclip, color: 'bg-slate-50 text-slate-600 ring-slate-100' },
};

/** Where an activity should link to. */
function activityLink(a: Activity) {
  if (a.dealId) return `/deals/${a.dealId}`;
  if (a.leadId) return `/leads/${a.leadId}`;
  if (a.contactId) return `/contacts/${a.contactId}`;
  if (a.taskId) return `/tasks`;
  return undefined;
}

export function ActivityTimeline({
  activities,
  loading,
  compact,
  linkEntities = true,
  emptyText = 'No activity yet.',
}: {
  activities: Activity[] | undefined;
  loading?: boolean;
  compact?: boolean;
  linkEntities?: boolean;
  emptyText?: string;
}) {
  if (loading && !activities) {
    return (
      <div className="space-y-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex gap-3">
            <Skeleton className="h-8 w-8 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-1/3" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (!activities?.length) return <EmptyState title="Nothing here yet" description={emptyText} className="py-8" />;

  return (
    <ol className="relative">
      {activities.map((a, i) => {
        const { icon: Icon, color } = META[a.type] ?? { icon: CircleDot, color: 'bg-slate-50 text-slate-500 ring-slate-100' };
        const href = linkEntities ? activityLink(a) : undefined;
        const preview = typeof a.metadata?.preview === 'string' ? a.metadata.preview : null;
        return (
          <li key={a.id} className={cn('relative flex gap-3', compact ? 'pb-4' : 'pb-5', i === activities.length - 1 && 'pb-0')}>
            {i < activities.length - 1 && <span className="absolute top-9 bottom-0 left-4 w-px bg-line" aria-hidden />}
            <span className={cn('relative z-[1] flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4', color)}>
              <Icon className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1 pt-1">
              <p className="text-[13px] leading-snug text-ink-2">
                {href ? (
                  <Link to={href} className="transition hover:text-brand-700">
                    {a.description}
                  </Link>
                ) : (
                  a.description
                )}
              </p>
              {preview && !compact && <p className="mt-1 line-clamp-2 rounded-lg bg-slate-50 px-3 py-2 text-[13px] text-muted">“{preview}”</p>}
              <p className="mt-0.5 text-xs text-subtle" title={formatDateTime(a.createdAt)}>
                {fullName(a.actor, 'System')} · {timeAgo(a.createdAt)}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
