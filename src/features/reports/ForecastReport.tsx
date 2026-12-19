import { useState } from 'react';
import toast from 'react-hot-toast';
import { CalendarX, CircleDollarSign, Scale, Target } from 'lucide-react';
import { Avatar, Card, ErrorState, StatCard } from '@/components/common';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { forecastApi } from '@/services/crm';
import type { Forecast, TargetRow } from '@/types';
import { formatCurrency, formatPercent, fullName, monthLabel } from '@/utils/format';

const right = { className: 'text-right tabular-nums', headerClassName: 'text-right' };
const share = (a: number, b: number) => (b > 0 ? formatPercent(Math.round((a / b) * 100)) : '—');

const MONTH_COLUMNS: Column<Forecast['months'][number]>[] = [
  { key: 'm', header: 'Month', cell: (r) => <span className="font-medium text-ink">{monthLabel(r.month)}</span> },
  { key: 'deals', header: 'Open deals', cell: (r) => r.deals, ...right },
  { key: 'open', header: 'Open value', cell: (r) => formatCurrency(r.open), ...right },
  { key: 'weighted', header: 'Weighted', cell: (r) => formatCurrency(r.weighted), ...right },
  { key: 'won', header: 'Won', cell: (r) => formatCurrency(r.won), ...right },
  { key: 'expected', header: 'Won + weighted', cell: (r) => <span className="font-medium text-ink">{formatCurrency(r.won + r.weighted)}</span>, ...right },
  { key: 'target', header: 'Target', cell: (r) => (r.target ? formatCurrency(r.target) : '—'), ...right },
];

export function ForecastReport({ userId }: { userId?: string }) {
  const q = useQuery(() => forecastApi.get({ userId }), [userId]);
  if (q.error && !q.data) return <div className="card"><ErrorState message={q.error} onRetry={q.refetch} /></div>;
  const f = q.data;
  const now = f?.months[0];
  const loading = q.loading && !f;
  const attention = f ? f.pastDue.deals + f.noDate.deals : 0;
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Won this month" value={formatCurrency(now?.won)} icon={<CircleDollarSign className="h-[18px] w-[18px]" />} accent="green" loading={loading} />
        <StatCard label="Weighted this month" value={formatCurrency(now?.weighted)} icon={<Scale className="h-[18px] w-[18px]" />} accent="blue" loading={loading} hint="Value × win probability" />
        <StatCard label="Target this month" value={now?.target ? formatCurrency(now.target) : '—'} icon={<Target className="h-[18px] w-[18px]" />} accent="violet" loading={loading} hint={now?.target ? `${share(now.won, now.target)} reached` : 'No target set'} />
        <StatCard label="Deals without a valid date" value={attention} icon={<CalendarX className="h-[18px] w-[18px]" />} accent="amber" loading={loading} hint={f && `${f.pastDue.deals} past due, ${f.noDate.deals} without a date`} />
      </div>
      <Card title="Next six months" subtitle="Open deals by expected close date. The date filter above does not apply here." bodyClassName="p-0">
        <DataTable columns={MONTH_COLUMNS} rows={f?.months} rowKey={(r) => r.month} loading={q.loading} refreshing={q.refreshing} />
      </Card>
      {now && <Targets month={now.month} onChange={q.refetch} />}
    </div>
  );
}

function Targets({ month, onChange }: { month: string; onChange: () => void }) {
  const { can } = useAuth();
  const q = useQuery(() => forecastApi.targets(month), [month]);
  const save = async (r: TargetRow, text: string) => {
    const amount = Number(text || 0);
    if (amount === r.target) return;
    if (!(amount >= 0)) return void toast.error('Enter a target of 0 or more');
    try {
      await forecastApi.setTarget(month, r.user.id, amount);
      toast.success(`Target saved for ${fullName(r.user)}`);
      void q.refetch();
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const columns: Column<TargetRow>[] = [
    { key: 'who', header: 'Member', cell: (r) => <span className="flex items-center gap-2 font-medium text-ink"><Avatar user={r.user} size="xs" />{fullName(r.user)}</span> },
    { key: 'target', header: 'Target', cell: (r) => (can('targets:manage') ? <TargetInput key={r.target} row={r} onSave={save} /> : r.target ? formatCurrency(r.target) : '—'), ...right },
    { key: 'won', header: 'Won', cell: (r) => formatCurrency(r.won), ...right },
    { key: 'reached', header: 'Reached', cell: (r) => share(r.won, r.target), ...right },
  ];
  return (
    <Card title={`Targets for ${monthLabel(month)}`} subtitle={can('targets:manage') ? 'Change an amount and press Enter or click away to save.' : undefined} bodyClassName="p-0">
      <DataTable columns={columns} rows={q.data} rowKey={(r) => r.user.id} loading={q.loading} refreshing={q.refreshing} error={q.error} onRetry={q.refetch} />
    </Card>
  );
}

function TargetInput({ row, onSave }: { row: TargetRow; onSave: (r: TargetRow, v: string) => void }) {
  const [value, setValue] = useState(row.target ? String(row.target) : '');
  return (
    <input
      type="number"
      min={0}
      aria-label={`Target for ${fullName(row.user)}`}
      placeholder="0"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => onSave(row, value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      className="input ml-auto h-8 w-36 text-right"
    />
  );
}
