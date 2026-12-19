import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, Briefcase, Building2, Calendar, Factory, Mail, MapPin, Merge, Pencil, Phone, Plus, SearchX, Target, Trash2, UserRound } from 'lucide-react';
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
  StageBadge,
  Tabs,
} from '@/components/common';
import { AiSummaryCard } from '@/components/crm/ai/AiSummaryCard';
import { ActivityTimeline } from '@/components/crm/ActivityTimeline';
import { EngagementActions } from '@/components/crm/EngagementActions';
import { FilesPanel } from '@/components/crm/FilesPanel';
import { NotesPanel } from '@/components/crm/NotesPanel';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { activitiesApi, contactsApi } from '@/services/crm';
import { formatCurrency, formatDate, formatDateTime, fullName } from '@/utils/format';
import { EntityTasks } from '../leads/EntityTasks';
import { ContactFormModal } from './ContactFormModal';
import { MergeContactModal } from './MergeContactModal';

type Tab = 'activity' | 'notes' | 'files' | 'tasks';

export default function ContactDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, canOn, aiOn } = useAuth();
  const contact = useQuery(() => contactsApi.get(id), [id]);
  const [activityKey, setActivityKey] = useState(0);
  const activity = useQuery(() => activitiesApi.list({ contactId: id, limit: 50 }), [id, activityKey]);
  const [tab, setTab] = useState<Tab>('activity');
  const [editing, setEditing] = useState(false);
  const [merging, setMerging] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = () => {
    void contact.refetch();
    setActivityKey((k) => k + 1);
  };

  if (contact.loading && !contact.data) return <PageLoader />;
  if (contact.error || !contact.data) {
    const notFound = /not found/i.test(contact.error ?? '');
    return (
      <div className="card mt-6">
        {notFound ? (
          <EmptyState
            icon={<SearchX className="h-6 w-6" />}
            title="Contact not found"
            description="It may have been deleted, or you don't have access to it."
            action={
              <Link to="/contacts">
                <Button variant="secondary" icon={<ArrowLeft className="h-4 w-4" />}>
                  Back to contacts
                </Button>
              </Link>
            }
          />
        ) : (
          <ErrorState message={contact.error ?? 'Unknown error'} onRetry={contact.refetch} />
        )}
      </div>
    );
  }

  const c = contact.data;
  const name = `${c.firstName} ${c.lastName}`;
  const canUpdate = canOn('contacts:update', c.ownerId);
  const deals = c.deals ?? [];
  const leads = c.leads ?? [];
  const openValue = deals.filter((d) => d.stage !== 'WON' && d.stage !== 'LOST').reduce((s, d) => s + (d.baseValue ?? 0), 0);
  const wonValue = deals.filter((d) => d.stage === 'WON').reduce((s, d) => s + (d.baseValue ?? 0), 0);

  const remove = async () => {
    setBusy(true);
    try {
      await contactsApi.remove(c.id);
      toast.success('Contact deleted');
      navigate('/contacts', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
      setDeleting(false);
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        breadcrumbs={[{ label: 'Contacts', to: '/contacts' }, { label: name }]}
        title={
          <span className="flex items-center gap-3">
            <Avatar user={c} size="md" />
            {name}
          </span>
        }
        description={[c.jobTitle, c.company].filter(Boolean).join(' at ') || undefined}
        actions={
          <>
            <EngagementActions target={{ contactId: c.id }} email={c.email} name={name} onDone={reload} />
            {can('deals:create') && (
              <Button variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => navigate(`/deals?new=1&contactId=${c.id}`)}>
                New deal
              </Button>
            )}
            {canUpdate && (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {can('contacts:delete') && (
              <Button variant="secondary" icon={<Merge className="h-4 w-4" />} onClick={() => setMerging(true)}>
                Merge
              </Button>
            )}
            {can('contacts:delete') && (
              <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(true)}>
                Delete
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Deals', value: deals.length },
          { label: 'Open pipeline', value: formatCurrency(openValue) },
          { label: 'Won revenue', value: formatCurrency(wonValue) },
          { label: 'Customer since', value: formatDate(c.createdAt, 'MMM yyyy') },
        ].map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,380px)_1fr]">
        <div className="space-y-6">
          <Card title="Details">
            <DetailList
              items={[
                { label: 'Email', icon: <Mail />, value: c.email ? <a href={`mailto:${c.email}`} className="text-brand-700 hover:underline">{c.email}</a> : '—' },
                { label: 'Phone', icon: <Phone />, value: c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a> : '—' },
                { label: 'Company', icon: <Building2 />, value: c.companyId ? <Link to={`/companies/${c.companyId}`} className="text-brand-700 hover:underline">{c.company}</Link> : (c.company ?? '—') },
                { label: 'Industry', icon: <Factory />, value: c.industry ?? '—' },
                { label: 'Address', icon: <MapPin />, value: c.address ?? '—' },
                {
                  label: 'Owner',
                  icon: <UserRound />,
                  value: (
                    <span className="flex items-center gap-2">
                      <Avatar user={c.owner} size="xs" />
                      {fullName(c.owner, 'No owner')}
                    </span>
                  ),
                },
                { label: 'Created', icon: <Calendar />, value: `${formatDateTime(c.createdAt)}${c.createdBy ? ` by ${fullName(c.createdBy)}` : ''}` },
              ]}
            />
            {c.description && (
              <div className="mt-4 rounded-lg bg-slate-50 p-3">
                <p className="mb-1 text-xs font-semibold tracking-wide text-subtle uppercase">Description</p>
                <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink-2">{c.description}</p>
              </div>
            )}
          </Card>

          <Card title="Deals" subtitle={`${deals.length} associated`} bodyClassName="p-0">
            {deals.length ? (
              <ul className="divide-y divide-line">
                {deals.map((d) => (
                  <li key={d.id}>
                    <Link to={`/deals/${d.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                        <Briefcase className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">{d.title}</span>
                        <span className="text-xs text-muted tabular-nums">
                          {formatCurrency(d.value, d.currency)}
                          {d.expectedCloseDate && ` · closes ${formatDate(d.expectedCloseDate)}`}
                        </span>
                      </span>
                      <StageBadge stage={d.stage} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-5 py-6 text-center">
                <p className="text-[13px] text-muted">No deals with this contact yet.</p>
                {can('deals:create') && (
                  <Button size="sm" variant="subtle" className="mt-3" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => navigate(`/deals?new=1&contactId=${c.id}`)}>
                    Create deal
                  </Button>
                )}
              </div>
            )}
          </Card>

          <Card title="Leads" subtitle="Leads linked to or converted into this contact" bodyClassName="p-0">
            {leads.length ? (
              <ul className="divide-y divide-line">
                {leads.map((l) => (
                  <li key={l.id}>
                    <Link to={`/leads/${l.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                        <Target className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">
                          {l.firstName} {l.lastName}
                        </span>
                        <span className="text-xs text-muted">
                          {l.convertedAt ? `Converted ${formatDate(l.convertedAt)}` : `Created ${formatDate(l.createdAt)}`}
                        </span>
                      </span>
                      <LeadStatusBadge status={l.status} />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No leads linked to this contact.</p>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6">
          {aiOn('RECORD_SUMMARY') && <AiSummaryCard key={c.id} recordType="CONTACT" recordId={c.id} />}
          <Card
            title={
              <Tabs<Tab>
                value={tab}
                onChange={setTab}
                tabs={[
                  { value: 'activity', label: 'Activity', count: activity.data?.meta.total },
                  { value: 'notes', label: 'Notes', count: c._count?.notes },
                  { value: 'files', label: 'Files' },
                  { value: 'tasks', label: 'Tasks', count: c._count?.tasks },
                ]}
              />
            }
            className="min-w-0"
          >
            {tab === 'activity' && (
              <ActivityTimeline activities={activity.data?.items} loading={activity.loading} emptyText="Activity for this contact and its leads appears here." />
            )}
            {tab === 'notes' && <NotesPanel target={{ contactId: c.id }} onChange={reload} />}
            {tab === 'files' && <FilesPanel target={{ contactId: c.id }} onChange={reload} />}
            {tab === 'tasks' && (
              <EntityTasks filter={{ contactId: c.id }} defaults={{ contactId: c.id, linkedLabel: `Linked to contact ${name}` }} onChange={reload} />
            )}
          </Card>
        </div>
      </div>

      <ContactFormModal open={editing} contact={c} onClose={() => setEditing(false)} onSaved={reload} />
      {merging && <MergeContactModal contact={c} onClose={() => setMerging(false)} onMerged={reload} />}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={remove}
        loading={busy}
        title="Delete contact?"
        message={
          <>
            <strong>{name}</strong> moves to the recycle bin, where an admin can restore it for 30 days.
          </>
        }
        confirmLabel="Delete contact"
      />
    </div>
  );
}
