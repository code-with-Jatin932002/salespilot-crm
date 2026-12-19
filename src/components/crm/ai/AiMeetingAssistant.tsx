import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { ArrowRight, Check, ListChecks, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import { aiApi, dealsApi, type NoteTarget } from '@/services/crm';
import type { AiMeetingAnalysis, Priority } from '@/types';
import { PRIORITY_LABEL, STAGE_LABEL } from '@/utils/format';
import { cn } from '@/utils/cn';

/**
 * AI helper inside the existing "Log a call or meeting" modal. It reads the
 * notes the user typed and shows suggestions. It never saves the meeting,
 * never edits the notes, and creates tasks or moves the deal only after the
 * user confirms (tasks) or approves (stage).
 */

type ItemState = 'open' | 'created' | 'duplicate';
interface Item {
  key: string;
  selected: boolean;
  title: string;
  description: string;
  priority: Priority;
  dueDate: string;
  assigneeId: string;
  state: ItemState;
}
type Stage = NonNullable<AiMeetingAnalysis['dealStage']>;

const MIN_NOTES = 20;
const todayLocal = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
const PRIORITY_OPTIONS = (['HIGH', 'MEDIUM', 'LOW'] as Priority[]).map((p) => ({ value: p, label: PRIORITY_LABEL[p] }));

export function AiMeetingAssistant({
  target,
  notes,
  meetingAt,
  disabled,
  onChanged,
  onPendingChange,
}: {
  target: NoteTarget;
  notes: string;
  /** Value of the modal's "When" field (datetime-local). */
  meetingAt: string;
  disabled?: boolean;
  /** Tasks were created or the deal moved: the page should refresh when the modal closes. */
  onChanged: () => void;
  /** Number of ticked suggestions not yet created. */
  onPendingChange: (n: number) => void;
}) {
  const { user, can } = useAuth();
  const canAssign = can('tasks:assign');
  const canCreate = can('tasks:create');
  const team = useTeamOptions(canAssign, 'assign');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<(AiMeetingAnalysis & { notes: string; run: number }) | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const pending = items.filter((i) => i.selected && i.state === 'open');
  useEffect(() => onPendingChange(pending.length), [pending.length, onPendingChange]);

  const analyze = async () => {
    if (controller.current) return;
    const ac = new AbortController();
    controller.current = ac;
    setRunning(true);
    setError(null);
    setConfirming(false);
    setCreateError(null);
    try {
      const when = meetingAt ? new Date(meetingAt).toISOString() : undefined;
      const r = await aiApi.meetingAnalyze(target, notes.trim(), when, ac.signal);
      const fallback = r.suggestedAssignee?.id ?? user?.id ?? '';
      setResult((prev) => ({ ...r, notes, run: (prev?.run ?? 0) + 1 }));
      setItems(
        r.actionItems.map((a) => ({
          key: a.key,
          selected: true,
          title: a.title,
          description: a.description ?? '',
          priority: a.priority,
          dueDate: a.dueDate ?? r.followUpDate ?? '',
          assigneeId: canAssign ? (a.assignee?.id ?? fallback) : (user?.id ?? ''),
          state: 'open',
        })),
      );
    } catch (e) {
      if (!ac.signal.aborted) setError(errorMessage(e, 'The AI could not analyse these notes. Please try again.'));
    } finally {
      controller.current = null;
      setRunning(false);
    }
  };

  const update = (key: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  const createTasks = async () => {
    const batch = pending;
    if (!batch.length || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const { results } = await aiApi.meetingCreateTasks(
        target,
        batch.map((i) => ({
          title: i.title.trim(),
          description: i.description.trim() || null,
          priority: i.priority,
          dueDate: i.dueDate || null,
          assignedToId: i.assigneeId || null,
        })),
      );
      const state = new Map(results.map((r) => [batch[r.index].key, r.status === 'CREATED' ? 'created' : 'duplicate'] as const));
      setItems((xs) => xs.map((x) => (state.has(x.key) ? { ...x, state: state.get(x.key)! } : x)));
      const made = results.filter((r) => r.status === 'CREATED').length;
      const dupes = results.length - made;
      if (made) onChanged();
      toast.success(`${made === 1 ? '1 task created' : `${made} tasks created`}${dupes ? `, ${dupes} already existed` : ''}`);
      setConfirming(false);
    } catch (e) {
      setCreateError(errorMessage(e));
    } finally {
      setCreating(false);
    }
  };

  const tooShort = notes.trim().length < MIN_NOTES;
  const notesChanged = result !== null && result.notes !== notes;
  const invalid = pending.some((i) => i.title.trim().length < 2);
  const assigneeOptions = canAssign ? team.options : [{ value: user?.id ?? '', label: 'You' }];

  return (
    <section className="space-y-3 rounded-xl border border-brand-100 bg-brand-50/40 p-3" aria-label="AI Meeting Assistant">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
          <Sparkles className="h-4 w-4 text-brand-600" aria-hidden /> AI Meeting Assistant
        </h4>
        <Button size="sm" icon={<Sparkles className="h-4 w-4" />} loading={running} disabled={disabled || running || tooShort} onClick={() => void analyze()}>
          {result ? 'Analyze again' : 'Analyze with AI'}
        </Button>
      </div>

      {!result && !running && !error && (
        <p className="text-xs text-muted">
          {tooShort
            ? 'Write the meeting notes above (a few sentences), then analyze them.'
            : 'Get a summary, suggested tasks and next steps from your notes. Nothing is saved or created until you choose.'}
        </p>
      )}
      {running && (
        <p className="text-xs text-muted" role="status">
          Analyzing the notes…
        </p>
      )}
      {error && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-[13px] text-rose-700" role="alert">
          <span className="flex-1">{error}</span>
          <Button size="sm" variant="secondary" disabled={running || tooShort} onClick={() => void analyze()}>
            Try again
          </Button>
        </div>
      )}

      {result && (
        <div className="space-y-3">
          {notesChanged && <p className="text-xs text-amber-800">The notes changed since this analysis. Analyze again to update it.</p>}

          <div className="rounded-lg border border-line bg-white p-3">
            <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Summary</p>
            <p className="mt-1 text-[13px] text-ink">{result.summary}</p>
            {(result.followUpDate || result.suggestedAssignee) && (
              <p className="mt-2 text-xs text-muted">
                {result.followUpDate && <>Suggested follow-up: {result.followUpDate}. </>}
                {result.suggestedAssignee && <>Suggested owner: {result.suggestedAssignee.name}.</>}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <ListCard title="Discussion points" items={result.discussionPoints} />
            <ListCard title="Customer requirements" items={result.customerRequirements} />
            <ListCard title="Decisions made" items={result.decisions} />
            <ListCard title="Customer concerns" items={result.concerns} />
          </div>

          {result.dealStage && <StageSuggestion key={result.run} suggestion={result.dealStage} onApplied={onChanged} />}

          <div className="rounded-lg border border-line bg-white p-3" aria-label="Suggested action items">
            <p className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-subtle uppercase">
              <ListChecks className="h-3.5 w-3.5" aria-hidden /> Suggested action items
            </p>
            {items.length === 0 ? (
              <p className="mt-1 text-[13px] text-muted">
                No action items found in the notes.
                {result.skippedExisting > 0 && ` ${result.skippedExisting} suggested task(s) already exist on this record.`}
              </p>
            ) : (
              <ul className="mt-2 space-y-3">
                {items.map((i, n) => {
                  const locked = i.state !== 'open' || creating;
                  return (
                    <li key={i.key} className={cn('space-y-2 rounded-lg border border-line p-2.5', i.state !== 'open' && 'bg-canvas')} aria-label={`Action item ${n + 1}`}>
                      <div className="flex items-start gap-2">
                        <input
                          type="checkbox"
                          className="mt-2.5 h-4 w-4 rounded border-line"
                          aria-label={`Create "${i.title}"`}
                          checked={i.selected}
                          disabled={locked}
                          onChange={(e) => update(i.key, { selected: e.target.checked })}
                        />
                        <Input
                          name={`ai-task-title-${i.key}`}
                          aria-label={`Task ${n + 1} title`}
                          className="flex-1"
                          maxLength={200}
                          value={i.title}
                          disabled={locked}
                          onChange={(e) => update(i.key, { title: e.target.value })}
                        />
                        {i.state === 'created' && <span className="mt-2 text-xs font-medium text-emerald-700">Created</span>}
                        {i.state === 'duplicate' && <span className="mt-2 text-xs font-medium text-muted">Already exists</span>}
                        {i.state === 'open' && (
                          <button
                            type="button"
                            className="mt-2 text-subtle hover:text-rose-600"
                            aria-label={`Remove "${i.title}"`}
                            disabled={creating}
                            onClick={() => setItems((xs) => xs.filter((x) => x.key !== i.key))}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                      {i.state === 'open' && (
                        <div className="grid gap-2 pl-6 sm:grid-cols-3">
                          <Textarea
                            name={`ai-task-desc-${i.key}`}
                            aria-label={`Task ${n + 1} description`}
                            className="sm:col-span-3"
                            rows={2}
                            maxLength={5000}
                            placeholder="Description (optional)"
                            value={i.description}
                            disabled={locked}
                            onChange={(e) => update(i.key, { description: e.target.value })}
                          />
                          <Select
                            name={`ai-task-priority-${i.key}`}
                            aria-label={`Task ${n + 1} priority`}
                            options={PRIORITY_OPTIONS}
                            value={i.priority}
                            disabled={locked}
                            onChange={(e) => update(i.key, { priority: e.target.value as Priority })}
                          />
                          <Input
                            name={`ai-task-due-${i.key}`}
                            aria-label={`Task ${n + 1} due date`}
                            type="date"
                            min={todayLocal()}
                            value={i.dueDate}
                            disabled={locked}
                            onChange={(e) => update(i.key, { dueDate: e.target.value })}
                          />
                          <Select
                            name={`ai-task-assignee-${i.key}`}
                            aria-label={`Task ${n + 1} assignee`}
                            options={assigneeOptions}
                            value={i.assigneeId}
                            disabled={locked || !canAssign}
                            onChange={(e) => update(i.key, { assigneeId: e.target.value })}
                          />
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}

            {canCreate && pending.length > 0 && !confirming && (
              <div className="mt-3 flex justify-end">
                <Button size="sm" icon={<Check className="h-4 w-4" />} disabled={disabled || invalid} onClick={() => setConfirming(true)}>
                  {pending.length === 1 ? 'Create 1 task' : `Create ${pending.length} tasks`}
                </Button>
              </div>
            )}
            {confirming && (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2 text-[13px]" role="alertdialog" aria-label="Confirm tasks">
                <span className="flex-1 text-ink">
                  Create {pending.length === 1 ? 'this task' : `these ${pending.length} tasks`} on the record? Assignees are notified.
                </span>
                <Button size="sm" variant="secondary" disabled={creating} onClick={() => setConfirming(false)}>
                  Cancel
                </Button>
                <Button size="sm" loading={creating} disabled={creating} onClick={() => void createTasks()}>
                  Confirm
                </Button>
              </div>
            )}
            {createError && (
              <p className="mt-2 text-[13px] text-rose-700" role="alert">
                {createError}
              </p>
            )}
            {!canCreate && items.length > 0 && <p className="mt-2 text-xs text-muted">You don't have permission to create tasks.</p>}
          </div>
          <p className="text-[11px] text-subtle">AI suggestions can be wrong. Check names, dates and tasks before you confirm.</p>
        </div>
      )}
    </section>
  );
}

function ListCard({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="rounded-lg border border-line bg-white p-3">
      <p className="text-xs font-semibold tracking-wide text-subtle uppercase">{title}</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[13px] text-ink">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

/** Stage change only through the regular deal stage endpoint, after the user approves it. */
function StageSuggestion({ suggestion, onApplied }: { suggestion: Stage; onApplied: () => void }) {
  const [state, setState] = useState<'pending' | 'applying' | 'applied' | 'dismissed'>('pending');
  const [error, setError] = useState<string | null>(null);
  const [lostReason, setLostReason] = useState(suggestion.stage === 'LOST' ? suggestion.reason.slice(0, 500) : '');

  const approve = async () => {
    setState('applying');
    setError(null);
    try {
      await dealsApi.changeStage(suggestion.dealId, suggestion.stage, suggestion.stage === 'LOST' ? lostReason.trim() || undefined : undefined);
      setState('applied');
      onApplied();
      toast.success(`Deal moved to ${STAGE_LABEL[suggestion.stage]}`);
    } catch (e) {
      setError(errorMessage(e));
      setState('pending');
    }
  };

  if (state === 'dismissed') return null;
  return (
    <div className="rounded-lg border border-line bg-white p-3" aria-label="Suggested deal stage">
      <p className="text-xs font-semibold tracking-wide text-subtle uppercase">Suggested deal stage</p>
      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13px] font-medium text-ink">
        {STAGE_LABEL[suggestion.currentStage]} <ArrowRight className="h-3.5 w-3.5" aria-hidden /> {STAGE_LABEL[suggestion.stage]}
      </p>
      <p className="mt-1 text-[13px] text-muted">{suggestion.reason}</p>
      {state === 'applied' ? (
        <p className="mt-2 text-xs font-medium text-emerald-700">Stage updated.</p>
      ) : !suggestion.canApply ? (
        <p className="mt-2 text-xs text-muted">You can't make this stage change on this deal.</p>
      ) : (
        <>
          {suggestion.stage === 'LOST' && (
            <Input name="ai-lost-reason" className="mt-2" label="Lost reason" maxLength={500} value={lostReason} onChange={(e) => setLostReason(e.target.value)} />
          )}
          {error && (
            <p className="mt-2 text-[13px] text-rose-700" role="alert">
              {error}
            </p>
          )}
          <div className="mt-2 flex justify-end gap-2">
            <Button size="sm" variant="secondary" disabled={state === 'applying'} onClick={() => setState('dismissed')}>
              Dismiss
            </Button>
            <Button size="sm" loading={state === 'applying'} onClick={() => void approve()}>
              Approve stage change
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
