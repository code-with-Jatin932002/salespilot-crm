import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { axisProps, tooltipStyle } from '@/components/charts/chartTheme';
import type { MemberPerformance, MonthlyLeads, MonthlyRevenue, StageStat } from '@/types';
import { CHART_COLORS, STAGE_COLOR, STAGE_LABEL, formatCurrency, formatNumber, fullName, monthLabel } from '@/utils/format';

const compact = (currency: string) => (v: number) => formatCurrency(v, currency, { compact: true });
const grid = <CartesianGrid strokeDasharray="3 3" stroke="#eef0f3" vertical={false} />;

export function RevenueChart({ data, currency = 'USD' }: { data: MonthlyRevenue[]; currency?: string }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id="revFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2563eb" stopOpacity={0.22} />
            <stop offset="100%" stopColor="#2563eb" stopOpacity={0} />
          </linearGradient>
        </defs>
        {grid}
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
        <YAxis tickFormatter={compact(currency)} width={60} {...axisProps} />
        <Tooltip
          {...tooltipStyle}
          cursor={{ stroke: '#93c5fd', strokeDasharray: '4 4' }}
          labelFormatter={(l) => monthLabel(String(l))}
          formatter={(v: unknown, name: unknown) => (name === 'revenue' ? [formatCurrency(Number(v), currency), 'Revenue'] : [formatNumber(Number(v)), String(name)])}
        />
        <Area type="monotone" dataKey="revenue" stroke="#2563eb" strokeWidth={2.5} fill="url(#revFill)" activeDot={{ r: 5, strokeWidth: 0 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function WonLostChart({ data }: { data: MonthlyRevenue[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={2}>
        {grid}
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip {...tooltipStyle} labelFormatter={(l) => monthLabel(String(l))} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="won" name="Won" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="lost" name="Lost" fill="#f43f5e" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function LeadsChart({ data }: { data: MonthlyLeads[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={2}>
        {grid}
        <XAxis dataKey="month" tickFormatter={monthLabel} {...axisProps} />
        <YAxis allowDecimals={false} {...axisProps} />
        <Tooltip {...tooltipStyle} labelFormatter={(l) => monthLabel(String(l))} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="leads" name="New leads" fill="#93c5fd" radius={[4, 4, 0, 0]} maxBarSize={22} />
        <Bar dataKey="converted" name="Converted" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={22} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function StageChart({ data, metric = 'count', currency = 'USD' }: { data: StageStat[]; metric?: 'count' | 'value'; currency?: string }) {
  const rows = data.map((s) => ({ ...s, label: STAGE_LABEL[s.stage] }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} margin={{ top: 8, right: 8, left: metric === 'value' ? 0 : -16, bottom: 0 }}>
        {grid}
        <XAxis dataKey="label" {...axisProps} interval={0} tick={{ fontSize: 11, fill: '#64748b' }} />
        <YAxis allowDecimals={false} tickFormatter={metric === 'value' ? compact(currency) : undefined} width={metric === 'value' ? 60 : 40} {...axisProps} />
        <Tooltip
          {...tooltipStyle}
          formatter={(v: unknown) => [metric === 'value' ? formatCurrency(Number(v), currency) : formatNumber(Number(v)), metric === 'value' ? 'Value' : 'Deals']}
        />
        <Bar dataKey={metric} radius={[6, 6, 0, 0]} maxBarSize={44}>
          {rows.map((r) => (
            <Cell key={r.stage} fill={STAGE_COLOR[r.stage]} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Donut with a side legend; works for any {label, value} list. */
export function DonutChart({
  data,
  colors = CHART_COLORS,
  centerLabel,
  valueFormatter = formatNumber,
}: {
  data: { label: string; value: number }[];
  colors?: string[];
  centerLabel?: string;
  valueFormatter?: (v: number) => string;
}) {
  const total = data.reduce((a, d) => a + d.value, 0);
  return (
    <div className="flex h-full flex-col items-center gap-4 sm:flex-row">
      <div className="relative h-full min-h-[180px] w-full sm:w-1/2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Tooltip {...tooltipStyle} formatter={(v: unknown, n: unknown) => [valueFormatter(Number(v)), String(n)]} />
            <Pie data={data} dataKey="value" nameKey="label" innerRadius="62%" outerRadius="92%" paddingAngle={2} stroke="none">
              {data.map((d, i) => (
                <Cell key={d.label} fill={colors[i % colors.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-semibold text-ink tabular-nums">{formatNumber(total)}</span>
          {centerLabel && <span className="text-xs text-muted">{centerLabel}</span>}
        </div>
      </div>
      <ul className="scrollbar-thin w-full space-y-2 overflow-y-auto sm:w-1/2">
        {data.map((d, i) => (
          <li key={d.label} className="flex items-center gap-2 text-[13px]">
            <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colors[i % colors.length] }} />
            <span className="min-w-0 flex-1 truncate text-ink-2">{d.label}</span>
            <span className="font-medium text-ink tabular-nums">{valueFormatter(d.value)}</span>
            <span className="w-10 text-right text-xs text-subtle tabular-nums">{total ? Math.round((d.value / total) * 100) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function PerformanceChart({ data, currency = 'USD' }: { data: MemberPerformance[]; currency?: string }) {
  const rows = data.map((m) => ({ name: fullName(m.user), revenue: m.revenue, pipeline: m.pipelineValue }));
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }} barGap={2}>
        <CartesianGrid strokeDasharray="3 3" stroke="#eef0f3" horizontal={false} />
        <XAxis type="number" tickFormatter={compact(currency)} {...axisProps} />
        <YAxis type="category" dataKey="name" width={110} {...axisProps} tick={{ fontSize: 12, fill: '#334155' }} />
        <Tooltip {...tooltipStyle} formatter={(v: unknown, n: unknown) => [formatCurrency(Number(v), currency), String(n)]} />
        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} />
        <Bar dataKey="revenue" name="Won revenue" fill="#2563eb" radius={[0, 4, 4, 0]} maxBarSize={16} />
        <Bar dataKey="pipeline" name="Open pipeline" fill="#c7d2fe" radius={[0, 4, 4, 0]} maxBarSize={16} />
      </BarChart>
    </ResponsiveContainer>
  );
}
