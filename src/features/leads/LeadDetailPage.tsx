import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowLeft,
  ArrowRightLeft,
  Briefcase,
  Building2,
  Calendar,
  DollarSign,
  Factory,
  Mail,
  Megaphone,
  Pencil,
  Phone,
  SearchX,
  Trash2,
  UserCheck,
  UserRound,
} from 'lucide-react';
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  DetailList,
  EmptyState,
  ErrorState,
  LeadStatusBadge,
  PageHeader,
  PageLoader,
  PriorityBadge,
  StageBadge,
  Tabs,
} from '@/components/common';
import { AiLeadScoreCard } from '@/components/crm/ai/AiLeadScore';
import { AiSummaryCard } from '@/components/crm/ai/AiSummaryCard';
import { ActivityTimeline } from '@/components/crm/ActivityTimeline';
import { EngagementActions } from '@/components/crm/EngagementActions';
import { FilesPanel } from '@/components/crm/FilesPanel';
import { NotesPanel } from '@/components/crm/NotesPanel';
import { FilterSelect } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { activitiesApi, leadsApi } from '@/services/crm';
import type { LeadStatus } from '@/types';
import { LEAD_STATUSES, LEAD_STATUS_LABEL, formatCurrency, formatDate, formatDateTime, fullName, sourceLabel } from '@/utils/format';
import { ConvertLeadModal } from './ConvertLeadModal';
import { EntityTasks } from './EntityTasks';
import { LeadFormModal } from './LeadFormModal';

type Tab = 'activity' | 'notes' | 'files' | 'tasks';

