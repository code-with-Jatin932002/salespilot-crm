import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarRange } from 'lucide-react';
import { PageHeader, Tabs } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { cn } from '@/utils/cn';
import { REPORT_PRESETS, presetRange, type ReportPreset } from '../dashboard/ranges';
import { ForecastReport } from './ForecastReport';
import { DealsReport, LeadsReport, SalesReport, TasksReport, TeamReport } from './ReportTabs';

const TABS = [
  { value: 'sales', label: 'Sales' },
  { value: 'forecast', label: 'Forecast' },
  { value: 'leads', label: 'Leads' },
  { value: 'deals', label: 'Deals' },
  { value: 'team', label: 'Team' },
  { value: 'tasks', label: 'Tasks' },
] as const;
type TabKey = (typeof TABS)[number]['value'];

export default function ReportsPage() {
  const { can, organization, canBeyondOwn } = useAuth();
  const canSeeAll = can('reports:read:all');
  const canFilterMember = canBeyondOwn('reports:read');
  const currency = organization?.settings?.currency ?? 'USD';
  const team = useTeamOptions(canFilterMember);
  const [search, setSearch] = useSearchParams();
  const tabParam = search.get('tab');
  const tab: TabKey = TABS.some((t) => t.value === tabParam) ? (tabParam as TabKey) : 'sales';

  const [preset, setPreset] = useState<ReportPreset | 'custom'>('12m');
  const [range, setRange] = useState(() => presetRange('12m'));
  const [userId, setUserId] = useState('');

  const choosePreset = (p: ReportPreset) => {
    setPreset(p);
    setRange(presetRange(p));
  };
  const setDate = (key: 'from' | 'to', v: string) => {
    setPreset('custom');
    setRange((r) => ({ ...r, [key]: v }));
  };
  const invalid = Boolean(range.from && range.to && range.from > range.to);

  const params = { from: range.from || undefined, to: range.to || undefined, userId: userId || undefined };
  const rangeLabel = range.from || range.to ? `${range.from || 'start'}_to_${range.to || 'today'}` : 'all-time';
  const tabProps = { params, currency, rangeLabel };

  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Reports & analytics"
        description={canSeeAll ? 'Performance across your organization, calculated live from your CRM data.' : canFilterMember ? 'Performance of you and your sales teams.' : 'Your personal sales performance.'}
        breadcrumbs={[{ label: 'Dashboard', to: '/dashboard' }, { label: 'Reports' }]}
      />

      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <Tabs tabs={[...TABS]} value={tab} onChange={(t) => setSearch({ tab: t }, { replace: true })} />
        <div className="flex flex-wrap items-center gap-2">
          <FilterSelect
            className="w-40"
            value={preset === 'custom' ? '' : preset}
            onChange={(v) => v && choosePreset(v as ReportPreset)}
            placeholder="Custom range"
            aria-label="Date range preset"
            options={REPORT_PRESETS}
          />
          <div className={cn('flex items-center gap-1.5 rounded-lg border bg-white px-2.5', invalid ? 'border-rose-400' : 'border-line-strong')}>
            <CalendarRange className="h-4 w-4 text-subtle" />
            <input
              type="date"
              aria-label="From date"
              value={range.from}
              max={range.to || undefined}
              onChange={(e) => setDate('from', e.target.value)}
              className="h-9 bg-transparent text-[13px] text-ink focus:outline-none"
            />
            <span className="text-subtle">–</span>
            <input
              type="date"
              aria-label="To date"
              value={range.to}
              min={range.from || undefined}
              onChange={(e) => setDate('to', e.target.value)}
              className="h-9 bg-transparent text-[13px] text-ink focus:outline-none"
            />
          </div>
          {canFilterMember && tab !== 'team' && (
            <FilterSelect className="w-44" value={userId} onChange={setUserId} placeholder="Whole team" aria-label="Team member" options={team.options} />
          )}
        </div>
      </div>
      {invalid && <p className="-mt-3 text-[13px] font-medium text-rose-600">The start date must be before the end date.</p>}

      {!invalid && (
        <>
          {tab === 'sales' && <SalesReport {...tabProps} />}
          {tab === 'forecast' && <ForecastReport userId={params.userId} />}
          {tab === 'leads' && <LeadsReport {...tabProps} />}
          {tab === 'deals' && <DealsReport {...tabProps} />}
          {tab === 'team' && <TeamReport {...tabProps} params={{ from: params.from, to: params.to }} />}
          {tab === 'tasks' && <TasksReport {...tabProps} />}
        </>
      )}
      {!canFilterMember && tab === 'team' && <p className="text-xs text-muted">Sales executives see only their own row.</p>}
    </div>
  );
}
