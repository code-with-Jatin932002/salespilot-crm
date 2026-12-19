import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowRightLeft, Briefcase, UserCheck } from 'lucide-react';
import { z } from 'zod';
import { getDefaultCurrency } from '@/utils/format';
import { Button, Modal } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { errorMessage } from '@/services/api';
import { leadsApi } from '@/services/crm';
import type { Lead } from '@/types';

const schema = z
  .object({
    createDeal: z.boolean(),
    title: z.string().trim().max(200).optional(),
    value: z.string().trim().optional(),
    currency: z.string().trim().optional(),
    expectedCloseDate: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    if (!d.createDeal) return;
    if (!d.title || d.title.length < 2) ctx.addIssue({ code: 'custom', path: ['title'], message: 'Deal title is required' });
    if (d.value && (Number.isNaN(Number(d.value)) || Number(d.value) < 0)) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: 'Value must be a positive number' });
    }
    if (!d.currency || !/^[A-Za-z]{3}$/.test(d.currency)) ctx.addIssue({ code: 'custom', path: ['currency'], message: 'Use a 3-letter code' });
  });

type Values = z.infer<typeof schema>;

/** Converts a QUALIFIED lead into a contact, optionally opening a deal in the same transaction. */
export function ConvertLeadModal({ open, onClose, lead }: { open: boolean; onClose: () => void; lead: Lead }) {
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });
  const createDeal = useWatch({ control, name: 'createDeal' });

  useEffect(() => {
    if (!open) return;
    reset({
      createDeal: true,
      title: `${lead.company || `${lead.firstName} ${lead.lastName}`} – New deal`,
      value: lead.budget != null ? String(lead.budget) : '',
      currency: getDefaultCurrency(),
      expectedCloseDate: '',
    });
  }, [open, lead, reset]);

  const onSubmit = async (v: Values) => {
    try {
      const res = await leadsApi.convert(
        lead.id,
        v.createDeal
          ? {
              deal: {
                title: v.title,
                value: v.value ? Number(v.value) : 0,
                currency: v.currency!.toUpperCase(),
                expectedCloseDate: v.expectedCloseDate || null,
              },
            }
          : {},
      );
      toast.success(
        res.linkedExistingContact
          ? 'Lead converted and linked to the existing contact'
          : `Lead converted${res.deal ? ' — contact and deal created' : ' — contact created'}`,
      );
      onClose();
      navigate(`/contacts/${res.contact.id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={isSubmitting}
      title="Convert lead"
      description={`${lead.firstName} ${lead.lastName}${lead.company ? ` · ${lead.company}` : ''}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting} icon={<ArrowRightLeft className="h-4 w-4" />}>
            Convert lead
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        <div className="flex gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-[13px] text-emerald-900">
          <UserCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
          <p>
            A contact will be created from this lead's details. The lead, its notes and its activity history are kept and linked to the
            contact. If a contact with the same email already exists, the lead is linked to it instead.
          </p>
        </div>

        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-4 transition hover:bg-slate-50">
          <input type="checkbox" className="h-4 w-4 rounded border-line-strong text-brand-600 focus:ring-brand-500" {...register('createDeal')} />
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
            <Briefcase className="h-4 w-4" />
          </span>
          <span>
            <span className="block text-sm font-medium text-ink">Also create a deal</span>
            <span className="text-[13px] text-muted">Opens a deal in the Qualified stage of your pipeline.</span>
          </span>
        </label>

        {createDeal && (
          <div className="grid animate-fade-in gap-4 sm:grid-cols-2">
            <Input className="sm:col-span-2" label="Deal title" required error={errors.title?.message} {...register('title')} />
            <Input label="Value" type="number" min={0} step="0.01" error={errors.value?.message} {...register('value')} />
            <Input label="Currency" maxLength={3} error={errors.currency?.message} {...register('currency')} />
            <Input className="sm:col-span-2" label="Expected close date" type="date" {...register('expectedCloseDate')} />
          </div>
        )}
      </form>
    </Modal>
  );
}
