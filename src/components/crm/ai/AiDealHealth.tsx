import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CalendarClock, HeartPulse, Info, Lightbulb, ListChecks, RefreshCw, SearchX, ShieldAlert, Sparkles, ThumbsUp } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Skeleton, Spinner, type Tone } from '@/components/common';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { aiApi } from '@/services/crm';
import type { AiDealHealthResult, AiHealthCategory } from '@/types';
import { cn } from '@/utils/cn';
import { formatDateTime, timeAgo } from '@/utils/format';

/**
 * AI deal health (Gemini): a badge for lists, a cell that can analyse one deal,
 * and the detail-page card. Health is an estimate to help prioritise; it never
 * changes the deal, and recommendations stay suggestions.
 */

const HEALTH_LABEL: Record<AiHealthCategory, string> = { HEALTHY: 'Healthy', AT_RISK: 'At risk', CRITICAL: 'Critical' };
const HEALTH_TONE: Record<AiHealthCategory, Tone> = { HEALTHY: 'green', AT_RISK: 'amber', CRITICAL: 'red' };
const HEALTH_BAR: Record<AiHealthCategory, string> = { HEALTHY: 'bg-emerald-500', AT_RISK: 'bg-amber-500', CRITICAL: 'bg-rose-500' };

export function AiHealthBadge({ score, category, className }: { score: number; category: AiHealthCategory; className?: string }) {
  return (
    <Badge tone={HEALTH_TONE[category]} dot className={cn('tabular-nums', className)}>
      {score} · {HEALTH_LABEL[category]}
    </Badge>
  );
}

const isClosed = (stage: string) => stage === 'WON' || stage === 'LOST';

