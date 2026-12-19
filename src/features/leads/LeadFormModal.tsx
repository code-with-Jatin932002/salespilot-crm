import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage, fieldErrors } from '@/services/api';
import { leadsApi } from '@/services/crm';
import type { Lead } from '@/types';
import { LEAD_SOURCES, LEAD_STATUSES, LEAD_STATUS_LABEL, PRIORITIES, PRIORITY_LABEL, getDefaultCurrency, sourceLabel } from '@/utils/format';

// Mirrors backend/src/modules/leads/leads.schemas.ts
const schema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email').max(255)]).optional(),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(150).optional(),
  jobTitle: z.string().trim().max(120).optional(),
  industry: z.string().trim().max(100).optional(),
  source: z.enum(['WEBSITE', 'REFERRAL', 'SOCIAL_MEDIA', 'EMAIL_CAMPAIGN', 'COLD_CALL', 'EVENT', 'PARTNER', 'ADVERTISING', 'OTHER']),
  budget: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || (!Number.isNaN(Number(v)) && Number(v) >= 0), 'Budget must be a positive number'),
  requirements: z.string().max(5000).optional(),
  status: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH']),
  assignedToId: z.string().optional(),
});

type Values = z.infer<typeof schema>;

export function LeadFormModal({
  open,
  onClose,
  onSaved,
  lead,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (l: Lead) => void;
  lead?: Lead | null;
}) {
  const { can, user } = useAuth();
  const canAssign = can('leads:assign');
  const team = useTeamOptions(open && canAssign, 'assign', lead?.assignedTo);
  const converted = lead?.status === 'CONVERTED';
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      firstName: lead?.firstName ?? '',
      lastName: lead?.lastName ?? '',
      email: lead?.email ?? '',
      phone: lead?.phone ?? '',
      company: lead?.company ?? '',
      jobTitle: lead?.jobTitle ?? '',
      industry: lead?.industry ?? '',
      source: lead?.source ?? 'WEBSITE',
      budget: lead?.budget != null ? String(lead.budget) : '',
      requirements: lead?.requirements ?? '',
      status: lead?.status ?? 'NEW',
      priority: lead?.priority ?? 'MEDIUM',
      assignedToId: lead ? (lead.assignedToId ?? '') : (user?.id ?? ''),
    });
    // Re-apply once team options load so the assignee select shows the right person.
  }, [open, lead, reset, user, team.data]);

  // Warn (never block) when someone with the same email or phone already exists.
  const [email, phone] = useWatch({ control, name: ['email', 'phone'] });
  const lookup = useDebounce(JSON.stringify({ email: email?.trim() || undefined, phone: phone?.trim() || undefined }), 500);
  const dups = useQuery(() => leadsApi.duplicates({ ...JSON.parse(lookup), excludeId: lead?.id }), [lookup, lead?.id], { enabled: open && lookup !== '{}' });
  const matches = lookup === '{}' ? [] : [...(dups.data?.leads ?? []).map((m) => ({ ...m, to: `/leads/${m.id}`, kind: 'Lead' })), ...(dups.data?.contacts ?? []).map((m) => ({ ...m, to: `/contacts/${m.id}`, kind: 'Contact' }))];

  const onSubmit = async (v: Values) => {
    const body: Record<string, unknown> = {
      firstName: v.firstName,
      lastName: v.lastName,
      email: v.email ?? '',
      phone: v.phone ?? '',
      company: v.company ?? '',
      jobTitle: v.jobTitle ?? '',
      industry: v.industry ?? '',
      source: v.source,
      budget: v.budget ? Number(v.budget) : null,
      requirements: v.requirements ?? '',
      priority: v.priority,
    };
    if (!converted) body.status = v.status;
    if (canAssign) body.assignedToId = v.assignedToId || null;
    try {
      const saved = lead ? await leadsApi.update(lead.id, body) : await leadsApi.create(body);
      toast.success(lead ? 'Lead updated' : 'Lead created');
      onSaved(saved);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  const statusOptions = LEAD_STATUSES.filter((s) => s !== 'CONVERTED').map((s) => ({ value: s, label: LEAD_STATUS_LABEL[s] }));

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={isSubmitting}
      size="lg"
      title={lead ? 'Edit lead' : 'New lead'}
      description={lead ? `${lead.firstName} ${lead.lastName}` : 'Capture a new prospect and assign an owner.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {lead ? 'Save changes' : 'Create lead'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <section className="space-y-4">
          <p className="text-xs font-semibold tracking-wider text-subtle uppercase">Contact details</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" required error={errors.firstName?.message} {...register('firstName')} />
            <Input label="Last name" required error={errors.lastName?.message} {...register('lastName')} />
            <Input label="Email" type="email" placeholder="name@company.com" error={errors.email?.message} {...register('email')} />
            <Input label="Phone" placeholder="+1 (555) 000-0000" error={errors.phone?.message} {...register('phone')} />
            <Input label="Company" error={errors.company?.message} {...register('company')} />
            <Input label="Job title" error={errors.jobTitle?.message} {...register('jobTitle')} />
            <Input label="Industry" error={errors.industry?.message} {...register('industry')} />
            <Input label={`Budget (${getDefaultCurrency()})`} type="number" min={0} step="0.01" placeholder="0" error={errors.budget?.message} {...register('budget')} />
          </div>
        </section>
        {matches.length > 0 && (
          <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3 text-[13px] text-amber-900">
            <p className="font-medium">This person may already exist:</p>
            <ul className="mt-1 space-y-0.5">
              {matches.map((m) => (
                <li key={m.to}>
                  {m.kind}:{' '}
                  <a href={m.to} target="_blank" rel="noreferrer" className="font-medium underline">
                    {m.firstName} {m.lastName}
                  </a>
                  {m.company && ` (${m.company})`}
                </li>
              ))}
            </ul>
          </div>
        )}
        <section className="space-y-4 border-t border-line pt-5">
          <p className="text-xs font-semibold tracking-wider text-subtle uppercase">Qualification</p>
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="Source" options={LEAD_SOURCES.map((s) => ({ value: s, label: sourceLabel(s) }))} {...register('source')} />
            {converted ? (
              <Input label="Status" value="Converted" disabled readOnly />
            ) : (
              <Select label="Status" options={statusOptions} {...register('status')} />
            )}
            <Select label="Priority" options={PRIORITIES.map((p) => ({ value: p, label: PRIORITY_LABEL[p] }))} {...register('priority')} />
          </div>
          {canAssign && (
            <Select label="Assigned to" placeholder={team.emptyLabel} options={team.options} {...register('assignedToId')} />
          )}
          <Textarea label="Requirements" rows={3} placeholder="What are they looking for?" error={errors.requirements?.message} {...register('requirements')} />
        </section>
      </form>
    </Modal>
  );
}
