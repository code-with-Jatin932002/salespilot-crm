import { useMemo, useState, type ReactNode } from 'react';
import {
  AlarmClock,
  CheckCircle2,
  CircleDollarSign,
  Clock,
  Download,
  Percent,
  Sparkles,
  Target,
  Timer,
  Trophy,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { Avatar, Button, Card, ErrorState, PriorityBadge, RoleBadge, StageBadge, StatCard } from '@/components/common';
import { ChartCard } from '@/components/charts/ChartCard';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useQuery } from '@/hooks/useQuery';
import { reportsApi, type Params } from '@/services/crm';
import type { MemberPerformance } from '@/types';
import {
  CHART_COLORS,
  LEAD_STATUS_LABEL,
  ROLE_LABEL,
  STAGE_LABEL,
  formatCurrency,
  formatNumber,
  formatPercent,
  fullName,
  monthLabel,
  sourceLabel,
} from '@/utils/format';
import { DonutChart, LeadsChart, RevenueChart, StageChart, WonLostChart } from '../dashboard/charts';
import { sourceDonutData } from '../dashboard/chartData';
import { downloadCsv } from './csv';

interface TabProps {
  params: Params;
  currency: string;
  /** Used for CSV file names, e.g. "2026-01-01_to_2026-12-09". */
  rangeLabel: string;
}

const ExportButton = ({ onClick, disabled }: { onClick: () => void; disabled?: boolean }) => (
  <Button variant="secondary" size="sm" icon={<Download className="h-3.5 w-3.5" />} onClick={onClick} disabled={disabled}>
    Export CSV
  </Button>
);

const Grid = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">{children}</div>;
const icon = (I: typeof Target) => <I className="h-[18px] w-[18px]" />;

function useReport<T>(fn: (p: Params) => Promise<T>, params: Params) {
  return useQuery(() => fn(params), [JSON.stringify(params)]);
}

function FullError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="card">
      <ErrorState message={message} onRetry={onRetry} />
    </div>
  );
}

// ─── Sales ─────────────────────────────────────────────────────────────────
export function SalesReport({ params, currency, rangeLabel }: TabProps) {
  const { data, loading, error, refetch } = useReport(reportsApi.sales, params);
  if (error && !data) return <FullError message={error} onRetry={refetch} />;
  const s = data?.summary;
  const l = loading && !data;
  const rows = [...(data?.monthly ?? [])].reverse();
  const cols: Column<(typeof rows)[number]>[] = [
    { key: 'm', header: 'Month', cell: (r) => <span className="font-medium text-ink">{monthLabel(r.month)}</span> },
    { key: 'rev', header: 'Won revenue', cell: (r) => <span className="tabular-nums">{formatCurrency(r.revenue, currency)}</span>, className: 'text-right', headerClassName: 'text-right' },
    { key: 'won', header: 'Deals won', cell: (r) => r.won, className: 'text-right tabular-nums', headerClassName: 'text-right' },
    { key: 'lost', header: 'Deals lost', cell: (r) => r.lost, className: 'text-right tabular-nums', headerClassName: 'text-right' },
    {
      key: 'wr',
      header: 'Win rate',
      cell: (r) => (r.won + r.lost ? formatPercent(Math.round((r.won / (r.won + r.lost)) * 1000) / 10) : '—'),
      className: 'text-right tabular-nums',
      headerClassName: 'text-right',
    },
  ];
  return (
    <div className="space-y-6">
      <Grid>
        <StatCard label="Won revenue" value={formatCurrency(s?.wonRevenue, currency)} icon={icon(CircleDollarSign)} accent="green" loading={l} />
        <StatCard label="Deals won" value={formatNumber(s?.wonDeals)} icon={icon(Trophy)} accent="blue" loading={l} />
        <StatCard label="Average deal size" value={formatCurrency(s?.avgDealSize, currency)} icon={icon(TrendingUp)} accent="violet" loading={l} />
        <StatCard label="Win rate" value={formatPercent(s?.winRate)} icon={icon(Percent)} accent="cyan" loading={l} hint={s && `Open pipeline ${formatCurrency(s.pipelineValue, currency, { compact: true })}`} />
      </Grid>
      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Monthly sales" subtitle="Won revenue by close month" loading={l} isEmpty={!data?.monthly.some((m) => m.revenue > 0)}>
          <RevenueChart data={data?.monthly ?? []} currency={currency} />
        </ChartCard>
        <ChartCard title="Won vs. lost" subtitle="Closed deals per month" loading={l} isEmpty={!data?.monthly.some((m) => m.won + m.lost > 0)}>
          <WonLostChart data={data?.monthly ?? []} />
        </ChartCard>
      </div>
      <Card
        title="Monthly breakdown"
        bodyClassName="p-0"
        action={
          <ExportButton
            disabled={!rows.length}
            onClick={() => downloadCsv(`sales_${rangeLabel}`, ['Month', 'Won revenue', 'Deals won', 'Deals lost'], rows.map((r) => [r.month, r.revenue, r.won, r.lost]))}
          />
        }
      >
        <DataTable columns={cols} rows={data ? rows : undefined} rowKey={(r) => r.month} loading={l} />
      </Card>
    </div>
  );
}

