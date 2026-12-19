/** Shared tooltip look for all Recharts charts. */
export const tooltipStyle = {
  contentStyle: {
    borderRadius: 10,
    border: '1px solid #e6e8ec',
    boxShadow: '0 12px 32px -8px rgb(16 24 40 / 0.18)',
    fontSize: 12,
    padding: '8px 12px',
  },
  labelStyle: { color: '#0f172a', fontWeight: 600, marginBottom: 4 },
  itemStyle: { padding: 0 },
  cursor: { fill: 'rgb(37 99 235 / 0.06)' },
};

export const axisProps = {
  tick: { fontSize: 12, fill: '#64748b' },
  tickLine: false,
  axisLine: false,
};
