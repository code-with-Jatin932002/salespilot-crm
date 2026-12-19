import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Building2, Mail } from 'lucide-react';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select } from '@/components/forms/Field';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { PASSWORD_HINT, newAccountSchema } from '@/features/auth/schemas';
import { INDUSTRIES, orgProfilePayload, orgProfileSchema } from '@/features/settings/orgSchema';
import { errorMessage, fieldErrors, httpStatus } from '@/services/api';
import { organizationsApi } from '@/services/crm';

const schema = z.object({ organization: orgProfileSchema, admin: newAccountSchema });
type Values = z.infer<typeof schema>;

const EMPTY: Values = {
  organization: { name: '', email: '', phone: '', industry: '', website: '', address: '' },
  admin: { firstName: '', lastName: '', email: '', password: '' },
};

export function CreateOrganizationModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const close = () => {
    reset(EMPTY);
    onClose();
  };

  const onSubmit = async (v: Values) => {
    try {
      const org = await organizationsApi.create({ organization: orgProfilePayload(v.organization), admin: v.admin });
      toast.success(`${org.name} created. ${org.admin.email} can now sign in.`);
      onCreated();
      close();
    } catch (e) {
      if (httpStatus(e) === 409) return setError('admin.email', { message: errorMessage(e) }, { shouldFocus: true });
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as 'organization.name', { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  const org = errors.organization;
  const admin = errors.admin;
  return (
    <Modal
      open={open}
      onClose={close}
      busy={isSubmitting}
      size="lg"
      title="Create organization"
      description="Set up a new organization and the admin who will run it."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="create-organization" loading={isSubmitting}>
            Create organization
          </Button>
        </>
      }
    >
      <form id="create-organization" onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate autoComplete="off">
        <fieldset className="space-y-4">
          <legend className="mb-3 text-sm font-semibold text-ink">Organization</legend>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Company name" required leftIcon={<Building2 className="h-4 w-4" />} error={org?.name?.message} {...register('organization.name')} />
            <Select
              label="Industry"
              placeholder="Select industry"
              options={INDUSTRIES.map((i) => ({ value: i, label: i }))}
              error={org?.industry?.message}
              {...register('organization.industry')}
            />
            <Input label="Company email" type="email" hint="Defaults to the admin's email" error={org?.email?.message} {...register('organization.email')} />
            <Input label="Phone" error={org?.phone?.message} {...register('organization.phone')} />
            <Input label="Website" error={org?.website?.message} {...register('organization.website')} />
            <Input label="Address" error={org?.address?.message} {...register('organization.address')} />
          </div>
        </fieldset>
        <fieldset className="space-y-4 border-t border-line pt-5">
          <legend className="sr-only">Organization admin</legend>
          <div>
            <p className="text-sm font-semibold text-ink">Organization admin</p>
            <p className="mt-0.5 text-[13px] text-muted">They sign in with this email and password, then add their sales executives.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" required error={admin?.firstName?.message} {...register('admin.firstName')} />
            <Input label="Last name" required error={admin?.lastName?.message} {...register('admin.lastName')} />
            <Input label="Admin email" type="email" required autoComplete="off" leftIcon={<Mail className="h-4 w-4" />} error={admin?.email?.message} {...register('admin.email')} />
            <PasswordInput label="Password" autoComplete="new-password" hint={PASSWORD_HINT} error={admin?.password?.message} {...register('admin.password')} />
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}
