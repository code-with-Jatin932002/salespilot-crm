import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  CheckSquare,
  Contact,
  Handshake,
  History,
  Lightbulb,
  Lock,
  MessageSquarePlus,
  MessageSquareText,
  RefreshCw,
  SendHorizontal,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { Button, ConfirmDialog, ErrorState, Skeleton } from '@/components/common';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { aiApi } from '@/services/crm';
import type { AskMessage, AskSource } from '@/types';
import { cn } from '@/utils/cn';
import { formatDateTime, timeAgo } from '@/utils/format';

/**
 * The Ask Your CRM chat, shared by the full page (/ask) and the floating
 * chat panel. Read-only: answers come from the server with validated record
 * links; suggestions are shown apart from facts.
 */

const MAX_CHARS = 1000;
const EXAMPLES = [
  'How many leads do I have?',
  'Show my hot leads.',
  'Which leads have not received follow-ups?',
  'Which deals are at risk?',
  'What is our total open pipeline value?',
  'Which deals are expected to close this month?',
  'Which tasks are overdue?',
  'Summarize my recent sales activities.',
  'Which deals need my attention today?',
];
const COMPACT_EXAMPLES = ['Which tasks are overdue?', 'Which deals are at risk?', 'What is our total open pipeline value?', 'Show my hot leads.'];

const SOURCE_ICON = { LEAD: Target, CONTACT: Contact, DEAL: Handshake, TASK: CheckSquare } as const;
const PATH = { LEAD: '/leads', CONTACT: '/contacts', DEAL: '/deals' } as const;

function sourceHref(s: AskSource) {
  if (s.type !== 'TASK') return `${PATH[s.type]}/${s.id}`;
  return s.related ? `${PATH[s.related.type]}/${s.related.id}` : '/tasks';
}

interface Failed {
  question: string;
  message: string;
}

