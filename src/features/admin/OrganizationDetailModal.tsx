import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Badge, Button, ErrorState, Modal, Skeleton } from '@/components/common';
import { Input, Textarea } from '@/components/forms/Field';
import { orgProfilePayload, orgProfileSchema } from '@/features/settings/orgSchema';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage, fieldErrors } from '@/services/api';
import { organizationsApi } from '@/services/crm';
import type { Organization } from '@/types';
import { formatDate, formatDateTime } from '@/utils/format';

type Values = z.infer<typeof orgProfileSchema>;

const toValues = (o: Organization): Values => ({
  name: o.name,
  email: o.email ?? '',
  phone: o.phone ?? '',
  industry: o.industry ?? '',
  website: o.website ?? '',
  address: o.address ?? '',
});

export function OrganizationDetailModal({ orgId, onClose, onSaved }: { orgId: string | null; onClose: () => void; onSaved: () => void }) {
  const org = useQuery(() => organizationsApi.get(orgId!), [orgId], { enabled: Boolean(orgId) });
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({ resolver: zodResolver(orgProfileSchema), values: org.data ? toValues(org.data) : undefined });

  const onSubmit = async (v: Values) => {
    try {
      const updated = await organizationsApi.update(orgId!, orgProfilePayload(v));
      org.setData((prev) => (prev ? { ...prev, ...updated } : updated));
      reset(toValues(updated));
      toast.success('Organization updated');
      onSaved();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  const o = org.data;
  return (
    <Modal
      open={Boolean(orgId)}
      onClose={onClose}
      busy={isSubmitting}
      size="lg"
      title={o ? o.name : 'Organization'}
      description={o ? `${o.slug} · created ${formatDate(o.createdAt)}` : undefined}
      footer={
        o && (
          <>
            <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
              Close
            </Button>
            <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting} disabled={!isDirty}>
              Save changes
            </Button>
          </>
        )
      }
    >
      {org.loading ? (
        <div className="space-y-3">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : org.error || !o ? (
        <ErrorState message={org.error ?? 'Not found'} onRetry={org.refetch} />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
              <p className="text-xs text-muted">Status</p>
              <div className="mt-1">
                <Badge tone={o.status === 'ACTIVE' ? 'green' : 'red'} dot>
                  {o.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            </div>
            <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
              <p className="text-xs text-muted">Members</p>
              <p className="mt-0.5 text-[15px] font-semibold text-ink">{o.memberCount ?? '—'}</p>
            </div>
            <div className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
              <p className="text-xs text-muted">Last updated</p>
              <p className="mt-0.5 text-[13px] font-medium text-ink">{formatDateTime(o.updatedAt)}</p>
            </div>
          </div>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Company name" required error={errors.name?.message} {...register('name')} />
              <Input label="Industry" error={errors.industry?.message} {...register('industry')} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
              <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
            </div>
            <Input label="Website" error={errors.website?.message} {...register('website')} />
            <Textarea label="Address" rows={2} error={errors.address?.message} {...register('address')} />
          </form>
        </div>
      )}
    </Modal>
  );
}
