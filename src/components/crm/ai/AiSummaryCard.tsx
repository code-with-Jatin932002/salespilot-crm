import { type ReactElement, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, ClipboardList, Lightbulb, ListChecks, MessageSquare, RefreshCw, Sparkles, Info } from 'lucide-react';
import { Badge, Button, Card, ErrorState, Skeleton, Spinner } from '@/components/common';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { aiApi } from '@/services/crm';
import type { AiRecordType, AiSummaryResult } from '@/types';
import { cn } from '@/utils/cn';
import { formatDateTime, friendlyDue, timeAgo } from '@/utils/format';

/**
 * "AI summary" card for a lead, contact or deal. Loads the saved summary (no AI
 * call), and generates or regenerates one on request. Everything the AI wrote
 * is rendered as plain text; open tasks come straight from the CRM.
 */
export function AiSummaryCard({ recordType, recordId, className }: { recordType: AiRecordType; recordId: string; className?: string }) {
  const saved = useQuery(() => aiApi.summary(recordType, recordId), [recordType, recordId]);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const inFlight = useRef<AbortController | null>(null);

  // Cancel a running generation when the user leaves the page (the server stops the AI call too).
  useEffect(() => () => inFlight.current?.abort(), [recordType, recordId]);

  const generate = async (force: boolean) => {
    if (inFlight.current) return;
    const ac = new AbortController();
    inFlight.current = ac;
    setGenerating(true);
    setGenError(null);
    try {
      const result = await aiApi.generateSummary(recordType, recordId, force, ac.signal);
      saved.setData(result);
      if (result.status === 'READY' && !result.cached) toast.success('AI summary ready');
    } catch (e) {
      if (ac.signal.aborted) return;
      const message = errorMessage(e, 'The summary could not be generated. Please try again.');
      setGenError(message);
      toast.error(message);
    } finally {
      if (inFlight.current === ac) inFlight.current = null;
      setGenerating(false);
    }
  };

  const data = saved.data;
  const ready = data?.status === 'READY' && data.summary;

  return (
    <Card
      className={className}
      title={
        <span className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-brand-600" aria-hidden />
          AI summary
          {ready && data.stale && (
            <Badge tone="amber" dot>
              Out of date
            </Badge>
          )}
        </span>
      }
      subtitle={ready && data.generatedAt ? <span title={formatDateTime(data.generatedAt)}>Generated {timeAgo(data.generatedAt)}</span> : undefined}
      action={
        ready ? (
          <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} loading={generating} onClick={() => void generate(true)}>
            Regenerate
          </Button>
        ) : undefined
      }
    >
      <Body
        recordType={recordType}
        loading={saved.loading}
        loadError={saved.error}
        onReload={saved.refetch}
        data={data}
        generating={generating}
        genError={genError}
        onGenerate={() => void generate(Boolean(ready))}
      />
    </Card>
  );
}

const NOUN: Record<AiRecordType, string> = { LEAD: 'lead', CONTACT: 'contact', DEAL: 'deal' };

function Body({
  recordType,
  loading,
  loadError,
  onReload,
  data,
  generating,
  genError,
  onGenerate,
}: {
  recordType: AiRecordType;
  loading: boolean;
  loadError: string | null;
  onReload: () => Promise<void>;
  data: AiSummaryResult | undefined;
  generating: boolean;
  genError: string | null;
  onGenerate: () => void;
}) {
  if (loading && !data) {
    return (
      <div className="space-y-2" aria-label="Loading AI summary">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    );
  }
  if (loadError && !data) return <ErrorState message={loadError} onRetry={() => void onReload()} />;
  if (!data) return null;

  if (data.status !== 'READY' || !data.summary) {
    if (generating) return <Spinner className="py-6" label="Reading the history and writing a summary…" />;
    return (
      <div className="flex flex-col items-center gap-3 py-2 text-center">
        <p className="max-w-md text-[13px] text-muted">
          {data.status === 'INSUFFICIENT_DATA'
            ? data.message
            : `Get a short overview of this ${NOUN[recordType]}: where it stands, what was discussed, open commitments, risks and suggested next steps.`}
        </p>
        {genError && <p className="text-[13px] text-rose-600" role="alert">{genError}</p>}
        <Button icon={<Sparkles className="h-4 w-4" />} onClick={onGenerate} disabled={data.status === 'INSUFFICIENT_DATA'}>
          {genError ? 'Try again' : 'Generate AI Summary'}
        </Button>
      </div>
    );
  }

  const s = data.summary;
  return (
    <div className={cn('space-y-4 transition-opacity', generating && 'pointer-events-none opacity-50')} aria-busy={generating}>
      {data.stale && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <span className="flex-1">This {NOUN[recordType]} has changed since the summary was generated.</span>
          <button type="button" className="font-medium underline underline-offset-2" onClick={onGenerate}>
            Update
          </button>
        </div>
      )}
      {genError && (
        <p className="text-[13px] text-rose-600" role="alert">
          {genError}
        </p>
      )}
      <p className="text-[13px] leading-relaxed text-ink-2">{s.overview}</p>
      <div className="rounded-lg bg-slate-50 px-3 py-2">
        <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Current status</p>
        <p className="mt-0.5 text-[13px] text-ink">{s.currentStatus}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <Section title="Key discussion points" icon={<MessageSquare />} items={s.keyDiscussionPoints} />
        <Section title="Important updates" icon={<Info />} items={s.importantUpdates} />
        <Section title="Pending commitments" icon={<CheckCircle2 />} items={s.pendingCommitments} />
        <OpenTasks tasks={data.openTasks} />
        <Section title="Potential risks" icon={<AlertTriangle />} items={s.potentialRisks} tone="risk" />
        <Section title="Recommended next steps" icon={<Lightbulb />} items={s.recommendedNextSteps} />
      </div>

      <p className="border-t border-line pt-3 text-xs text-subtle">
        {s.limitedData && 'Based on limited history. '}AI-generated from this {NOUN[recordType]}'s CRM data. Check important details before acting on them.
      </p>
    </div>
  );
}

function Section({ title, icon, items, tone }: { title: string; icon: ReactElement; items: string[]; tone?: 'risk' }) {
  if (!items.length) return null;
  return (
    <section>
      <h4 className={cn('mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide uppercase [&>svg]:h-3.5 [&>svg]:w-3.5', tone === 'risk' ? 'text-rose-600' : 'text-subtle')}>
        {icon}
        {title}
      </h4>
      <ul className="space-y-1 text-[13px] text-ink-2">
        {items.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-slate-400" aria-hidden />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function OpenTasks({ tasks }: { tasks: AiSummaryResult['openTasks'] }) {
  if (!tasks.length) return null;
  return (
    <section>
      <h4 className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">
        {tasks.length > 1 ? <ListChecks className="h-3.5 w-3.5" /> : <ClipboardList className="h-3.5 w-3.5" />}
        Open tasks
      </h4>
      <ul className="space-y-1 text-[13px] text-ink-2">
        {tasks.map((t) => (
          <li key={t.id} className="flex gap-2">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-slate-400" aria-hidden />
            <span>
              {t.title}{' '}
              <span className={cn('text-xs', t.overdue ? 'font-medium text-rose-600' : 'text-muted')}>
                · {t.overdue ? 'Overdue, ' : ''}
                {friendlyDue(t.dueAt)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
