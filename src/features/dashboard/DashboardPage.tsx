import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlarmClock,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  CircleDollarSign,
  ClipboardList,
  Contact,
  Percent,
  Sparkles,
  Target,
  Trophy,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import {
  Avatar,
  Card,
  EmptyState,
  ErrorState,
  LeadStatusBadge,
  PageHeader,
  Skeleton,
  StageBadge,
  StatCard,
  Tabs,
} from '@/components/common';
import { ChartCard } from '@/components/charts/ChartCard';
import { FilterSelect } from '@/components/forms/Field';
import { ActivityTimeline } from '@/components/crm/ActivityTimeline';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { dashboardApi } from '@/services/crm';
import type { DashboardOverview, OrgRole, StageStat } from '@/types';
import { cn } from '@/utils/cn';
import { STAGE_COLOR, STAGE_LABEL, formatCurrency, formatNumber, formatPercent, friendlyDue, fullName, timeAgo } from '@/utils/format';
import { DonutChart, LeadsChart, PerformanceChart, RevenueChart, StageChart } from './charts';
import { sourceDonutData } from './chartData';
import { RANGE_OPTIONS, rangeParams, type RangeKey } from './ranges';

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const DASHBOARD_SCOPE: Record<OrgRole, string> = {
  ORG_ADMIN: '',
  SALES_MANAGER: ' — showing you and your sales teams',
  SALES_EXECUTIVE: ' — showing your own pipeline and activity',
  VIEWER: ' — you have read-only access',
};

