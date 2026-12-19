import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  Check,
  CircleUser,
  Contact as ContactIcon,
  Pencil,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Trophy,
  XCircle,
} from 'lucide-react';
import { AiDealHealthCard } from '@/components/crm/ai/AiDealHealth';
import { AiSummaryCard } from '@/components/crm/ai/AiSummaryCard';
import { ActivityTimeline } from '@/components/crm/ActivityTimeline';
import { EngagementActions } from '@/components/crm/EngagementActions';
import { FilesPanel } from '@/components/crm/FilesPanel';
import { NotesPanel } from '@/components/crm/NotesPanel';
import { TaskFormModal } from '@/components/crm/TaskFormModal';
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  DetailList,
  EmptyState,
  ErrorState,
  PageHeader,
  PriorityBadge,
  Skeleton,
  StageBadge,
  Tabs,
  TaskStatusBadge,
} from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage, httpStatus } from '@/services/api';
import { activitiesApi, dealsApi, tasksApi } from '@/services/crm';
import type { Deal, DealStage, Task } from '@/types';
import { cn } from '@/utils/cn';
import { STAGE_COLOR, STAGE_LABEL, formatCurrency, formatDate, formatDateTime, friendlyDue, fullName, timeAgo } from '@/utils/format';
import { DealFormModal } from './DealFormModal';
import { OPEN_STAGES, isClosedStage } from './dealUtils';
import { LostReasonModal } from './LostReasonModal';

type Tab = 'activity' | 'notes' | 'files' | 'tasks';

