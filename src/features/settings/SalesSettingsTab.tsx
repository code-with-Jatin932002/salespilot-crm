import { useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, X } from 'lucide-react';
import { Button, Card, ErrorState, Skeleton } from '@/components/common';
import { Input, Select } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { forecastApi, organizationsApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { reloadSession } from '@/store/authSlice';
import type { DealStage } from '@/types';
import { STAGE_LABEL } from '@/utils/format';
import { CURRENCIES } from './orgSchema';

const OPEN: DealStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION'];

/** Exchange rates (used by every total) and win probabilities (used by the forecast). */
export function SalesSettingsTab() {
  const { organization } = useAuth();
  const q = useQuery(async () => {
    const [org, forecast] = await Promise.all([organizationsApi.get(organization!.id), forecastApi.get({})]);
    return { settings: org.settings ?? {}, probabilities: forecast.probabilities };
  }, [organization?.id]);
  if (q.error) return <ErrorState message={q.error} onRetry={q.refetch} className="card" />;
  if (!q.data) return <Skeleton className="h-80 w-full rounded-[14px]" />;
  return <SalesSettingsForm orgId={organization!.id} currency={q.data.settings.currency ?? 'USD'} rates={q.data.settings.exchangeRates ?? {}} probabilities={q.data.probabilities} />;
}

function SalesSettingsForm({ orgId, currency, rates, probabilities }: { orgId: string; currency: string; rates: Record<string, number>; probabilities: Record<string, number> }) {
  const dispatch = useAppDispatch();
  const [rows, setRows] = useState(() => Object.entries(rates).map(([code, rate]) => ({ code, rate: String(rate) })));
  const [probs, setProbs] = useState(() => Object.fromEntries(OPEN.map((s) => [s, String(probabilities[s])])));
  const [saving, setSaving] = useState(false);
  const free = CURRENCIES.filter((c) => c !== currency && !rows.some((r) => r.code === c));
  const valid = rows.every((r) => Number(r.rate) > 0) && OPEN.every((s) => probs[s] !== '' && Number(probs[s]) >= 0 && Number(probs[s]) <= 100);

  const save = async () => {
    setSaving(true);
    try {
      await organizationsApi.update(orgId, {
        settings: {
          exchangeRates: Object.fromEntries(rows.map((r) => [r.code, Number(r.rate)])),
          stageProbabilities: Object.fromEntries(OPEN.map((s) => [s, Number(probs[s])])),
        },
      });
      await dispatch(reloadSession());
      toast.success('Sales settings saved');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Exchange rates" subtitle={`Deals in other currencies are converted to ${currency} for dashboards, reports and forecasts. Closed deals keep the rate they were converted with.`}>
        <div className="space-y-3">
          {rows.length === 0 && <p className="text-[13px] text-muted">No rates yet. Deals in other currencies are left out of all totals.</p>}
          {rows.map((r, i) => (
            <div key={r.code} className="flex items-center gap-3 text-sm">
              <span className="w-16 font-medium text-ink">1 {r.code} =</span>
              <Input
                className="w-40"
                aria-label={`Rate for ${r.code}`}
                type="number"
                min={0}
                step="any"
                value={r.rate}
                onChange={(e) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))}
              />
              <span className="text-muted">{currency}</span>
              <Button variant="ghost" size="icon" aria-label={`Remove ${r.code}`} icon={<X className="h-4 w-4" />} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} />
            </div>
          ))}
          {free.length > 0 && (
            <div className="flex items-center gap-2 pt-1">
              <Plus className="h-4 w-4 text-subtle" />
              <Select aria-label="Add currency" className="w-40" value="" placeholder="Add currency" options={free.map((c) => ({ value: c, label: c }))} onChange={(e) => e.target.value && setRows((rs) => [...rs, { code: e.target.value, rate: '' }])} />
            </div>
          )}
        </div>
      </Card>
      <Card title="Win probability" subtitle="How likely a deal in each stage is to be won, used for the weighted forecast.">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
          {OPEN.map((s) => (
            <Input key={s} name={`p-${s}`} label={`${STAGE_LABEL[s]} (%)`} type="number" min={0} max={100} value={probs[s]} onChange={(e) => setProbs((p) => ({ ...p, [s]: e.target.value }))} />
          ))}
        </div>
      </Card>
      <div className="flex justify-end">
        <Button onClick={save} loading={saving} disabled={!valid}>
          Save sales settings
        </Button>
      </div>
    </div>
  );
}