export default function DashboardPage() {
  const { user, organization, role, can, canBeyondOwn } = useAuth();
  const currency = organization?.settings?.currency ?? 'USD';
  const canFilterMember = canBeyondOwn('reports:read');
  const team = useTeamOptions(canFilterMember);

  const [range, setRange] = useState<RangeKey>('12m');
  const [params, setParams] = useState(() => rangeParams('12m'));
  const [hour] = useState(() => new Date().getHours());
  const [userId, setUserId] = useState('');

  const changeRange = (r: RangeKey) => {
    setRange(r);
    setParams(rangeParams(r));
  };

  const q = { from: params.from, months: params.months, userId: userId || undefined };
  const overview = useQuery(() => dashboardApi.overview(q), [params, userId]);
  const sales = useQuery(() => dashboardApi.sales(q), [params, userId]);
  const leads = useQuery(() => dashboardApi.leads(q), [params, userId]);

  const k = overview.data?.kpis;
  const kLoading = overview.loading && !k;
  const money = (v: number | undefined) => (v === undefined ? '—' : formatCurrency(v, currency, { compact: v >= 100_000 }));
  const performance = (sales.data?.teamPerformance ?? []).filter((m) => !userId || m.user.id === userId);

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title={`${greeting(hour)}, ${user?.firstName ?? ''} 👋`}
        description={
          <>
            Here's what's happening at <span className="font-medium text-ink-2">{organization?.name}</span>
            {role && DASHBOARD_SCOPE[role]}.
          </>
        }
        actions={
          <>
            {canFilterMember && (
              <FilterSelect
                className="w-48"
                value={userId}
                onChange={setUserId}
                placeholder="Whole team"
                aria-label="Filter by team member"
                options={team.options}
              />
            )}
            <Tabs tabs={RANGE_OPTIONS} value={range} onChange={changeRange} />
          </>
        }
      />

      {k && k.unconvertedDeals > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">
          {k.unconvertedDeals} deal{k.unconvertedDeals === 1 ? ' is' : 's are'} in a currency without an exchange rate and not included in the amounts below.{' '}
          {can('org:update') ? (
            <Link to="/settings?tab=sales" className="font-semibold underline">
              Add exchange rates
            </Link>
          ) : (
            'Ask an admin to add it in Settings.'
          )}
        </p>
      )}

      {overview.error && !k ? (
        <div className="card">
          <ErrorState message={overview.error} onRetry={overview.refetch} />
        </div>
      ) : (
        <div className={cn('grid grid-cols-2 gap-4 lg:grid-cols-4', overview.refreshing && 'opacity-70 transition-opacity')}>
          <StatCard label="Total leads" value={formatNumber(k?.totalLeads)} icon={<Target className="h-[18px] w-[18px]" />} accent="blue" loading={kLoading} hint={k && `${formatNumber(k.convertedLeads)} converted`} />
          <StatCard label="New leads" value={formatNumber(k?.newLeads)} icon={<Sparkles className="h-[18px] w-[18px]" />} accent="cyan" loading={kLoading} hint="Awaiting first contact" />
          <StatCard label="Total contacts" value={formatNumber(k?.totalContacts)} icon={<Contact className="h-[18px] w-[18px]" />} accent="violet" loading={kLoading} />
          <StatCard label="Total deals" value={formatNumber(k?.totalDeals)} icon={<Briefcase className="h-[18px] w-[18px]" />} accent="blue" loading={kLoading} hint={k && `${formatNumber(k.openDeals)} open`} />
          <StatCard label="Pipeline value" value={money(k?.pipelineValue)} icon={<TrendingUp className="h-[18px] w-[18px]" />} accent="violet" loading={kLoading} hint="Open deals" />
          <StatCard label="Won revenue" value={money(k?.wonRevenue)} icon={<CircleDollarSign className="h-[18px] w-[18px]" />} accent="green" loading={kLoading} hint={k && `Avg. ${formatCurrency(k.avgDealSize, currency, { compact: true })} / deal`} />
          <StatCard label="Won deals" value={formatNumber(k?.wonDeals)} icon={<Trophy className="h-[18px] w-[18px]" />} accent="green" loading={kLoading} />
          <StatCard label="Lost deals" value={formatNumber(k?.lostDeals)} icon={<XCircle className="h-[18px] w-[18px]" />} accent="red" loading={kLoading} />
          <StatCard label="Conversion rate" value={formatPercent(k?.conversionRate)} icon={<Percent className="h-[18px] w-[18px]" />} accent="cyan" loading={kLoading} hint="Leads → contacts" />
          <StatCard label="Win rate" value={formatPercent(k?.winRate)} icon={<CheckCircle2 className="h-[18px] w-[18px]" />} accent="green" loading={kLoading} hint="Won ÷ closed deals" />
          <StatCard label="Pending tasks" value={formatNumber(k?.pendingTasks)} icon={<ClipboardList className="h-[18px] w-[18px]" />} accent="amber" loading={kLoading} />
          <StatCard
            label="Overdue tasks"
            value={<span className={cn(k && k.overdueTasks > 0 && 'text-rose-600')}>{formatNumber(k?.overdueTasks)}</span>}
            icon={<AlarmClock className="h-[18px] w-[18px]" />}
            accent={k && k.overdueTasks > 0 ? 'red' : 'green'}
            loading={kLoading}
            hint={k && (k.overdueTasks > 0 ? 'Need attention' : 'All on track')}
          />
        </div>
      )}

      <PipelineStrip stages={overview.data?.pipeline} loading={overview.loading && !overview.data} currency={currency} />

      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard
          className="xl:col-span-2"
          title="Monthly revenue"
          subtitle="Won deal value by close month"
          loading={sales.loading && !sales.data}
          error={sales.data ? null : sales.error}
          onRetry={sales.refetch}
          isEmpty={!sales.data?.monthlyRevenue.some((m) => m.revenue > 0)}
        >
          <RevenueChart data={sales.data?.monthlyRevenue ?? []} currency={currency} />
        </ChartCard>
        <ChartCard
          title="Lead sources"
          subtitle="Where your leads come from"
          loading={leads.loading && !leads.data}
          error={leads.data ? null : leads.error}
          onRetry={leads.refetch}
          isEmpty={!leads.data?.sourceDistribution.length}
        >
          <DonutChart data={sourceDonutData(leads.data?.sourceDistribution ?? [])} centerLabel="Leads" />
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Lead generation"
          subtitle="New vs. converted leads per month"
          loading={leads.loading && !leads.data}
          error={leads.data ? null : leads.error}
          onRetry={leads.refetch}
          isEmpty={!leads.data?.monthlyLeads.some((m) => m.leads > 0)}
        >
          <LeadsChart data={leads.data?.monthlyLeads ?? []} />
        </ChartCard>
        <ChartCard
          title="Deal stage distribution"
          subtitle="Number of deals in each stage"
          loading={sales.loading && !sales.data}
          error={sales.data ? null : sales.error}
          onRetry={sales.refetch}
          isEmpty={!sales.data?.stageDistribution.some((s) => s.count > 0)}
        >
          <StageChart data={sales.data?.stageDistribution ?? []} />
        </ChartCard>
      </div>

      <ChartCard
        title={canFilterMember ? 'Team performance' : 'My performance'}
        subtitle="Won revenue and open pipeline by owner"
        loading={sales.loading && !sales.data}
        error={sales.data ? null : sales.error}
        onRetry={sales.refetch}
        isEmpty={!performance.some((m) => m.revenue > 0 || m.pipelineValue > 0)}
        height={Math.max(180, performance.length * 56 + 40)}
        action={
          canFilterMember ? (
            <Link to="/reports?tab=team" className="inline-flex items-center gap-1 text-[13px] font-medium text-brand-700 hover:text-brand-800">
              Full report <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          ) : undefined
        }
      >
        <PerformanceChart data={performance} currency={currency} />
      </ChartCard>

      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          title="Recent activity"
          className="xl:col-span-1"
          action={<ViewAll to="/activities" />}
          bodyClassName="max-h-[460px] overflow-y-auto scrollbar-thin"
        >
          {overview.error && !overview.data ? (
            <ErrorState message={overview.error} onRetry={overview.refetch} className="py-6" />
          ) : (
            <ActivityTimeline activities={overview.data?.recentActivities} loading={overview.loading} compact />
          )}
        </Card>
        <div className="space-y-6 xl:col-span-2">
          <UpcomingTasks data={overview.data} loading={overview.loading && !overview.data} />
          <div className="grid gap-6 lg:grid-cols-2">
            <RecentLeads data={overview.data} loading={overview.loading && !overview.data} />
            <RecentDeals data={overview.data} loading={overview.loading && !overview.data} currency={currency} />
          </div>
        </div>
      </div>
    </div>
  );
}