/** Deals list cell: the saved health, or an "Analyse" button for open deals the user can edit. */
export function AiHealthCell({
  deal,
  canAnalyse,
}: {
  deal: { id: string; stage: string; aiHealthScore?: number | null; aiHealthLabel?: AiHealthCategory | null; aiHealthAt?: string | null };
  canAnalyse: boolean;
}) {
  const [value, setValue] = useState(
    deal.aiHealthScore != null && deal.aiHealthLabel ? { score: deal.aiHealthScore, category: deal.aiHealthLabel, at: deal.aiHealthAt ?? null } : null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (value) {
    return (
      <span title={value.at ? `AI deal health, calculated ${formatDateTime(value.at)}` : 'AI deal health'}>
        <AiHealthBadge score={value.score} category={value.category} />
      </span>
    );
  }
  if (!canAnalyse || isClosed(deal.stage)) return <span className="text-subtle">—</span>;
  if (busy) return <Spinner className="justify-start" label="Analysing…" />;

  const run = async (e: React.MouseEvent) => {
    e.stopPropagation(); // the row itself opens the deal
    setBusy(true);
    setError(null);
    try {
      const r = await aiApi.generateDealHealth(deal.id, false);
      if (r.health) setValue({ score: r.health.healthScore, category: r.health.healthCategory, at: r.generatedAt });
    } catch (err) {
      setError(errorMessage(err, 'Could not analyse this deal'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={(e) => void run(e)}
      title={error ?? 'Calculate the AI health of this deal'}
      aria-label={error ? `Retry AI deal health: ${error}` : 'Calculate AI deal health'}
      className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition hover:bg-brand-50', error ? 'text-rose-600' : 'text-brand-700')}
    >
      {error ? <AlertTriangle className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
      {error ? 'Retry' : 'Analyse'}
    </button>
  );
}

/** "AI deal health" card on the deal page. Loads the saved analysis (no AI call); calculates on request. */
export function AiDealHealthCard({ dealId, className }: { dealId: string; className?: string }) {
  const saved = useQuery(() => aiApi.dealHealth(dealId), [dealId]);
  const [busy, setBusy] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), [dealId]);

  const calculate = async (force: boolean) => {
    if (inFlight.current) return;
    const ac = new AbortController();
    inFlight.current = ac;
    setBusy(true);
    setGenError(null);
    try {
      const r = await aiApi.generateDealHealth(dealId, force, ac.signal);
      saved.setData(r);
      if (!r.cached) toast.success('AI deal health updated');
    } catch (e) {
      if (ac.signal.aborted) return;
      const message = errorMessage(e, 'The deal health could not be calculated. Please try again.');
      setGenError(message);
      toast.error(message);
    } finally {
      if (inFlight.current === ac) inFlight.current = null;
      setBusy(false);
    }
  };

  const data = saved.data;
  const ready = data?.status === 'READY' && data.health;

  return (
    <Card
      className={className}
      title={
        <span className="flex items-center gap-2">
          <HeartPulse className="h-4 w-4 text-brand-600" aria-hidden />
          AI deal health
          {ready && data.stale && (
            <Badge tone="amber" dot>
              Out of date
            </Badge>
          )}
        </span>
      }
      subtitle={ready && data.generatedAt ? <span title={formatDateTime(data.generatedAt)}>Calculated {timeAgo(data.generatedAt)}</span> : undefined}
      action={
        ready && data.canRecalculate ? (
          <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={busy} onClick={() => void calculate(true)}>
            Recalculate
          </Button>
        ) : undefined
      }
    >
      <Body data={data} loading={saved.loading} loadError={saved.error} onReload={saved.refetch} busy={busy} genError={genError} onCalculate={(force) => void calculate(force)} />
    </Card>
  );
}

function Body({
  data,
  loading,
  loadError,
  onReload,
  busy,
  genError,
  onCalculate,
}: {
  data: AiDealHealthResult | undefined;
  loading: boolean;
  loadError: string | null;
  onReload: () => Promise<void>;
  busy: boolean;
  genError: string | null;
  onCalculate: (force: boolean) => void;
}) {
  if (loading && !data) {
    return (
      <div className="space-y-2" aria-label="Loading AI deal health">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    );
  }
  if (loadError && !data) return <ErrorState message={loadError} onRetry={() => void onReload()} />;
  if (!data) return null;

  if (data.status !== 'READY' || !data.health) {
    if (busy) return <Spinner className="py-6" label="Looking at the deal's stage history, activity and follow-ups…" />;
    return (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <p className="max-w-md text-[13px] text-muted">
          {data.closed
            ? 'This deal is closed. Deal health is only calculated for open deals.'
            : data.canRecalculate
              ? 'Check how this deal is progressing (0–100), with positive signals, risks, missing information and suggested next steps.'
              : 'Deal health has not been calculated for this deal yet.'}
        </p>
        {genError && (
          <p className="text-[13px] text-rose-600" role="alert">
            {genError}
          </p>
        )}
        {data.canRecalculate && (
          <Button icon={<Sparkles className="h-4 w-4" />} onClick={() => onCalculate(false)}>
            {genError ? 'Try again' : 'Analyse Deal Health'}
          </Button>
        )}
      </div>
    );
  }

  const h = data.health;
  return (
    <div className={cn('space-y-4 transition-opacity', busy && 'pointer-events-none opacity-50')} aria-busy={busy}>
      {data.stale && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">This deal has changed since its health was calculated.</span>
          {data.canRecalculate && (
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => onCalculate(true)}>
              Recalculate
            </button>
          )}
        </div>
      )}
      {data.closed && <p className="text-[13px] text-muted">This deal is closed. The last analysis is shown for reference.</p>}
      {genError && (
        <p className="text-[13px] text-rose-600" role="alert">
          {genError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-semibold text-ink tabular-nums" aria-label={`Health ${h.healthScore} out of 100`}>
            {h.healthScore}
          </span>
          <span className="text-sm text-muted">/ 100</span>
        </div>
        <AiHealthBadge score={h.healthScore} category={h.healthCategory} />
        <div className="h-2 min-w-32 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className={cn('h-full rounded-full', HEALTH_BAR[h.healthCategory])} style={{ width: `${h.healthScore}%` }} />
        </div>
      </div>
      <p className="text-[13px] text-ink">{h.overallAssessment}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Section icon={<Info className="h-4 w-4" />} title="Why this score" items={h.reasonsForScore} />
        <Section icon={<ThumbsUp className="h-4 w-4" />} title="Positive signals" items={h.positiveSignals} />
        <Section icon={<ShieldAlert className="h-4 w-4" />} title="Risks" items={h.riskFactors} />
        <Section icon={<CalendarClock className="h-4 w-4" />} title="Closing risks" items={h.closingRisks} />
        <Section icon={<SearchX className="h-4 w-4" />} title="Missing information" items={h.missingInformation} />
        <Section icon={<ListChecks className="h-4 w-4" />} title="Recommended next steps" items={h.recommendedNextSteps} />
      </div>
      {h.suggestedFollowUp && (
        <div className="rounded-lg bg-brand-50/60 px-3 py-2">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">
            <Lightbulb className="h-4 w-4" /> Suggested follow-up
          </h4>
          <p className="mt-1 text-[13px] text-ink">
            {h.suggestedFollowUp.action}
            {h.suggestedFollowUp.timing && <span className="text-muted"> — {h.suggestedFollowUp.timing}</span>}
          </p>
        </div>
      )}
      <p className="text-[11px] text-subtle">
        AI estimate based on the CRM data, to help prioritise. It is not a prediction that the deal will be won or lost. Suggestions are not applied: the deal,
        its stage and its tasks only change when someone changes them.
      </p>
    </div>
  );
}

function Section({ icon, title, items }: { icon: React.ReactNode; title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">
        {icon} {title}
      </h4>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] text-ink">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}
