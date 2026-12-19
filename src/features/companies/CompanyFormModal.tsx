import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage, fieldErrors } from '@/services/api';
import { companiesApi } from '@/services/crm';
import type { Company } from '@/types';

const schema = z.object({
  name: z.string().trim().min(1, 'Company name is required').max(150),
  website: z.string().trim().max(255),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email')]),
  phone: z.string().trim().max(40),
  industry: z.string().trim().max(100),
  address: z.string().trim().max(500),
  description: z.string().max(5000),
  ownerId: z.string(),
});
type Values = z.infer<typeof schema>;

export function CompanyFormModal({ open, company, onClose, onSaved }: { open: boolean; company?: Company | null; onClose: () => void; onSaved: (c: Company) => void }) {
  const { can, user } = useAuth();
  const canAssign = can('companies:assign');
  const team = useTeamOptions(open && canAssign, 'assign', company?.owner);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  useEffect(() => {
    if (!open) return;
    reset({
      name: company?.name ?? '',
      website: company?.website ?? '',
      email: company?.email ?? '',
      phone: company?.phone ?? '',
      industry: company?.industry ?? '',
      address: company?.address ?? '',
      description: company?.description ?? '',
      ownerId: company ? (company.ownerId ?? '') : (user?.id ?? ''),
    });
  }, [open, company, reset, user, team.data]);

  const onSubmit = async ({ ownerId, ...v }: Values) => {
    const body = { ...v, ...(canAssign ? { ownerId: ownerId || null } : {}) };
    try {
      const saved = company ? await companiesApi.update(company.id, body) : await companiesApi.create(body);
      toast.success(company ? 'Company updated' : 'Company created');
      onSaved(saved);
      onClose();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      busy={isSubmitting}
      size="lg"
      title={company ? 'Edit company' : 'New company'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {company ? 'Save changes' : 'Create company'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        <Input label="Company name" required error={errors.name?.message} {...register('name')} />
        <Input label="Industry" error={errors.industry?.message} {...register('industry')} />
        <Input label="Website" placeholder="https://" error={errors.website?.message} {...register('website')} />
        <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
        <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
        {canAssign && <Select label="Owner" placeholder={team.emptyLabel} options={team.options} {...register('ownerId')} />}
        <Textarea className="sm:col-span-2" label="Address" rows={2} error={errors.address?.message} {...register('address')} />
        <Textarea className="sm:col-span-2" label="Description" rows={3} error={errors.description?.message} {...register('description')} />
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
