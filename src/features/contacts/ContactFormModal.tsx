import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage, fieldErrors, httpStatus } from '@/services/api';
import { contactsApi } from '@/services/crm';
import type { Contact } from '@/types';

// Mirrors backend/src/modules/contacts/contacts.schemas.ts
const schema = z.object({
  firstName: z.string().trim().min(1, 'First name is required').max(80),
  lastName: z.string().trim().min(1, 'Last name is required').max(80),
  email: z.union([z.literal(''), z.string().trim().email('Enter a valid email').max(255)]).optional(),
  phone: z.string().trim().max(40).optional(),
  company: z.string().trim().max(150).optional(),
  jobTitle: z.string().trim().max(120).optional(),
  industry: z.string().trim().max(100).optional(),
  address: z.string().trim().max(500).optional(),
  description: z.string().max(5000).optional(),
  ownerId: z.string().optional(),
});
type Values = z.infer<typeof schema>;

export function ContactFormModal({
  open,
  onClose,
  onSaved,
  contact,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (c: Contact) => void;
  contact?: Contact | null;
}) {
  const { can, user } = useAuth();
  const canAssign = can('contacts:assign');
  const team = useTeamOptions(open && canAssign, 'assign', contact?.owner);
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
      firstName: contact?.firstName ?? '',
      lastName: contact?.lastName ?? '',
      email: contact?.email ?? '',
      phone: contact?.phone ?? '',
      company: contact?.company ?? '',
      jobTitle: contact?.jobTitle ?? '',
      industry: contact?.industry ?? '',
      address: contact?.address ?? '',
      description: contact?.description ?? '',
      ownerId: contact ? (contact.ownerId ?? '') : (user?.id ?? ''),
    });
  }, [open, contact, reset, user, team.data]);

  const onSubmit = async (v: Values) => {
    const { ownerId, ...rest } = v;
    const body: Record<string, unknown> = { ...rest };
    if (canAssign) body.ownerId = ownerId || null;
    try {
      const saved = contact ? await contactsApi.update(contact.id, body) : await contactsApi.create(body);
      toast.success(contact ? 'Contact updated' : 'Contact created');
      onSaved(saved);
      onClose();
    } catch (e) {
      if (httpStatus(e) === 409) {
        setError('email', { message: 'A contact with this email already exists in your organization' });
        return;
      }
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
      title={contact ? 'Edit contact' : 'New contact'}
      description={contact ? `${contact.firstName} ${contact.lastName}` : 'Add a customer or stakeholder to your CRM.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
            {contact ? 'Save changes' : 'Create contact'}
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required error={errors.firstName?.message} {...register('firstName')} />
          <Input label="Last name" required error={errors.lastName?.message} {...register('lastName')} />
          <Input label="Email" type="email" placeholder="name@company.com" error={errors.email?.message} {...register('email')} />
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
          <Input label="Company" error={errors.company?.message} {...register('company')} />
          <Input label="Job title" error={errors.jobTitle?.message} {...register('jobTitle')} />
          <Input label="Industry" error={errors.industry?.message} {...register('industry')} />
          {canAssign ? (
            <Select label="Owner" placeholder={team.emptyLabel} options={team.options} {...register('ownerId')} />
          ) : (
            <div />
          )}
        </div>
        <Input label="Address" error={errors.address?.message} {...register('address')} />
        <Textarea label="Description" rows={3} error={errors.description?.message} {...register('description')} />
      </form>
    </Modal>
  );
}
