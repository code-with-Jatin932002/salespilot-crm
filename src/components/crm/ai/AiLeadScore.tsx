import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Gauge, Info, Lightbulb, RefreshCw, SearchX, Sparkles, ThumbsUp } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Skeleton, Spinner, type Tone } from '@/components/common';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { aiApi } from '@/services/crm';
import type { AiLeadScoreResult, AiScoreCategory } from '@/types';
import { cn } from '@/utils/cn';
import { formatDateTime, timeAgo } from '@/utils/format';

/**
 * AI lead score (Gemini): a badge for lists, a cell that can score one lead,
 * and the detail-page card. Scores are estimates to help prioritise; they
 * never change the lead.
 */

const SCORE_LABEL: Record<AiScoreCategory, string> = { HOT: 'Hot', WARM: 'Warm', MODERATE: 'Moderate', COLD: 'Cold' };
const SCORE_TONE: Record<AiScoreCategory, Tone> = { HOT: 'red', WARM: 'amber', MODERATE: 'blue', COLD: 'gray' };

export function AiScoreBadge({ score, category, className }: { score: number; category: AiScoreCategory; className?: string }) {
  return (
    <Badge tone={SCORE_TONE[category]} dot className={cn('tabular-nums', className)}>
      {score} · {SCORE_LABEL[category]}
    </Badge>
  );
}

/** Leads list cell: the saved score, or a "Score" button for leads the user can edit. */
export function AiScoreCell({
  lead,
  canScore,
}: {
  lead: { id: string; aiScore: number | null; aiScoreLabel: AiScoreCategory | null; aiScoredAt: string | null };
  canScore: boolean;
}) {
  const [value, setValue] = useState(lead.aiScore !== null && lead.aiScoreLabel ? { score: lead.aiScore, category: lead.aiScoreLabel, at: lead.aiScoredAt } : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (value) {
    return (
      <span title={value.at ? `AI score, calculated ${formatDateTime(value.at)}` : 'AI score'}>
        <AiScoreBadge score={value.score} category={value.category} />
      </span>
    );
  }
  if (!canScore) return <span className="text-subtle">—</span>;
  if (busy) return <Spinner className="justify-start" label="Scoring…" />;

  const run = async (e: React.MouseEvent) => {
    e.stopPropagation(); // the row itself opens the lead
    setBusy(true);
    setError(null);
    try {
      const r = await aiApi.generateLeadScore(lead.id, false);
      if (r.score) setValue({ score: r.score.score, category: r.score.category, at: r.generatedAt });
    } catch (err) {
      setError(errorMessage(err, 'Could not score this lead'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={(e) => void run(e)}
      title={error ?? 'Calculate the AI score for this lead'}
      aria-label={error ? `Retry AI score: ${error}` : 'Calculate AI score'}
      className={cn('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition hover:bg-brand-50', error ? 'text-rose-600' : 'text-brand-700')}
    >
      {error ? <AlertTriangle className="h-3.5 w-3.5" /> : <Sparkles className="h-3.5 w-3.5" />}
      {error ? 'Retry' : 'Score'}
    </button>
  );
}

/** "AI lead score" card on the lead page. Loads the saved score (no AI call); calculates on request. */
export function AiLeadScoreCard({ leadId, className }: { leadId: string; className?: string }) {
  const saved = useQuery(() => aiApi.leadScore(leadId), [leadId]);
  const [busy, setBusy] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  useEffect(() => () => inFlight.current?.abort(), [leadId]);

  const calculate = async (force: boolean) => {
    if (inFlight.current) return;
    const ac = new AbortController();
    inFlight.current = ac;
    setBusy(true);
    setGenError(null);
    try {
      const r = await aiApi.generateLeadScore(leadId, force, ac.signal);
      saved.setData(r);
      if (!r.cached) toast.success('AI lead score updated');
    } catch (e) {
      if (ac.signal.aborted) return;
      const message = errorMessage(e, 'The score could not be calculated. Please try again.');
      setGenError(message);
      toast.error(message);
    } finally {
      if (inFlight.current === ac) inFlight.current = null;
      setBusy(false);
    }
  };

  const data = saved.data;
  const ready = data?.status === 'READY' && data.score;

  return (
    <Card
      className={className}
      title={
        <span className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-brand-600" aria-hidden />
          AI lead score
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
            Recalculate Score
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
  data: AiLeadScoreResult | undefined;
  loading: boolean;
  loadError: string | null;
  onReload: () => Promise<void>;
  busy: boolean;
  genError: string | null;
  onCalculate: (force: boolean) => void;
}) {
  if (loading && !data) {
    return (
      <div className="space-y-2" aria-label="Loading AI lead score">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-4 w-5/6" />
      </div>
    );
  }
  if (loadError && !data) return <ErrorState message={loadError} onRetry={() => void onReload()} />;
  if (!data) return null;

  if (data.status !== 'READY' || !data.score) {
    if (busy) return <Spinner className="py-6" label="Looking at the lead's details and activity…" />;
    return (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <p className="max-w-md text-[13px] text-muted">
          {data.canRecalculate
            ? 'Estimate how ready this lead is to buy (0–100), with the reasons, buying signals, missing information and a suggested next step.'
            : 'This lead has not been scored yet.'}
        </p>
        {genError && (
          <p className="text-[13px] text-rose-600" role="alert">
            {genError}
          </p>
        )}
        {data.canRecalculate && (
          <Button icon={<Sparkles className="h-4 w-4" />} onClick={() => onCalculate(false)}>
            {genError ? 'Try again' : 'Calculate AI Score'}
          </Button>
        )}
      </div>
    );
  }

  const s = data.score;
  return (
    <div className={cn('space-y-4 transition-opacity', busy && 'pointer-events-none opacity-50')} aria-busy={busy}>
      {data.stale && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">This lead has changed since the score was calculated.</span>
          {data.canRecalculate && (
            <button type="button" className="font-medium underline underline-offset-2" onClick={() => onCalculate(true)}>
              Recalculate
            </button>
          )}
        </div>
      )}
      {genError && (
        <p className="text-[13px] text-rose-600" role="alert">
          {genError}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-baseline gap-1">
          <span className="text-3xl font-semibold text-ink tabular-nums" aria-label={`Score ${s.score} out of 100`}>
            {s.score}
          </span>
          <span className="text-sm text-muted">/ 100</span>
        </div>
        <AiScoreBadge score={s.score} category={s.category} />
        <div className="h-2 min-w-32 flex-1 overflow-hidden rounded-full bg-slate-100" aria-hidden>
          <div className={cn('h-full rounded-full', s.category === 'HOT' ? 'bg-rose-500' : s.category === 'WARM' ? 'bg-amber-500' : s.category === 'MODERATE' ? 'bg-sky-500' : 'bg-slate-400')} style={{ width: `${s.score}%` }} />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Section icon={<Info className="h-4 w-4" />} title="Why this score" items={s.reasons} />
        <Section icon={<ThumbsUp className="h-4 w-4" />} title="Buying signals" items={s.buyingSignals} />
        <Section icon={<SearchX className="h-4 w-4" />} title="Missing information" items={s.missingInformation} />
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">
            <Lightbulb className="h-4 w-4" /> Recommended next action
          </h4>
          <p className="mt-1.5 text-[13px] text-ink">{s.recommendedNextAction}</p>
        </div>
      </div>
      <p className="text-[11px] text-subtle">AI estimate to help prioritise, based on the CRM data. It is not a prediction or guarantee, and it never changes the lead.</p>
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