// ─── Leads ─────────────────────────────────────────────────────────────────
export function LeadsReport({ params, rangeLabel }: TabProps) {
  const { data, loading, error, refetch } = useReport(reportsApi.leads, params);
  if (error && !data) return <FullError message={error} onRetry={refetch} />;
  const s = data?.summary;
  const l = loading && !data;
  const sources = [...(data?.sources ?? [])].sort((a, b) => b.count - a.count);
  const cols: Column<(typeof sources)[number]>[] = [
    {
      key: 'src',
      header: 'Source',
      cell: (r) => (
        <span className="flex items-center gap-2 font-medium text-ink">
          <span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS[sources.indexOf(r) % CHART_COLORS.length] }} />
          {sourceLabel(r.source)}
        </span>
      ),
    },
    { key: 'count', header: 'Leads', cell: (r) => formatNumber(r.count), className: 'text-right tabular-nums', headerClassName: 'text-right' },
    { key: 'conv', header: 'Converted', cell: (r) => formatNumber(r.converted), className: 'text-right tabular-nums', headerClassName: 'text-right' },
    {
      key: 'rate',
      header: 'Conversion',
      cell: (r) => (
        <div className="flex items-center justify-end gap-2">
          <div className="hidden h-1.5 w-20 overflow-hidden rounded-full bg-slate-100 sm:block">
            <div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, r.conversionRate)}%` }} />
          </div>
          <span className="w-12 text-right tabular-nums">{formatPercent(r.conversionRate)}</span>
        </div>
      ),
      headerClassName: 'text-right',
    },
  ];
  const statuses = data?.statuses ?? [];
  return (
    <div className="space-y-6">
      <Grid>
        <StatCard label="Total leads" value={formatNumber(s?.totalLeads)} icon={icon(Target)} accent="blue" loading={l} />
        <StatCard label="New leads" value={formatNumber(s?.newLeads)} icon={icon(Sparkles)} accent="cyan" loading={l} />
        <StatCard label="Converted" value={formatNumber(s?.convertedLeads)} icon={icon(CheckCircle2)} accent="green" loading={l} />
        <StatCard label="Conversion rate" value={formatPercent(s?.conversionRate)} icon={icon(Percent)} accent="violet" loading={l} />
      </Grid>
      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard className="xl:col-span-2" title="Lead generation" subtitle="New vs. converted per month" loading={l} isEmpty={!data?.monthly.some((m) => m.leads > 0)}>
          <LeadsChart data={data?.monthly ?? []} />
        </ChartCard>
        <ChartCard title="Lead status" subtitle="Current status of leads in range" loading={l} isEmpty={!statuses.some((x) => x.count > 0)}>
          <DonutChart
            data={statuses.filter((x) => x.count > 0).map((x) => ({ label: LEAD_STATUS_LABEL[x.status], value: x.count }))}
            colors={['#3b82f6', '#06b6d4', '#8b5cf6', '#94a3b8', '#10b981']}
            centerLabel="Leads"
          />
        </ChartCard>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard title="Lead sources" loading={l} isEmpty={!sources.length}>
          <DonutChart data={sourceDonutData(sources)} centerLabel="Leads" />
        </ChartCard>
        <Card
          className="xl:col-span-2"
          title="Source performance"
          subtitle="Which channels bring leads that convert"
          bodyClassName="p-0"
          action={
            <ExportButton
              disabled={!sources.length}
              onClick={() =>
                downloadCsv(`lead-sources_${rangeLabel}`, ['Source', 'Leads', 'Converted', 'Conversion rate %'], sources.map((r) => [sourceLabel(r.source), r.count, r.converted, r.conversionRate]))
              }
            />
          }
        >
          <DataTable columns={cols} rows={data ? sources : undefined} rowKey={(r) => r.source} loading={l} />
        </Card>
      </div>
    </div>
  );
}

// ─── Deals ─────────────────────────────────────────────────────────────────
export function DealsReport({ params, currency, rangeLabel }: TabProps) {
  const { data, loading, error, refetch } = useReport(reportsApi.deals, params);
  if (error && !data) return <FullError message={error} onRetry={refetch} />;
  const s = data?.summary;
  const l = loading && !data;
  const stages = data?.stages ?? [];
  const totalValue = stages.reduce((a, x) => a + x.value, 0);
  const cols: Column<(typeof stages)[number]>[] = [
    { key: 'stage', header: 'Stage', cell: (r) => <StageBadge stage={r.stage} /> },
    { key: 'count', header: 'Deals', cell: (r) => formatNumber(r.count), className: 'text-right tabular-nums', headerClassName: 'text-right' },
    { key: 'value', header: 'Value', cell: (r) => formatCurrency(r.value, currency), className: 'text-right tabular-nums', headerClassName: 'text-right' },
    {
      key: 'share',
      header: 'Share of value',
      cell: (r) => (totalValue ? formatPercent(Math.round((r.value / totalValue) * 1000) / 10) : '—'),
      className: 'text-right tabular-nums',
      headerClassName: 'text-right',
    },
  ];
  const reasons = data?.topLostReasons ?? [];
  const maxReason = Math.max(1, ...reasons.map((r) => r.count));
  return (
    <div className="space-y-6">
      <Grid>
        <StatCard label="Total deals" value={formatNumber(s?.totalDeals)} icon={icon(Target)} accent="blue" loading={l} hint={s && `${formatNumber(s.openDeals)} open`} />
        <StatCard label="Won / Lost" value={s ? `${formatNumber(s.wonDeals)} / ${formatNumber(s.lostDeals)}` : '—'} icon={icon(Trophy)} accent="green" loading={l} />
        <StatCard label="Win rate" value={formatPercent(s?.winRate)} icon={icon(Percent)} accent="violet" loading={l} />
        <StatCard label="Avg. days to close" value={s ? `${s.avgDaysToClose} d` : '—'} icon={icon(Timer)} accent="amber" loading={l} hint="For won deals" />
      </Grid>
      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Deals by stage" loading={l} isEmpty={!stages.some((x) => x.count > 0)}>
          <StageChart data={stages} />
        </ChartCard>
        <ChartCard title="Value by stage" loading={l} isEmpty={!stages.some((x) => x.value > 0)}>
          <StageChart data={stages} metric="value" currency={currency} />
        </ChartCard>
      </div>
      <div className="grid gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="Stage summary"
          bodyClassName="p-0"
          action={
            <ExportButton
              disabled={!stages.length}
              onClick={() => downloadCsv(`deal-stages_${rangeLabel}`, ['Stage', 'Deals', 'Value'], stages.map((r) => [STAGE_LABEL[r.stage], r.count, r.value]))}
            />
          }
        >
          <DataTable columns={cols} rows={data ? stages : undefined} rowKey={(r) => r.stage} loading={l} />
        </Card>
        <Card title="Top lost reasons" subtitle="Why deals were lost">
          {l ? null : reasons.length === 0 ? (
            <p className="py-6 text-center text-[13px] text-muted">No lost deals with a reason in this period.</p>
          ) : (
            <ul className="space-y-3.5">
              {reasons.map((r) => (
                <li key={r.reason}>
                  <div className="mb-1 flex justify-between text-[13px]">
                    <span className="truncate text-ink-2">{r.reason}</span>
                    <span className="font-medium text-ink tabular-nums">{r.count}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-rose-400" style={{ width: `${(r.count / maxReason) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

// ─── Team ──────────────────────────────────────────────────────────────────
type SortKey = 'name' | 'leadsAssigned' | 'leadsConverted' | 'conversionRate' | 'dealsWon' | 'dealsLost' | 'winRate' | 'revenue' | 'pipelineValue' | 'tasksCompleted' | 'tasksOverdue';

export function TeamReport({ params, currency, rangeLabel }: TabProps) {
  const { data, loading, error, refetch } = useReport(reportsApi.team, params);
  const [sort, setSort] = useState<{ sortBy: string; sortOrder: 'asc' | 'desc' }>({ sortBy: 'revenue', sortOrder: 'desc' });
  const rows = useMemo(() => {
    const list = [...(data ?? [])];
    const key = sort.sortBy as SortKey;
    const val = (m: MemberPerformance) => (key === 'name' ? fullName(m.user).toLowerCase() : m[key]);
    list.sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const c = x < y ? -1 : x > y ? 1 : 0;
      return sort.sortOrder === 'asc' ? c : -c;
    });
    return list;
  }, [data, sort]);
  if (error && !data) return <FullError message={error} onRetry={refetch} />;

  const num = (k: Exclude<SortKey, 'name'>, header: string, fmt: (m: MemberPerformance) => ReactNode = (m) => formatNumber(m[k])): Column<MemberPerformance> => ({
    key: k,
    header,
    sortKey: k,
    cell: fmt,
    className: 'text-right tabular-nums whitespace-nowrap',
    headerClassName: 'text-right',
  });
  const cols: Column<MemberPerformance>[] = [
    {
      key: 'name',
      header: 'Member',
      sortKey: 'name',
      cell: (m) => (
        <div className="flex items-center gap-2.5">
          <Avatar user={m.user} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">{fullName(m.user)}</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <RoleBadge role={m.role} />
              {m.status === 'INACTIVE' && <span className="text-xs text-subtle">Inactive</span>}
            </div>
          </div>
        </div>
      ),
    },
    num('leadsAssigned', 'Leads'),
    num('leadsConverted', 'Converted'),
    num('conversionRate', 'Conv.', (m) => formatPercent(m.conversionRate)),
    num('dealsWon', 'Won'),
    num('dealsLost', 'Lost'),
    num('winRate', 'Win rate', (m) => formatPercent(m.winRate)),
    num('revenue', 'Revenue', (m) => <span className="font-medium text-ink">{formatCurrency(m.revenue, currency)}</span>),
    num('pipelineValue', 'Pipeline', (m) => formatCurrency(m.pipelineValue, currency, { compact: true })),
    num('tasksCompleted', 'Tasks done'),
    num('tasksOverdue', 'Overdue', (m) => <span className={m.tasksOverdue ? 'font-medium text-rose-600' : ''}>{m.tasksOverdue}</span>),
  ];
  const totals = rows.reduce(
    (a, m) => ({ revenue: a.revenue + m.revenue, won: a.won + m.dealsWon, leads: a.leads + m.leadsAssigned, overdue: a.overdue + m.tasksOverdue }),
    { revenue: 0, won: 0, leads: 0, overdue: 0 },
  );
  const l = loading && !data;
  return (
    <div className="space-y-6">
      <Grid>
        <StatCard label="Team revenue" value={formatCurrency(totals.revenue, currency, { compact: totals.revenue >= 100_000 })} icon={icon(CircleDollarSign)} accent="green" loading={l} />
        <StatCard label="Deals won" value={formatNumber(totals.won)} icon={icon(Trophy)} accent="blue" loading={l} />
        <StatCard label="Leads assigned" value={formatNumber(totals.leads)} icon={icon(Target)} accent="violet" loading={l} />
        <StatCard label="Overdue tasks" value={formatNumber(totals.overdue)} icon={icon(AlarmClock)} accent={totals.overdue ? 'red' : 'green'} loading={l} />
      </Grid>
      <Card
        title="Sales executive performance"
        subtitle="Click a column header to sort"
        bodyClassName="p-0"
        action={
          <ExportButton
            disabled={!rows.length}
            onClick={() =>
              downloadCsv(
                `team-performance_${rangeLabel}`,
                ['Member', 'Email', 'Role', 'Leads', 'Converted', 'Conversion %', 'Won', 'Lost', 'Win rate %', 'Revenue', 'Pipeline', 'Tasks done', 'Overdue'],
                rows.map((m) => [
                  fullName(m.user),
                  m.user.email,
                  ROLE_LABEL[m.role],
                  m.leadsAssigned,
                  m.leadsConverted,
                  m.conversionRate,
                  m.dealsWon,
                  m.dealsLost,
                  m.winRate,
                  m.revenue,
                  m.pipelineValue,
                  m.tasksCompleted,
                  m.tasksOverdue,
                ]),
              )
            }
          />
        }
      >
        <DataTable columns={cols} rows={data ? rows : undefined} rowKey={(m) => m.user.id} loading={l} sort={sort} onSortChange={setSort} />
      </Card>
    </div>
  );
}

