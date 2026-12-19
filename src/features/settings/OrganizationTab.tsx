import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Lock } from 'lucide-react';
import { z } from 'zod';
import { Button, Card, ErrorState, Skeleton } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage, fieldErrors } from '@/services/api';
import { organizationsApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { reloadSession } from '@/store/authSlice';
import type { Organization } from '@/types';
import { CURRENCIES, DATE_FORMATS, TIMEZONES, orgProfilePayload, orgProfileSchema } from './orgSchema';

const schema = orgProfileSchema.extend({
  currency: z.string().length(3),
  timezone: z.string().max(60),
  dateFormat: z.string().max(20),
});
type Values = z.infer<typeof schema>;

const toValues = (o: Organization): Values => ({
  name: o.name,
  email: o.email ?? '',
  phone: o.phone ?? '',
  industry: o.industry ?? '',
  website: o.website ?? '',
  address: o.address ?? '',
  currency: o.settings?.currency ?? 'USD',
  timezone: o.settings?.timezone ?? 'UTC',
  dateFormat: o.settings?.dateFormat ?? 'MMM d, yyyy',
});

export function OrganizationTab() {
  const { organization, can } = useAuth();
  const editable = can('org:update');
  const dispatch = useAppDispatch();
  const org = useQuery(() => organizationsApi.get(organization!.id), [organization?.id], { enabled: Boolean(organization) });

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(schema), values: org.data ? toValues(org.data) : undefined });

  const onSubmit = async (v: Values) => {
    try {
      const updated = await organizationsApi.update(organization!.id, {
        ...orgProfilePayload(v),
        settings: { currency: v.currency, timezone: v.timezone, dateFormat: v.dateFormat },
      });
      org.setData(updated);
      reset(toValues(updated));
      await dispatch(reloadSession());
      toast.success('Organization updated');
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k.replace('settings.', '') as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  if (!organization) return null;
  if (org.loading) return <Skeleton className="h-96 w-full rounded-[14px]" />;
  if (org.error) return <ErrorState message={org.error} onRetry={org.refetch} className="card" />;

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {!editable && (
        <div className="flex items-center gap-2.5 rounded-lg border border-line bg-slate-50 px-4 py-3 text-[13px] text-muted">
          <Lock className="h-4 w-4" /> Only organization admins can edit these details.
        </div>
      )}
      <fieldset disabled={!editable} className="space-y-6">
        <Card title="Organization profile" subtitle="Company details shown across your workspace.">
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Company name" required error={errors.name?.message} {...register('name')} />
              <Input label="Industry" error={errors.industry?.message} {...register('industry')} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Company email" type="email" error={errors.email?.message} {...register('email')} />
              <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
            </div>
            <Input label="Website" placeholder="https://" error={errors.website?.message} {...register('website')} />
            <Textarea label="Address" rows={2} error={errors.address?.message} {...register('address')} />
          </div>
        </Card>
        <Card title="Regional settings" subtitle="Defaults used for money and dates.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Select label="Currency" hint="Changing it clears your exchange rates." options={CURRENCIES.map((c) => ({ value: c, label: c }))} error={errors.currency?.message} {...register('currency')} />
            <Select label="Timezone" options={TIMEZONES.map((t) => ({ value: t, label: t.replace('_', ' ') }))} error={errors.timezone?.message} {...register('timezone')} />
            <Select label="Date format" options={DATE_FORMATS.map((f) => ({ value: f, label: f }))} error={errors.dateFormat?.message} {...register('dateFormat')} />
          </div>
        </Card>
      </fieldset>
      {editable && (
        <div className="flex justify-end gap-2">
          <Button variant="secondary" disabled={!isDirty || isSubmitting} onClick={() => org.data && reset(toValues(org.data))}>
            Discard
          </Button>
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            Save organization
          </Button>
        </div>
      )}
    </form>
  );
}
