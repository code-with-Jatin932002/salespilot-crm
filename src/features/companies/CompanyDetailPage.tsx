import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Briefcase, Factory, Globe, Mail, MapPin, Pencil, Phone, SearchX, Trash2, UserRound } from 'lucide-react';
import { Avatar, Button, Card, ConfirmDialog, DetailList, EmptyState, ErrorState, PageHeader, PageLoader, StageBadge } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { companiesApi } from '@/services/crm';
import { formatCurrency, formatDate, fullName } from '@/utils/format';
import { CompanyFormModal } from './CompanyFormModal';

/** Only http(s) links are clickable: the value is free text. */
const websiteUrl = (w: string) => (/^https?:\/\//i.test(w) ? w : `https://${w}`);

export default function CompanyDetailPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { can, canOn } = useAuth();
  const q = useQuery(() => companiesApi.get(id), [id]);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  if (q.loading && !q.data) return <PageLoader />;
  if (q.error || !q.data) {
    return (
      <div className="card mt-6">
        {/not found/i.test(q.error ?? '') ? (
          <EmptyState
            icon={<SearchX className="h-6 w-6" />}
            title="Company not found"
            description="It may have been deleted, or you don't have access to it."
            action={
              <Link to="/companies">
                <Button variant="secondary">Back to companies</Button>
              </Link>
            }
          />
        ) : (
          <ErrorState message={q.error ?? 'Unknown error'} onRetry={q.refetch} />
        )}
      </div>
    );
  }
  const c = q.data;
  const contacts = c.contacts ?? [];
  const deals = c.deals ?? [];
  const sum = (stages: (s: string) => boolean) => deals.filter((d) => stages(d.stage)).reduce((a, d) => a + (d.baseValue ?? 0), 0);

  const remove = async () => {
    setBusy(true);
    try {
      await companiesApi.remove(c.id);
      toast.success('Company moved to the recycle bin');
      navigate('/companies', { replace: true });
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
      setDeleting(false);
      setBusy(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <PageHeader
        breadcrumbs={[{ label: 'Companies', to: '/companies' }, { label: c.name }]}
        title={c.name}
        description={c.industry ?? undefined}
        actions={
          <>
            {canOn('companies:update', c.ownerId) && (
              <Button variant="secondary" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
            {can('companies:delete') && (
              <Button variant="ghost" className="text-rose-600 hover:bg-rose-50 hover:text-rose-700" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(true)}>
                Delete
              </Button>
            )}
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Contacts', value: contacts.length },
          { label: 'Deals', value: deals.length },
          { label: 'Open pipeline', value: formatCurrency(sum((s) => s !== 'WON' && s !== 'LOST')) },
          { label: 'Won revenue', value: formatCurrency(sum((s) => s === 'WON')) },
        ].map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs font-medium text-muted">{s.label}</p>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">{s.value}</p>
          </div>
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,380px)_1fr]">
        <Card title="Details" className="self-start">
          <DetailList
            items={[
              { label: 'Website', icon: <Globe />, value: c.website ? <a href={websiteUrl(c.website)} target="_blank" rel="noopener noreferrer" className="text-brand-700 hover:underline">{c.website}</a> : '—' },
              { label: 'Email', icon: <Mail />, value: c.email ? <a href={`mailto:${c.email}`} className="text-brand-700 hover:underline">{c.email}</a> : '—' },
              { label: 'Phone', icon: <Phone />, value: c.phone ? <a href={`tel:${c.phone}`} className="hover:underline">{c.phone}</a> : '—' },
              { label: 'Industry', icon: <Factory />, value: c.industry ?? '—' },
              { label: 'Address', icon: <MapPin />, value: c.address ?? '—' },
              { label: 'Owner', icon: <UserRound />, value: fullName(c.owner, 'No owner') },
            ]}
          />
          {c.description && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-[13px] leading-relaxed whitespace-pre-wrap text-ink-2">{c.description}</p>}
        </Card>
        <div className="space-y-6">
          <Card title="Contacts" subtitle={`${contacts.length} at this company`} bodyClassName="p-0">
            {contacts.length ? (
              <ul className="divide-y divide-line">
                {contacts.map((p) => (
                  <li key={p.id}>
                    <Link to={`/contacts/${p.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                      <Avatar user={p} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium text-ink">{fullName(p)}</span>
                        <span className="block truncate text-xs text-muted">{[p.jobTitle, p.email ?? p.phone].filter(Boolean).join(' · ') || '—'}</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-6 text-center text-[13px] text-muted">No contacts yet. Set this company on a contact to link them.</p>
            )}
          </Card>
          <Card title="Deals" subtitle="Through this company's contacts" bodyClassName="p-0">
            {deals.length ? (
              <ul className="divide-y divide-line">
                {deals.map((d) => (
                  <li key={d.id}>
                    <Link to={`/deals/${d.id}`} className="flex items-center gap-3 px-5 py-3 transition hover:bg-slate-50">
                      <Briefcase className="h-4 w-4 text-amber-600" />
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
              <p className="px-5 py-6 text-center text-[13px] text-muted">No deals yet.</p>
            )}
          </Card>
        </div>
      </div>
      <CompanyFormModal open={editing} company={c} onClose={() => setEditing(false)} onSaved={() => void q.refetch()} />
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} onConfirm={remove} loading={busy} title="Delete company?" message={<><strong>{c.name}</strong> moves to the recycle bin, where an admin can restore it.</>} confirmLabel="Delete company" />
    </div>
  );
}