export default function LeadDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, canOn, aiOn } = useAuth();
  const lead = useQuery(() => leadsApi.get(id), [id]);
  const [activityKey, setActivityKey] = useState(0);
  const activity = useQuery(() => activitiesApi.list({ leadId: id, limit: 50 }), [id, activityKey]);
  const [tab, setTab] = useState<Tab>('activity');
  const [editing, setEditing] = useState(false);
  const [converting, setConverting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = () => {
    void lead.refetch();
    setActivityKey((k) => k + 1);
  };

  if (lead.loading && !lead.data) return <PageLoader />;
  if (lead.error || !lead.data) {
    const notFound = /not found/i.test(lead.error ?? '');
    return (
      <div className="card mt-6">
        {notFound ? (
          <EmptyState
            icon={<SearchX className="h-6 w-6" />}
            title="Lead not found"
            description="It may have been deleted, or it isn't assigned to you."
            action={
              <Link to="/leads">
                <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />}>
                  Back to leads
                </Button>
              </Link>
            }
          />
        ) : (
          <ErrorState message={lead.error ?? 'Unknown error'} onRetry={lead.refetch} />
        )}
      </div>
    );
  }

  const l = lead.data;
  const name = `${l.firstName} ${l.lastName}`;
  const canUpdate = canOn('leads:update', l.assignedToId);
  const converted = l.status === 'CONVERTED';

  const changeStatus = async (status: string) => {
    if (!status || status === l.status) return;
    setBusy(true);
    try {
      const updated = await leadsApi.update(l.id, { status });
      lead.setData((prev) => (prev ? { ...prev, ...updated, deals: prev.deals, _count: prev._count } : prev));
      setActivityKey((k) => k + 1);
      toast.success(`Status changed to ${LEAD_STATUS_LABEL[status as LeadStatus]}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      await leadsApi.remove(l.id);
      toast.success('Lead deleted');
      navigate('/leads', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        breadcrumbs={[{ label: 'Leads', to: '/leads' }, { label: name }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            <Avatar user={l} size="md" />
            {name}
            <LeadStatusBadge status={l.status} />
            <PriorityBadge priority={l.priority} />
          </span>
        }
        description={[l.jobTitle, l.company].filter(Boolean).join(' at ') || undefined}
        actions={
          <>
            <EngagementActions target={{ leadId: l.id }} email={l.email} name={name} onDone={reload} />
            {canUpdate && (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {l.status === 'QUALIFIED' && can('leads:convert') && canUpdate && (
              <Button icon={<ArrowRightLeft className="h-4 w-4" />} onClick={() => setConverting(true)}>
                Convert
              </Button>
            )}
            {can('leads:delete') && (
              <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(true)}>
                Delete
              </Button>
            )}
          </>
        }
      />

      {converted && l.contact && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 sm:flex-row sm:items-center">
          <UserCheck className="h-5 w-5 shrink-0 text-emerald-600" />
          <p className="flex-1 text-[13px] text-emerald-900">
            Converted on <strong>{formatDate(l.convertedAt)}</strong>. This lead's history is preserved and linked to the contact.
          </p>
          <Link to={`/contacts/${l.contact.id}`}>
            <Button size="sm" variant="secondary">
              View contact {l.contact.firstName} {l.contact.lastName}
            </Button>
          </Link>
        </div>
      )}
      {l.status === 'QUALIFIED' && can('leads:convert') && canUpdate && (
        <div className="mb-6 flex flex-col gap-3 rounded-xl border border-violet-200 bg-violet-50/60 px-4 py-3 sm:flex-row sm:items-center">
          <ArrowRightLeft className="h-5 w-5 shrink-0 text-violet-600" />
          <p className="flex-1 text-[13px] text-violet-900">This lead is qualified. Convert it to a contact and open a deal in one step.</p>
          <Button size="sm" onClick={() => setConverting(true)}>
            Convert lead
          </Button>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,380px)_1fr]">
        <div className="space-y-6">
          <Card title="Lead status" subtitle={converted ? 'Converted leads keep their final status.' : 'Move this lead through qualification.'}>
            <FilterSelect
              aria-label="Lead status"
              value={converted ? '' : l.status}
              onChange={(v) => void changeStatus(v)}
              placeholder={converted ? 'Converted' : 'Select status'}
              options={converted ? [] : LEAD_STATUSES.filter((s) => s !== 'CONVERTED').map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }))}
              disabled={!canUpdate || converted || busy}
            />
          </Card>

          <Card title="Details">
            <DetailList
              items={[
                { label: 'Email', icon: <Mail />, value: l.email ? <a href={`mailto:${l.email}`} className="text-brand-700 hover:underline">{l.email}</a> : '—' },
                { label: 'Phone', icon: <Phone />, value: l.phone ? <a href={`tel:${l.phone}`} className="hover:underline">{l.phone}</a> : '—' },
                { label: 'Company', icon: <Building2 />, value: l.company ?? '—' },
                { label: 'Industry', icon: <Factory />, value: l.industry ?? '—' },
                { label: 'Source', icon: <Megaphone />, value: sourceLabel(l.source) },
                { label: 'Budget', icon: <DollarSign />, value: formatCurrency(l.budget) },
                {
                  label: 'Owner',
                  icon: <UserRound />,
                  value: (
                    <span className="flex items-center gap-2">
                      <Avatar user={l.assignedTo} size="xs" />
                      {fullName(l.assignedTo)}
                    </span>
                  ),
                },
                { label: 'Created', icon: <Calendar />, value: `${formatDateTime(l.createdAt)}${l.createdBy ? ` by ${fullName(l.createdBy)}` : ''}` },
              ]}
            />
            {l.requirements && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3">
                <p className="mb-1 text-xs font-semibold tracking-wide text-subtle uppercase">Requirements</p>
                <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink-2">{l.requirements}</p>
              </div>
            )}
          </Card>

          <Card title="Related deals" subtitle={`${l.deals?.length ?? 0} linked`} bodyClassName="p-0">
            {l.deals?.length ? (
              <ul className="divide-y divide-line">
                {l.deals.map((d) => (
                  <li key={d.id}>
                    <Link to={`/deals/${d.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                        <Briefcase className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">{d.title}</span>
                        <span className="text-xs text-muted tabular-nums">{formatCurrency(d.value, d.currency)}</span>
                      </span>
                      <StageBadge stage={d.stage} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No deals linked to this lead yet.</p>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {aiOn('LEAD_SCORING') && <AiLeadScoreCard key={`score-${l.id}`} leadId={l.id} />}
          {aiOn('RECORD_SUMMARY') && <AiSummaryCard key={l.id} recordType="LEAD" recordId={l.id} />}
          <Card
            title={
              <Tabs<Tab>
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'activity', label: 'Activity', count: activity.data?.meta.total },
                  { value: 'notes', label: 'Notes', count: l._count?.notes },
                  { value: 'files', label: 'Files' },
                  { value: 'tasks', label: 'Tasks', count: l._count?.tasks },
                ]}
              />
            }
            className="min-w-0"
          >
            {tab === 'activity' && (
              <ActivityTimeline activities={activity.data?.items} loading={activity.loading} emptyText="Changes to this lead will appear here." />
            )}
            {tab === 'notes' && <NotesPanel target={{ leadId: l.id }} onChange={reload} />}
            {tab === 'files' && <FilesPanel target={{ leadId: l.id }} onChange={reload} />}
            {tab === 'tasks' && <EntityTasks filter={{ leadId: l.id }} defaults={{ leadId: l.id, linkedLabel: `Linked to lead ${name}` }} onChange={reload} />}
          </Card>
        </div>
      </div>

      <LeadFormModal open={editing} lead={l} onClose={() => setEditing(false)} onSaved={reload} />
      <ConvertLeadModal open={converting} lead={l} onClose={() => setConverting(false)} />
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={remove}
        loading={busy}
        title="Delete lead?"
        message={
          <>
            <strong>{name}</strong> moves to the recycle bin, where an admin can restore it for 30 days.
          </>
        }
        confirmLabel="Delete lead"
      />
    </div>
  );
}