export function AskCrmChat({
  compact = false,
  headerExtra,
  onNavigate,
  autoFocus = false,
}: {
  /** Floating panel layout: history opens over the chat instead of beside it. */
  compact?: boolean;
  /** Extra toolbar buttons (the panel's "open full page" and close). */
  headerExtra?: React.ReactNode;
  /** Called when a source link is followed. */
  onNavigate?: () => void;
  autoFocus?: boolean;
}) {
  const list = useQuery(() => aiApi.askConversations(), []);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AskMessage[]>([]);
  const [loadingConv, setLoadingConv] = useState(false);
  const [convError, setConvError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState<Failed | null>(null);
  const [input, setInput] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const inFlight = useRef<AbortController | null>(null);
  const bottom = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => () => inFlight.current?.abort(), []);
  useEffect(() => {
    bottom.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
  }, [messages.length, pending, failed]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const open = async (id: string) => {
    inFlight.current?.abort();
    setHistoryOpen(false);
    setActiveId(id);
    setFailed(null);
    setPending(null);
    setConvError(null);
    setLoadingConv(true);
    try {
      setMessages((await aiApi.askConversation(id)).messages);
    } catch (e) {
      setMessages([]);
      setConvError(errorMessage(e, 'Could not open this conversation'));
    } finally {
      setLoadingConv(false);
    }
  };

  const newChat = () => {
    inFlight.current?.abort();
    setActiveId(null);
    setMessages([]);
    setFailed(null);
    setPending(null);
    setConvError(null);
    setHistoryOpen(false);
  };

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || inFlight.current) return;
    const ac = new AbortController();
    inFlight.current = ac;
    setFailed(null);
    setPending(question);
    setInput('');
    try {
      const r = await aiApi.ask(question, activeId, ac.signal);
      setMessages((m) => [...m, r.userMessage, r.message]);
      if (!activeId) setActiveId(r.conversationId);
      void list.refetch();
    } catch (e) {
      if (ac.signal.aborted) return;
      setFailed({ question, message: errorMessage(e, 'The assistant could not answer. Please try again.') });
    } finally {
      if (inFlight.current === ac) inFlight.current = null;
      setPending(null);
    }
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      await aiApi.deleteAskConversation(toDelete);
      toast.success('Conversation deleted');
      if (toDelete === activeId) newChat();
      await list.refetch();
      setToDelete(null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  const busy = pending !== null;
  const empty = !loadingConv && !convError && messages.length === 0 && !busy && !failed;
  const conversations = list.data?.items ?? [];

  const historyPanel = (
    <aside className={cn('flex min-h-0 flex-col overflow-hidden bg-white', !compact && 'card')} aria-label="Conversation history">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="text-sm font-semibold text-ink">History</span>
        <button
          type="button"
          className={cn('rounded-md p-1 text-muted hover:bg-slate-100', !compact && 'lg:hidden')}
          onClick={() => setHistoryOpen(false)}
          aria-label="Close history"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {list.loading && !list.data ? (
          <div className="space-y-2 p-2">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-4/5" />
          </div>
        ) : list.error && !list.data ? (
          <ErrorState message={list.error} onRetry={() => void list.refetch()} />
        ) : conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-[13px] text-muted">No conversations yet.</p>
        ) : (
          <ul className="space-y-0.5">
            {conversations.map((c) => (
              <li key={c.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => void open(c.id)}
                  aria-current={c.id === activeId ? 'true' : undefined}
                  className={cn('min-w-0 flex-1 rounded-lg px-2.5 py-2 text-left transition hover:bg-slate-50', c.id === activeId && 'bg-brand-50 text-brand-800 hover:bg-brand-50')}
                >
                  <span className="block truncate text-[13px] font-medium">{c.title}</span>
                  <span className="block text-[11px] text-subtle" title={formatDateTime(c.updatedAt)}>
                    {timeAgo(c.updatedAt)}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setToDelete(c.id)}
                  aria-label={`Delete conversation: ${c.title}`}
                  className="rounded-md p-1.5 text-subtle opacity-100 hover:bg-rose-50 hover:text-rose-600 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {list.data && (
        <p className="border-t border-line px-4 py-2 text-[11px] text-subtle">
          Only you can see your conversations. The latest {list.data.limits.maxConversations} are kept for up to {list.data.limits.retentionDays} days.
        </p>
      )}
    </aside>
  );

  const toolbar = (
    <div className="flex items-center gap-1">
      <Button
        size="sm"
        variant="secondary"
        className={cn(!compact && 'lg:hidden')}
        icon={<History className="h-4 w-4" />}
        onClick={() => setHistoryOpen((v) => !v)}
        aria-label="History"
      >
        {!compact && 'History'}
      </Button>
      <Button size="sm" variant="secondary" icon={<MessageSquarePlus className="h-4 w-4" />} onClick={newChat} disabled={busy && !activeId} aria-label="New chat">
        {!compact && 'New chat'}
      </Button>
      {headerExtra}
    </div>
  );

  const chat = (
    <section className={cn('relative flex min-h-0 flex-1 flex-col overflow-hidden', !compact && 'card min-h-[60vh] lg:min-h-0')} aria-label="Chat">
      {!compact && <div className="flex justify-end border-b border-line px-4 py-2">{toolbar}</div>}
      <div className={cn('min-h-0 flex-1 space-y-4 overflow-y-auto', compact ? 'p-3' : 'p-4 sm:p-5')} aria-live="polite">
        {loadingConv && (
          <div className="space-y-3" aria-label="Loading conversation">
            <Skeleton className="ml-auto h-10 w-2/3" />
            <Skeleton className="h-24 w-4/5" />
          </div>
        )}
        {convError && <ErrorState message={convError} onRetry={activeId ? () => void open(activeId) : undefined} />}

        {empty && (
          <div className={cn('flex flex-col items-center text-center', compact ? 'py-3' : 'py-6')}>
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <MessageSquareText className="h-6 w-6" />
            </div>
            <h3 className="text-[15px] font-semibold text-ink">What would you like to know?</h3>
            <p className="mt-1 max-w-md text-[13px] text-muted">
              Answers use only the CRM records you have access to, with links to them. Totals are calculated by the CRM. It can't create, edit or delete anything.
            </p>
            <div className="mt-4 flex max-w-2xl flex-wrap justify-center gap-2">
              {(compact ? COMPACT_EXAMPLES : EXAMPLES).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void send(q)}
                  className="rounded-full border border-line bg-white px-3 py-1.5 text-[13px] text-ink-2 transition hover:border-brand-300 hover:bg-brand-50"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((m) => (m.role === 'USER' ? <UserBubble key={m.id} text={m.content} /> : <AssistantBubble key={m.id} message={m} onNavigate={onNavigate} />))}

        {pending && (
          <>
            <UserBubble text={pending} />
            <div className="flex items-center gap-2 text-[13px] text-muted" role="status">
              <span className="flex gap-1" aria-hidden>
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.2s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400 [animation-delay:-0.1s]" />
                <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-brand-400" />
              </span>
              Looking through your CRM…
            </div>
          </>
        )}

        {failed && (
          <>
            <UserBubble text={failed.question} />
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-[13px] text-rose-800" role="alert">
              <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
              <span className="flex-1">{failed.message}</span>
              <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void send(failed.question)}>
                Retry
              </Button>
            </div>
          </>
        )}
        <div ref={bottom} />
      </div>

      <form
        className={cn('border-t border-line', compact ? 'p-2.5' : 'p-3 sm:p-4')}
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <div className="flex items-end gap-2">
          <label htmlFor={compact ? 'ask-input-panel' : 'ask-input'} className="sr-only">
            Ask a question about your CRM
          </label>
          <textarea
            id={compact ? 'ask-input-panel' : 'ask-input'}
            ref={inputRef}
            rows={compact ? 1 : 2}
            maxLength={MAX_CHARS}
            value={input}
            disabled={busy || loadingConv}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send(input);
              }
            }}
            placeholder="Ask about your leads, deals, tasks or activity…"
            className="input min-h-[44px] flex-1 resize-none"
          />
          <Button type="submit" icon={<SendHorizontal className="h-4 w-4" />} loading={busy} disabled={!input.trim() || busy || loadingConv} aria-label="Send">
            {!compact && <span className="hidden sm:inline">Send</span>}
          </Button>
        </div>
        <div className="mt-1.5 flex justify-between gap-2 text-[11px] text-subtle">
          <span>{compact ? 'AI answers can be wrong; check the linked records.' : 'Enter to send · Shift+Enter for a new line · AI answers can be wrong; check the linked records.'}</span>
          <span className={cn('tabular-nums', input.length > MAX_CHARS * 0.9 && 'text-amber-700')}>
            {input.length}/{MAX_CHARS}
          </span>
        </div>
      </form>

      {compact && historyOpen && <div className="absolute inset-0 z-10 flex flex-col">{historyPanel}</div>}
    </section>
  );

  const confirm = (
    <ConfirmDialog
      open={toDelete !== null}
      onClose={() => setToDelete(null)}
      onConfirm={() => void confirmDelete()}
      title="Delete conversation?"
      message="This removes the conversation and its messages. Your CRM records are not affected."
      confirmLabel="Delete"
      loading={deleting}
    />
  );

  if (compact) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between gap-2 border-b border-line bg-white px-3 py-2.5">
          <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-ink">
            <MessageSquareText className="h-4 w-4 shrink-0 text-brand-600" aria-hidden />
            <span className="truncate">Ask Your CRM</span>
          </span>
          {toolbar}
        </div>
        {chat}
        {confirm}
      </div>
    );
  }

  return (
    <>
      <div className="grid gap-4 lg:h-[calc(100vh-15rem)] lg:min-h-[480px] lg:grid-cols-[260px_1fr]">
        <div className="hidden min-h-0 lg:flex lg:flex-col">{historyPanel}</div>
        {historyOpen && (
          <div className="fixed inset-0 z-40 flex bg-slate-900/30 p-3 lg:hidden" onClick={() => setHistoryOpen(false)}>
            <div className="flex max-h-full w-full max-w-sm flex-col" onClick={(e) => e.stopPropagation()}>
              {historyPanel}
            </div>
          </div>
        )}
        {chat}
      </div>
      {confirm}
    </>
  );
}

