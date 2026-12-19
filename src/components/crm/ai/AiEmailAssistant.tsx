import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { Button } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { errorMessage } from '@/services/api';
import { aiApi, type NoteTarget } from '@/services/crm';
import type { AiEmailDraft, AiRewriteAction } from '@/types';
import { cn } from '@/utils/cn';

/**
 * AI helper inside the existing email composer. It only ever changes the
 * composer's subject and message; sending is still the composer's own
 * "Send email" button. When the composer already has text, the AI result is
 * shown as a preview and only replaces it after "Use this"; any change can be undone.
 */

type Action = 'GENERATE' | AiRewriteAction | 'SUBJECTS';
type Draft = { subject: string; body: string };

const REWRITES: { action: AiRewriteAction; label: string }[] = [
  { action: 'IMPROVE', label: 'Improve Email' },
  { action: 'PROFESSIONAL', label: 'Professional' },
  { action: 'SHORTER', label: 'Shorter' },
  { action: 'FRIENDLIER', label: 'Friendlier' },
];
const LABEL: Record<Action, string> = {
  GENERATE: 'Draft',
  IMPROVE: 'Improved version',
  PROFESSIONAL: 'More professional version',
  SHORTER: 'Shorter version',
  FRIENDLIER: 'Friendlier version',
  SUBJECTS: 'Subject suggestions',
};

export function AiEmailAssistant({
  target,
  subject,
  body,
  disabled,
  onApply,
  onBusyChange,
}: {
  target: NoteTarget;
  subject: string;
  body: string;
  /** The composer is sending: no AI actions meanwhile. */
  disabled?: boolean;
  onApply: (next: Draft) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const recordType = 'leadId' in target ? 'LEAD' : 'CONTACT';
  const recordId = 'leadId' in target ? target.leadId : 'contactId' in target ? target.contactId : '';
  const [instruction, setInstruction] = useState('');
  const [running, setRunning] = useState<Action | null>(null);
  const [error, setError] = useState<{ message: string; retry: () => void } | null>(null);
  const [preview, setPreview] = useState<(AiEmailDraft & { action: Action }) | null>(null);
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [inserted, setInserted] = useState<{ previous: Draft; warnings: string[] } | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const hasContent = Boolean(subject.trim() || body.trim());
  const busy = running !== null;

  const apply = (next: Draft, warnings: string[]) => {
    setInserted({ previous: { subject, body }, warnings });
    setPreview(null);
    onApply(next);
  };

  const run = async (action: Action) => {
    if (controller.current) return;
    const ac = new AbortController();
    controller.current = ac;
    setRunning(action);
    onBusyChange?.(true);
    setError(null);
    setPreview(null);
    setSuggestions(null);
    try {
      if (action === 'SUBJECTS') {
        const r = await aiApi.emailSubjects(recordType, recordId, { subject, body }, ac.signal);
        setSuggestions(r.suggestions);
      } else {
        const r =
          action === 'GENERATE'
            ? await aiApi.emailGenerate(recordType, recordId, instruction.trim(), ac.signal)
            : await aiApi.emailImprove(recordType, recordId, action, { subject, body }, ac.signal);
        // Never overwrite what the user wrote without asking.
        if (hasContent) setPreview({ ...r, action });
        else apply({ subject: r.subject, body: r.body }, r.warnings);
      }
    } catch (e) {
      if (!ac.signal.aborted) setError({ message: errorMessage(e, 'The AI assistant could not complete this. Please try again.'), retry: () => void run(action) });
    } finally {
      controller.current = null;
      setRunning(null);
      onBusyChange?.(false);
    }
  };

  const off = disabled || busy;

  return (
    <section className="space-y-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3" aria-label="AI Email Assistant">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
          <Sparkles className="h-4 w-4 text-brand-600" aria-hidden /> AI Email Assistant
        </h4>
        <span className="text-xs text-muted">Drafts only. Nothing is sent until you click Send email.</span>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          name="ai-instruction"
          aria-label="What should the email say?"
          className="flex-1"
          placeholder="Optional: what should it say? e.g. Follow up after the demo"
          maxLength={500}
          value={instruction}
          disabled={off}
          onChange={(e) => setInstruction(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (!off) void run('GENERATE');
            }
          }}
        />
        <Button size="sm" icon={<Sparkles className="h-4 w-4" />} loading={running === 'GENERATE'} disabled={off} onClick={() => void run('GENERATE')}>
          Generate Draft
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        {REWRITES.map((r) => (
          <Button
            key={r.action}
            size="sm"
            variant="secondary"
            icon={<Wand2 className="h-3.5 w-3.5" />}
            loading={running === r.action}
            disabled={off || !body.trim()}
            title={body.trim() ? undefined : 'Write or generate a message first'}
            onClick={() => void run(r.action)}
          >
            {r.label}
          </Button>
        ))}
        <Button size="sm" variant="secondary" loading={running === 'SUBJECTS'} disabled={off} onClick={() => void run('SUBJECTS')}>
          Suggest Subject
        </Button>
      </div>

      {busy && (
        <p className="text-xs text-muted" role="status">
          {running === 'SUBJECTS' ? 'Suggesting subject lines…' : 'Writing… you can keep editing; nothing changes until the result is ready.'}
        </p>
      )}

      {error && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">
          <span className="flex-1">{error.message}</span>
          <Button size="sm" variant="secondary" onClick={error.retry} disabled={off}>
            Try again
          </Button>
        </div>
      )}

      {suggestions && (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-subtle">Pick a subject:</p>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className="rounded-full border border-line bg-white px-3 py-1 text-[13px] text-ink transition hover:border-brand-300 hover:bg-brand-50"
                onClick={() => {
                  apply({ subject: s, body }, []);
                  setSuggestions(null);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {preview && (
        <div className="space-y-2 rounded-lg border border-line bg-white p-3" aria-label="AI suggestion">
          <p className="text-xs font-semibold tracking-wide text-subtle uppercase">{LABEL[preview.action]}: replaces your current subject and message</p>
          <p className="text-[13px] font-medium text-ink">{preview.subject}</p>
          <p className="max-h-48 overflow-y-auto text-[13px] whitespace-pre-wrap text-ink-2">{preview.body}</p>
          <Warnings items={preview.warnings} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setPreview(null)}>
              Discard
            </Button>
            <Button size="sm" icon={<Check className="h-4 w-4" />} onClick={() => apply({ subject: preview.subject, body: preview.body }, preview.warnings)}>
              Use this
            </Button>
          </div>
        </div>
      )}

      {inserted && !preview && (
        <div className={cn('flex flex-wrap items-start gap-2 text-xs text-brand-800')} role="status">
          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="flex-1">AI-generated content inserted. Review and edit it before sending.</span>
          <button
            type="button"
            className="flex items-center gap-1 font-medium underline underline-offset-2"
            onClick={() => {
              onApply(inserted.previous);
              setInserted(null);
            }}
          >
            <RotateCcw className="h-3 w-3" /> Undo
          </button>
          <div className="basis-full">
            <Warnings items={inserted.warnings} />
          </div>
        </div>
      )}
    </section>
  );
}

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="space-y-1">
      {items.map((w) => (
        <li key={w} className="flex gap-1.5 text-xs text-amber-800">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden /> {w}
        </li>
      ))}
    </ul>
  );
}
