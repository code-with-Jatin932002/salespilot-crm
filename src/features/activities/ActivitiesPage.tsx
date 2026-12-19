import { useState } from 'react';
import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { CalendarRange, RotateCcw } from 'lucide-react';
import { Button, Card, ErrorState, PageHeader } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { ActivityTimeline } from '@/components/crm/ActivityTimeline';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import { activitiesApi, type Params } from '@/services/crm';
import type { Activity, ActivityType } from '@/types';
import { cn } from '@/utils/cn';
import { formatNumber } from '@/utils/format';

const PAGE_SIZE = 30;

const ENTITY_OPTIONS = [
  { value: 'LEAD', label: 'Leads' },
  { value: 'CONTACT', label: 'Contacts' },
  { value: 'DEAL', label: 'Deals' },
  { value: 'TASK', label: 'Tasks' },
];

const TYPE_LABEL: Record<ActivityType, string> = {
  LEAD_CREATED: 'Lead created',
  LEAD_UPDATED: 'Lead updated',
  LEAD_ASSIGNED: 'Lead assigned',
  LEAD_STATUS_CHANGED: 'Lead status changed',
  LEAD_CONVERTED: 'Lead converted',
  CONTACT_CREATED: 'Contact created',
  CONTACT_UPDATED: 'Contact updated',
  DEAL_CREATED: 'Deal created',
  DEAL_UPDATED: 'Deal updated',
  DEAL_ASSIGNED: 'Deal assigned',
  DEAL_STAGE_CHANGED: 'Deal stage changed',
  TASK_CREATED: 'Task created',
  TASK_UPDATED: 'Task updated',
  TASK_COMPLETED: 'Task completed',
  NOTE_ADDED: 'Note added',
  CALL_LOGGED: 'Call logged',
  MEETING_LOGGED: 'Meeting logged',
  EMAIL_SENT: 'Email sent',
  FILE_ADDED: 'File added',
};
const TYPE_OPTIONS = (Object.keys(TYPE_LABEL) as ActivityType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }));

interface Filters {
  entityType: string;
  type: string;
  actorId: string;
  from: string;
  to: string;
}
const EMPTY: Filters = { entityType: '', type: '', actorId: '', from: '', to: '' };

function dayLabel(iso: string) {
  const d = parseISO(iso);
  if (isToday(d)) return 'Today';
  if (isYesterday(d)) return 'Yesterday';
  return format(d, 'EEEE, d MMMM yyyy');
}

function groupByDay(items: Activity[]) {
  const groups: { key: string; label: string; items: Activity[] }[] = [];
  for (const a of items) {
    const key = format(parseISO(a.createdAt), 'yyyy-MM-dd');
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(a);
    else groups.push({ key, label: dayLabel(a.createdAt), items: [a] });
  }
  return groups;
}