function UserBubble({ text }: { text: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl rounded-br-md bg-brand-600 px-3.5 py-2 text-[13px] whitespace-pre-wrap text-white sm:max-w-[75%]">{text}</div>
    </div>
  );
}

function AssistantBubble({ message: m, onNavigate }: { message: AskMessage; onNavigate?: () => void }) {
  return (
    <div className="flex justify-start">
      <div className="max-w-[95%] space-y-3 rounded-2xl rounded-bl-md border border-line bg-white px-4 py-3 shadow-sm sm:max-w-[85%]">
        {m.readOnlyNotice && (
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-ink-2">
            <Lock className="h-3 w-3" /> Read-only assistant
          </span>
        )}
        <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink">{m.content}</p>

        {m.insufficientData && (
          <p className="flex items-start gap-1.5 text-[12px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            The CRM data available to you may not be enough to fully answer this.
          </p>
        )}
        {m.unverifiedFigures.length > 0 && (
          <p className="flex items-start gap-1.5 text-[12px] text-amber-800">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            Check these figures; they don't appear in your CRM data: {m.unverifiedFigures.join(', ')}
          </p>
        )}

        {m.sources.length > 0 && (
          <div>
            <h4 className="text-[11px] font-semibold tracking-wide text-subtle uppercase">Sources</h4>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {m.sources.map((s) => {
                const Icon = SOURCE_ICON[s.type];
                return (
                  <li key={`${s.type}:${s.id}`}>
                    <Link
                      to={sourceHref(s)}
                      onClick={onNavigate}
                      className="inline-flex max-w-[16rem] items-center gap-1 rounded-md border border-line bg-slate-50 px-2 py-1 text-[12px] text-ink-2 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      <span className="sr-only">{s.type.toLowerCase()}: </span>
                      <span className="truncate">{s.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}

        {m.suggestions.length > 0 && (
          <div className="rounded-lg bg-brand-50/60 px-3 py-2">
            <h4 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-subtle uppercase">
              <Lightbulb className="h-3.5 w-3.5" /> AI suggestions (not CRM data)
            </h4>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px] text-ink">
              {m.suggestions.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