function StageStepper({
  deal,
  editable,
  busy,
  onChange,
}: {
  deal: Deal;
  editable: boolean;
  busy: boolean;
  onChange: (to: DealStage) => void;
}) {
  const closed = isClosedStage(deal.stage);
  const currentIdx = OPEN_STAGES.indexOf(deal.stage);
  return (
    <Card bodyClassName="p-4 sm:p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <ol className="flex flex-1 items-center gap-1.5" aria-label="Pipeline stage">
          {OPEN_STAGES.map((s, i) => {
            const reached = closed ? deal.stage === 'WON' || i <= 2 : i <= currentIdx;
            const isCurrent = s === deal.stage;
            return (
              <li key={s} className="min-w-0 flex-1">
                <button
                  type="button"
                  disabled={!editable || busy || isCurrent}
                  onClick={() => onChange(s)}
                  aria-current={isCurrent ? 'step' : undefined}
                  title={editable && !isCurrent ? `Move to ${STAGE_LABEL[s]}` : STAGE_LABEL[s]}
                  className={cn(
                    'group w-full text-left disabled:cursor-default',
                    editable && !isCurrent && 'cursor-pointer',
                  )}
                >
                  <span
                    className={cn(
                      'block h-2 rounded-full transition',
                      reached && !closed ? 'bg-brand-600' : reached && deal.stage === 'WON' ? 'bg-emerald-500' : 'bg-slate-200',
                      editable && !isCurrent && 'group-hover:bg-brand-300',
                    )}
                  />
                  <span
                    className={cn(
                      'mt-1.5 block truncate text-[11px] font-medium sm:text-xs',
                      isCurrent ? 'text-brand-700' : reached ? 'text-ink-2' : 'text-subtle',
                    )}
                  >
                    {STAGE_LABEL[s]}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {editable && (
          <div className="flex shrink-0 gap-2">
            {closed ? (
              <Button variant="secondary" size="sm" icon={<RotateCcw className="h-3.5 w-3.5" />} loading={busy} onClick={() => onChange('NEGOTIATION')}>
                Re-open
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700"
                  icon={<Trophy className="h-3.5 w-3.5" />}
                  disabled={busy}
                  onClick={() => onChange('WON')}
                >
                  Mark won
                </Button>
                <Button variant="secondary" size="sm" icon={<XCircle className="h-3.5 w-3.5 text-rose-500" />} disabled={busy} onClick={() => onChange('LOST')}>
                  Mark lost
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      {closed && (
        <p
          className={cn(
            'mt-3 rounded-lg px-3 py-2 text-[13px] font-medium',
            deal.stage === 'WON' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700',
          )}
        >
          {deal.stage === 'WON' ? '🎉 Deal won' : 'Deal lost'} {deal.closedAt && `on ${formatDate(deal.closedAt)}`}
          {deal.stage === 'LOST' && deal.lostReason && ` · ${deal.lostReason}`}
        </p>
      )}
    </Card>
  );
}

function StageHistory({ deal }: { deal: Deal }) {
  const history = deal.stageHistory ?? [];
  if (!history.length) return <EmptyState title="No stage changes yet" className="py-6" />;
  return (
    <ol className="space-y-4">
      {history.map((h, i) => (
        <li key={h.id} className="relative flex gap-3">
          {i < history.length - 1 && <span className="absolute top-6 bottom-[-16px] left-[5px] w-px bg-line" aria-hidden />}
          <span className="relative z-[1] mt-1.5 h-[11px] w-[11px] shrink-0 rounded-full ring-4 ring-white" style={{ backgroundColor: STAGE_COLOR[h.toStage] }} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-1.5 text-[13px] text-ink-2">
              {h.fromStage ? (
                <>
                  <span className="font-medium">{STAGE_LABEL[h.fromStage]}</span>
                  <ArrowRight className="h-3 w-3 text-subtle" />
                  <span className="font-semibold text-ink">{STAGE_LABEL[h.toStage]}</span>
                </>
              ) : (
                <>
                  Created in <span className="font-semibold text-ink">{STAGE_LABEL[h.toStage]}</span>
                </>
              )}
            </p>
            <p className="mt-0.5 text-xs text-subtle" title={formatDateTime(h.changedAt)}>
              {fullName(h.changedBy, 'System')} · {timeAgo(h.changedAt)} · {formatCurrency(h.value, deal.currency)}
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function DealTasks({ deal, editable }: { deal: Deal; editable: boolean }) {
  const { can, canOn } = useAuth();
  const tasks = useQuery(() => tasksApi.list({ dealId: deal.id, limit: 100, sortBy: 'dueAt', sortOrder: 'asc' }), [deal.id]);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);

  const complete = async (t: Task) => {
    tasks.setData((d) => d && { ...d, items: d.items.map((x) => (x.id === t.id ? { ...x, status: 'COMPLETED', isOverdue: false } : x)) });
    try {
      await tasksApi.complete(t.id);
      toast.success('Task completed');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      void tasks.refetch();
    }
  };
  const canEditTask = (t: Task) => canOn('tasks:update', t.assignedToId, t.createdById);

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-[13px] text-muted">Follow-ups linked to this deal</p>
        {can('tasks:create') && (editable || can('tasks:read:all')) && (
          <Button size="sm" variant="secondary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setFormOpen(true)}>
            Add task
          </Button>
        )}
      </div>
      {tasks.loading && !tasks.data ? (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-xl" />
          ))}
        </div>
      ) : tasks.error ? (
        <ErrorState message={tasks.error} onRetry={tasks.refetch} className="py-6" />
      ) : !tasks.data?.items.length ? (
        <EmptyState title="No tasks yet" description="Schedule a follow-up so this deal keeps moving." className="py-6" />
      ) : (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {tasks.data.items.map((t) => {
            const done = t.status === 'COMPLETED';
            return (
              <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                <button
                  disabled={done || t.status === 'CANCELLED' || !canEditTask(t)}
                  onClick={() => void complete(t)}
                  aria-label={done ? 'Completed' : `Complete ${t.title}`}
                  className={cn(
                    'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition',
                    done ? 'border-emerald-500 bg-emerald-500 text-white' : 'border-line-strong hover:border-emerald-500',
                  )}
                >
                  {done && <Check className="h-3 w-3" />}
                </button>
                <button
                  className="min-w-0 flex-1 text-left disabled:cursor-default"
                  disabled={!canEditTask(t)}
                  onClick={() => setEditing(t)}
                >
                  <p className={cn('truncate text-[13px] font-medium', done ? 'text-muted line-through' : 'text-ink')}>{t.title}</p>
                  <p className={cn('text-xs', t.isOverdue ? 'text-rose-600' : 'text-muted')}>
                    {friendlyDue(t.dueAt)} · {fullName(t.assignedTo)}
                  </p>
                </button>
                <span className="hidden sm:block">
                  <PriorityBadge priority={t.priority} />
                </span>
                <TaskStatusBadge status={t.status} overdue={t.isOverdue} />
              </li>
            );
          })}
        </ul>
      )}
      <TaskFormModal
        open={formOpen || Boolean(editing)}
        task={editing}
        defaults={{ dealId: deal.id, linkedLabel: `Linked to deal “${deal.title}”` }}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        onSaved={() => void tasks.refetch()}
      />
    </div>
  );
}

export default function DealDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, canOn, aiOn } = useAuth();
  const deal = useQuery(() => dealsApi.get(id), [id]);
  const [activityKey, setActivityKey] = useState(0);
  const activity = useQuery(() => activitiesApi.list({ dealId: id, limit: 50 }), [id, activityKey]);
  const [tab, setTab] = useState<Tab>('activity');
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [lostOpen, setLostOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  if (deal.error && !deal.data) {
    return (
      <Card className="mt-6">
        {deal.error.toLowerCase().includes('not found') ? (
          <EmptyState
            icon={<Briefcase className="h-6 w-6" />}
            title="Deal not found"
            description="It may have been deleted, or you don't have access to it."
            action={
              <Link to="/deals">
                <Button variant="secondary">Back to deals</Button>
              </Link>
            }
          />
        ) : (
          <ErrorState message={deal.error} onRetry={deal.refetch} />
        )}
      </Card>
    );
  }

  if (!deal.data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="grid gap-6 lg:grid-cols-3">
          <Skeleton className="h-72 rounded-2xl lg:col-span-2" />
          <Skeleton className="h-72 rounded-2xl" />
        </div>
      </div>
    );
  }

  const d = deal.data;
  const editable = canOn('deals:update', d.ownerId);

  const changeStage = async (to: DealStage, lostReason?: string) => {
    setBusy(true);
    try {
      await dealsApi.changeStage(d.id, to, lostReason);
      toast.success(to === 'WON' ? 'Deal marked as won 🎉' : `Moved to ${STAGE_LABEL[to]}`);
      await deal.refetch();
      setActivityKey((k) => k + 1);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await dealsApi.remove(d.id);
      toast.success('Deal deleted');
      navigate('/deals', { replace: true });
    } catch (e) {
      toast.error(httpStatus(e) === 403 ? 'Only admins can delete deals' : errorMessage(e));
      setBusy(false);
      setDeleteOpen(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        breadcrumbs={[{ label: 'Deals', to: '/deals' }, { label: d.title }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {d.title}
            <StageBadge stage={d.stage} />
          </span>
        }
        description={
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="text-lg font-semibold text-ink tabular-nums">{formatCurrency(d.value, d.currency)}</span>
            <span className="flex items-center gap-1.5">
              <Avatar user={d.owner} size="xs" /> {fullName(d.owner)}
            </span>
          </span>
        }
        actions={
          <>
            <EngagementActions target={{ dealId: d.id }} name={d.title} onDone={() => setActivityKey((k) => k + 1)} />
            {editable && (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditOpen(true)}>
                Edit
              </Button>
            )}
            {can('deals:delete') && (
              <Button variant="secondary" className="text-rose-600 hover:text-rose-700" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleteOpen(true)}>
                Delete
              </Button>
            )}
          </>
        }
      />

      <div className="space-y-6">
        <StageStepper deal={d} editable={editable} busy={busy} onChange={(to) => (to === 'LOST' ? setLostOpen(true) : void changeStage(to))} />

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {aiOn('DEAL_HEALTH') && <AiDealHealthCard key={`health-${d.id}`} dealId={d.id} />}
            {aiOn('RECORD_SUMMARY') && <AiSummaryCard key={d.id} recordType="DEAL" recordId={d.id} />}
            <Card bodyClassName="p-0">
              <div className="border-b border-line px-5 py-3">
                <Tabs<Tab>
                  value={tab}
                  onChange={setTab}
                  className="w-fit"
                  tabs={[
                    { value: 'activity', label: 'Activity' },
                    { value: 'notes', label: 'Notes', count: d._count?.notes },
                    { value: 'files', label: 'Files' },
                    { value: 'tasks', label: 'Tasks', count: d._count?.tasks },
                  ]}
                />
              </div>
              <div className="p-5">
                {tab === 'activity' && (
                  activity.error ? (
                    <ErrorState message={activity.error} onRetry={activity.refetch} className="py-6" />
                  ) : (
                    <ActivityTimeline activities={activity.data?.items} loading={activity.loading} linkEntities={false} emptyText="Changes to this deal will show up here." />
                  )
                )}
                {tab === 'notes' && <NotesPanel target={{ dealId: d.id }} onChange={() => setActivityKey((k) => k + 1)} />}
                {tab === 'files' && <FilesPanel target={{ dealId: d.id }} onChange={() => setActivityKey((k) => k + 1)} />}
                {tab === 'tasks' && <DealTasks deal={d} editable={editable} />}
              </div>
            </Card>
          </div>

          <div className="space-y-6">
            <Card title="Details">
              <DetailList
                items={[
                  {
                    label: 'Contact',
                    icon: <ContactIcon />,
                    value: d.contact ? (
                      <Link to={`/contacts/${d.contact.id}`} className="text-brand-700 hover:underline">
                        {d.contact.firstName} {d.contact.lastName}
                        {d.contact.company && <span className="text-muted"> · {d.contact.company}</span>}
                      </Link>
                    ) : (
                      '—'
                    ),
                  },
                  {
                    label: 'Source lead',
                    icon: <Target />,
                    value: d.lead ? (
                      <Link to={`/leads/${d.lead.id}`} className="text-brand-700 hover:underline">
                        {d.lead.firstName} {d.lead.lastName}
                      </Link>
                    ) : (
                      '—'
                    ),
                  },
                  { label: 'Expected close', icon: <CalendarDays />, value: formatDate(d.expectedCloseDate) },
                  { label: 'Closed', icon: <CalendarCheck />, value: d.closedAt ? formatDate(d.closedAt) : '—' },
                  ...(d.stage === 'LOST' ? [{ label: 'Lost reason', icon: <XCircle />, value: d.lostReason ?? '—' }] : []),
                  { label: 'Owner', icon: <CircleUser />, value: fullName(d.owner) },
                  { label: 'Created by', icon: <CircleUser />, value: `${fullName(d.createdBy, '—')} · ${formatDate(d.createdAt)}` },
                ]}
              />
              {d.description && (
                <div className="mt-4 border-t border-line pt-4">
                  <p className="mb-1 text-xs font-medium tracking-wide text-muted uppercase">Description</p>
                  <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink-2">{d.description}</p>
                </div>
              )}
            </Card>
            <Card title="Stage history" subtitle="Every move through the pipeline">
              <StageHistory deal={d} />
            </Card>
          </div>
        </div>
      </div>

      <DealFormModal
        open={editOpen}
        deal={d}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          void deal.refetch();
          setActivityKey((k) => k + 1);
        }}
      />
      <LostReasonModal
        open={lostOpen}
        dealTitle={d.title}
        loading={busy}
        onCancel={() => setLostOpen(false)}
        onConfirm={(reason) => {
          setLostOpen(false);
          void changeStage('LOST', reason);
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={remove}
        loading={busy}
        title="Delete this deal?"
        message={
          <>
            <strong>{d.title}</strong> moves to the recycle bin, where an admin can restore it for 30 days.
          </>
        }
        confirmLabel="Delete deal"
      />
    </div>
  );
}