export default function ActivitiesPage() {
  const { can, canBeyondOwn } = useAuth();
  const canFilterMember = canBeyondOwn('activities:read');
  const team = useTeamOptions(canFilterMember);
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const set = (k: keyof Filters) => (v: string) => setFilters((f) => ({ ...f, [k]: v }));
  const active = Object.values(filters).some(Boolean);
  const invalid = Boolean(filters.from && filters.to && filters.from > filters.to);

  const params: Params = {
    entityType: filters.entityType || undefined,
    type: filters.type || undefined,
    actorId: filters.actorId || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
  };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Activity"
        description={can('activities:read:all')
            ? 'Everything happening across your organization’s CRM.'
            : canFilterMember
              ? 'Activity on the records of you and your sales teams.'
              : 'A history of activity on your leads, contacts, deals and tasks.'}
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Activity' }]}
      />

      <div className="card flex flex-wrap items-center gap-2 p-4">
        <FilterSelect className="w-36" value={filters.entityType} onChange={set('entityType')} placeholder="All records" aria-label="Record type" options={ENTITY_OPTIONS} />
        <FilterSelect className="w-52" value={filters.type} onChange={set('type')} placeholder="All activity types" aria-label="Activity type" options={TYPE_OPTIONS} />
        {canFilterMember && (
          <FilterSelect className="w-44" value={filters.actorId} onChange={set('actorId')} placeholder="Anyone" aria-label="Performed by" options={team.options} />
        )}
        <div className={cn('flex items-center gap-1.5 rounded-lg border bg-white px-2.5', invalid ? 'border-rose-400' : 'border-line-strong')}>
          <CalendarRange className="h-4 w-4 text-subtle" />
          <input
            type="date"
            aria-label="From date"
            value={filters.from}
            max={filters.to || undefined}
            onChange={(e) => set('from')(e.target.value)}
            className="h-9 bg-transparent text-[13px] text-ink focus:outline-none"
          />
          <span className="text-subtle">–</span>
          <input
            type="date"
            aria-label="To date"
            value={filters.to}
            min={filters.from || undefined}
            onChange={(e) => set('to')(e.target.value)}
            className="h-9 bg-transparent text-[13px] text-ink focus:outline-none"
          />
        </div>
        {active && (
          <Button variant="ghost" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={() => setFilters(EMPTY)}>
            Reset
          </Button>
        )}
      </div>

      {invalid ? (
        <p className="text-[13px] font-medium text-rose-600">The start date must be before the end date.</p>
      ) : (
        // Remount the feed whenever filters change so accumulated pages reset cleanly.
        <Feed key={JSON.stringify(params)} params={params} filtered={active} />
      )}
    </div>
  );
}

function Feed({ params, filtered }: { params: Params; filtered: boolean }) {
  const first = useQuery(() => activitiesApi.list({ ...params, page: 1, limit: PAGE_SIZE }), []);
  const [more, setMore] = useState<Activity[]>([]);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [totalPages, setTotalPages] = useState<number | null>(null);

  if (first.error && !first.data) {
    return (
      <div className="card">
        <ErrorState message={first.error} onRetry={first.refetch} />
      </div>
    );
  }

  const items = [...(first.data?.items ?? []), ...more];
  const total = first.data?.meta.total;
  const pages = totalPages ?? first.data?.meta.totalPages ?? 1;
  const hasMore = page < pages;

  const loadMore = async () => {
    setLoadingMore(true);
    setMoreError(null);
    try {
      const next = page + 1;
      const res = await activitiesApi.list({ ...params, page: next, limit: PAGE_SIZE });
      // Guard against duplicates if new activity was logged between page loads.
      setMore((m) => {
        const seen = new Set([...(first.data?.items ?? []), ...m].map((a) => a.id));
        return [...m, ...res.items.filter((a) => !seen.has(a.id))];
      });
      setPage(next);
      setTotalPages(res.meta.totalPages);
    } catch (e) {
      setMoreError(errorMessage(e));
    } finally {
      setLoadingMore(false);
    }
  };

  if (first.loading && !first.data) {
    return (
      <Card>
        <ActivityTimeline activities={undefined} loading />
      </Card>
    );
  }

  if (!items.length) {
    return (
      <Card>
        <ActivityTimeline activities={[]} emptyText={filtered ? 'No activity matches these filters.' : 'No activity yet. Create a lead or deal to get started.'} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {total !== undefined && (
        <p className="text-xs text-muted">
          Showing {formatNumber(items.length)} of {formatNumber(total)} activities
        </p>
      )}
      {groupByDay(items).map((g) => (
        <section key={g.key}>
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">{g.label}</h2>
          <Card>
            <ActivityTimeline activities={g.items} />
          </Card>
        </section>
      ))}
      {moreError && <p className="text-center text-[13px] text-rose-600">{moreError}</p>}
      {hasMore && (
        <div className="flex justify-center">
          <Button variant="secondary" onClick={loadMore} loading={loadingMore}>
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
