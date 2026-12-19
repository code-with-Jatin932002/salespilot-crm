import { useEffect, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage, fieldErrors } from '@/services/api';
import { contactsApi, dealsApi } from '@/services/crm';
import type { Deal } from '@/types';
import { DEAL_STAGES, STAGE_LABEL, getDefaultCurrency, toDateInput } from '@/utils/format';
import { CURRENCIES } from '../settings/orgSchema';
import { ContactPicker, type PickedContact } from './ContactPicker';

// Mirrors backend/src/modules/deals/deals.schemas.ts
const schema = z
  .object({
    title: z.string().trim().min(2, 'Title must be at least 2 characters').max(200),
    description: z.string().max(5000).optional(),
    value: z.number({ error: 'Enter a value' }).min(0, 'Must be 0 or more').max(999_999_999_999.99, 'Value is too large'),
    currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, 'Use a 3-letter code'),
    stage: z.enum(['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST']),
    expectedCloseDate: z.string().optional(),
    ownerId: z.string().optional(),
    lostReason: z.string().max(500).optional(),
  })
  .refine((d) => d.stage !== 'WON' || d.value > 0, { path: ['value'], message: 'A won deal needs a value greater than 0' });

type Values = z.infer<typeof schema>;

export function DealFormModal({
  open,
  onClose,
  onSaved,
  deal,
  defaultContactId,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (d: Deal) => void;
  deal?: Deal | null;
  defaultContactId?: string | null;
}) {
  const { can, user } = useAuth();
  const canAssign = can('deals:assign');
  const team = useTeamOptions(open && canAssign, 'assign', deal?.owner);
  const [contact, setContact] = useState<PickedContact | null>(null);
  const [touchedContact, setTouchedContact] = useState(false);

  // Prefill the contact label when opened with ?contactId=… from a contact page.
  const prefill = useQuery(() => contactsApi.get(defaultContactId!), [defaultContactId], {
    enabled: open && !deal && Boolean(defaultContactId),
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });
  const stage = useWatch({ control, name: 'stage' });

  useEffect(() => {
    if (!open) return;
    reset({
      title: deal?.title ?? '',
      description: deal?.description ?? '',
      value: deal?.value ?? 0,
      currency: deal?.currency ?? getDefaultCurrency(),
      stage: deal?.stage ?? 'NEW',
      expectedCloseDate: toDateInput(deal?.expectedCloseDate),
      ownerId: deal?.ownerId ?? user?.id ?? '',
      lostReason: deal?.lostReason ?? '',
    });
    // Re-apply when team options arrive so the owner <select> keeps its value.
  }, [open, deal, reset, user, team.data]);

  const contactFromDeal: PickedContact | null = deal?.contact
    ? { id: deal.contact.id, label: `${deal.contact.firstName} ${deal.contact.lastName}${deal.contact.company ? ` · ${deal.contact.company}` : ''}` }
    : null;
  const contactFromPrefill: PickedContact | null =
    !deal && prefill.data ? { id: prefill.data.id, label: `${prefill.data.firstName} ${prefill.data.lastName}` } : null;
  const shownContact = touchedContact ? contact : (contactFromDeal ?? contactFromPrefill);

  const close = () => {
    setTouchedContact(false);
    setContact(null);
    onClose();
  };

  const onSubmit = async (v: Values) => {
    const body: Record<string, unknown> = {
      title: v.title,
      description: v.description || null,
      value: v.value,
      currency: v.currency.toUpperCase(),
      expectedCloseDate: v.expectedCloseDate || null,
      contactId: shownContact?.id ?? null,
      ...(canAssign ? { ownerId: v.ownerId || null } : {}),
    };
    if (!deal) {
      body.stage = v.stage;
      if (v.stage === 'LOST') body.lostReason = v.lostReason || null;
    } else if (deal.stage === 'LOST') {
      body.lostReason = v.lostReason || null;
    }
    try {
      const saved = deal ? await dealsApi.update(deal.id, body) : await dealsApi.create(body);
      toast.success(deal ? 'Deal updated' : 'Deal created');
      onSaved(saved);
      close();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  const showLostReason = deal ? deal.stage === 'LOST' : stage === 'LOST';

  return (
    <Modal
      open={open}
      onClose={close}
      size="lg"
      busy={isSubmitting}
      title={deal ? 'Edit deal' : 'New deal'}
      description={deal ? 'Update the opportunity details. Use the stage controls to move it through the pipeline.' : 'Add a new opportunity to your pipeline.'}
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {deal ? 'Save changes' : 'Create deal'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Deal title" required placeholder="e.g. Acme – Annual subscription" error={errors.title?.message} {...register('title')} />
        <div className="grid gap-4 sm:grid-cols-[1fr_140px]">
          <Input label="Deal value" type="number" step="0.01" min={0} error={errors.value?.message} {...register('value', { valueAsNumber: true })} />
          <Select label="Currency" options={CURRENCIES.map((c) => ({ value: c, label: c }))} error={errors.currency?.message} {...register('currency')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {!deal && <Select label="Stage" options={DEAL_STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))} {...register('stage')} />}
          <Input label="Expected close date" type="date" error={errors.expectedCloseDate?.message} {...register('expectedCloseDate')} />
          {canAssign && (
            <Select label="Owner" placeholder={team.emptyLabel} options={team.options} {...register('ownerId')} />
          )}
        </div>
        <ContactPicker
          value={shownContact}
          onChange={(c) => {
            setTouchedContact(true);
            setContact(c);
          }}
        />
        {showLostReason && <Input label="Lost reason" placeholder="e.g. Chose a competitor" error={errors.lostReason?.message} {...register('lostReason')} />}
        <Textarea label="Description" rows={3} placeholder="Scope, decision makers, next steps…" error={errors.description?.message} {...register('description')} />
      </form>
    </Modal>
  );
}