const ViewAll = ({ to, label = 'View all' }: { to: string; label?: string }) => (
  <Link to={to} className="inline-flex items-center gap-1 text-[13px] font-medium whitespace-nowrap text-brand-700 hover:text-brand-800">
    {label} <ArrowRight className="h-3.5 w-3.5" />
  </Link>
);

const ListSkeleton = ({ rows = 4 }: { rows?: number }) => (
  <div className="space-y-3">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-3">
        <Skeleton className="h-8 w-8 rounded-full" />
        <div className="flex-1 space-y-1.5">
          <Skeleton className="h-3.5 w-2/3" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      </div>
    ))}
  </div>
);

function PipelineStrip({ stages, loading, currency }: { stages?: StageStat[]; loading: boolean; currency: string }) {
  const total = stages?.reduce((a, s) => a + s.count, 0) ?? 0;
  return (
    <Card title="Sales pipeline" subtitle="Deals and value in every stage" action={<ViewAll to="/deals" label="Open pipeline" />}>
      {loading ? (
        <Skeleton className="h-24 w-full rounded-lg" />
      ) : !stages || total === 0 ? (
        <EmptyState title="No deals yet" description="Create your first deal to see the pipeline." className="py-6" />
      ) : (
        <>
          <div className="mb-5 flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
            {stages.map((s) =>
              s.count ? (
                <div key={s.stage} title={`${STAGE_LABEL[s.stage]}: ${s.count}`} style={{ width: `${(s.count / total) * 100}%`, background: STAGE_COLOR[s.stage] }} />
              ) : null,
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            {stages.map((s) => (
              <Link
                key={s.stage}
                to={`/deals?stage=${s.stage}`}
                className="group rounded-xl border border-line p-3 transition hover:border-brand-200 hover:bg-brand-50/30"
              >
                <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: STAGE_COLOR[s.stage] }} />
                  {STAGE_LABEL[s.stage]}
                </div>
                <p className="mt-1.5 text-lg font-semibold text-ink tabular-nums">{s.count}</p>
                <p className="text-xs text-muted tabular-nums">{formatCurrency(s.value, currency, { compact: true })}</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </Card>
  );
}

function UpcomingTasks({ data, loading }: { data?: DashboardOverview; loading: boolean }) {
  const tasks = data?.upcomingTasks ?? [];
  return (
    <Card title="Upcoming tasks" subtitle="Overdue and due in the next 7 days" action={<ViewAll to="/tasks" />} bodyClassName="p-0">
      {loading ? (
        <div className="p-5">
          <ListSkeleton rows={3} />
        </div>
      ) : tasks.length === 0 ? (
        <EmptyState icon={<CheckCircle2 className="h-6 w-6" />} title="You're all caught up" description="No tasks due this week." className="py-8" />
      ) : (
        <ul className="divide-y divide-line">
          {tasks.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-5 py-3">
              <span className={cn('h-2 w-2 shrink-0 rounded-full', t.isOverdue ? 'bg-rose-500' : t.priority === 'HIGH' ? 'bg-amber-500' : 'bg-brand-400')} />
              <div className="min-w-0 flex-1">
                <Link to="/tasks" className="block truncate text-[13px] font-medium text-ink hover:text-brand-700">
                  {t.title}
                </Link>
                <p className={cn('text-xs', t.isOverdue ? 'font-medium text-rose-600' : 'text-muted')}>
                  {t.isOverdue ? 'Overdue · ' : ''}
                  {friendlyDue(t.dueAt)}
                </p>
              </div>
              <Avatar user={t.assignedTo} size="xs" />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecentLeads({ data, loading }: { data?: DashboardOverview; loading: boolean }) {
  const leads = data?.recentLeads ?? [];
  return (
    <Card title="Recent leads" action={<ViewAll to="/leads" />} bodyClassName="p-0">
      {loading ? (
        <div className="p-5">
          <ListSkeleton />
        </div>
      ) : leads.length === 0 ? (
        <EmptyState title="No leads yet" className="py-8" />
      ) : (
        <ul className="divide-y divide-line">
          {leads.map((l) => (
            <li key={l.id}>
              <Link to={`/leads/${l.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                <Avatar user={l} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink">{fullName(l)}</p>
                  <p className="truncate text-xs text-muted">
                    {l.company ?? 'No company'} · {timeAgo(l.createdAt)}
                  </p>
                </div>
                <LeadStatusBadge status={l.status} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function RecentDeals({ data, loading, currency }: { data?: DashboardOverview; loading: boolean; currency: string }) {
  const deals = data?.recentDeals ?? [];
  return (
    <Card title="Recent deals" action={<ViewAll to="/deals" />} bodyClassName="p-0">
      {loading ? (
        <div className="p-5">
          <ListSkeleton />
        </div>
      ) : deals.length === 0 ? (
        <EmptyState title="No deals yet" className="py-8" />
      ) : (
        <ul className="divide-y divide-line">
          {deals.map((d) => (
            <li key={d.id}>
              <Link to={`/deals/${d.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13px] font-medium text-ink">{d.title}</p>
                  <p className="truncate text-xs text-muted">
                    {formatCurrency(d.value, d.currency || currency)} · {fullName(d.owner)}
                  </p>
                </div>
                <StageBadge stage={d.stage} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