// ─── Tasks ─────────────────────────────────────────────────────────────────
export function TasksReport({ params, rangeLabel }: TabProps) {
  const { data, loading, error, refetch } = useReport(reportsApi.tasks, params);
  if (error && !data) return <FullError message={error} onRetry={refetch} />;
  const l = loading && !data;
  const statusRows = data
    ? [
        { label: 'Pending', value: data.pending },
        { label: 'In progress', value: data.inProgress },
        { label: 'Completed', value: data.completed },
        { label: 'Cancelled', value: data.cancelled },
      ]
    : [];
  const onTimeRate = data && data.completed ? Math.round((data.completedOnTime / data.completed) * 1000) / 10 : 0;
  const cols: Column<(typeof statusRows)[number]>[] = [
    { key: 'l', header: 'Status', cell: (r) => <span className="font-medium text-ink">{r.label}</span> },
    { key: 'v', header: 'Tasks', cell: (r) => formatNumber(r.value), className: 'text-right tabular-nums', headerClassName: 'text-right' },
    {
      key: 's',
      header: 'Share',
      cell: (r) => (data?.total ? formatPercent(Math.round((r.value / data.total) * 1000) / 10) : '—'),
      className: 'text-right tabular-nums',
      headerClassName: 'text-right',
    },
  ];
  return (
    <div className="space-y-6">
      <Grid>
        <StatCard label="Total tasks" value={formatNumber(data?.total)} icon={icon(Target)} accent="blue" loading={l} />
        <StatCard label="Completion rate" value={formatPercent(data?.completionRate)} icon={icon(CheckCircle2)} accent="green" loading={l} hint="Excludes cancelled" />
        <StatCard label="Completed on time" value={formatPercent(onTimeRate)} icon={icon(Clock)} accent="violet" loading={l} hint={data && `${data.completedLate} completed late`} />
        <StatCard label="Overdue" value={formatNumber(data?.overdue)} icon={icon(XCircle)} accent={data?.overdue ? 'red' : 'green'} loading={l} />
      </Grid>
      <div className="grid gap-6 xl:grid-cols-3">
        <ChartCard title="By status" loading={l} isEmpty={!data?.total}>
          <DonutChart data={statusRows.filter((r) => r.value > 0)} colors={['#f59e0b', '#3b82f6', '#10b981', '#94a3b8']} centerLabel="Tasks" />
        </ChartCard>
        <ChartCard title="By priority" loading={l} isEmpty={!data?.total}>
          <div className="flex h-full flex-col justify-center gap-5">
            {data?.byPriority.map((p) => (
              <div key={p.priority}>
                <div className="mb-1.5 flex items-center justify-between">
                  <PriorityBadge priority={p.priority} />
                  <span className="text-[13px] font-medium text-ink tabular-nums">{p.count}</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={p.priority === 'HIGH' ? 'h-full bg-rose-400' : p.priority === 'MEDIUM' ? 'h-full bg-amber-400' : 'h-full bg-slate-400'}
                    style={{ width: `${data.total ? (p.count / data.total) * 100 : 0}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </ChartCard>
        <ChartCard title="Timeliness" subtitle="Completed tasks vs. their due date" loading={l} isEmpty={!data?.completed}>
          <DonutChart
            data={data ? [{ label: 'On time', value: data.completedOnTime }, { label: 'Late', value: data.completedLate }] : []}
            colors={['#10b981', '#f43f5e']}
            centerLabel="Completed"
          />
        </ChartCard>
      </div>
      <Card
        title="Status breakdown"
        bodyClassName="p-0"
        action={
          <ExportButton
            disabled={!data}
            onClick={() =>
              downloadCsv(`tasks_${rangeLabel}`, ['Status', 'Tasks'], [...statusRows.map((r) => [r.label, r.value]), ['Overdue (open)', data?.overdue ?? 0], ['Completed on time', data?.completedOnTime ?? 0], ['Completed late', data?.completedLate ?? 0]])
            }
          />
        }
      >
        <DataTable columns={cols} rows={data ? statusRows : undefined} rowKey={(r) => r.label} loading={l} />
      </Card>
    </div>
  );
}
