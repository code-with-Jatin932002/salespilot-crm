import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Mail } from 'lucide-react';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select } from '@/components/forms/Field';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { PASSWORD_HINT, newAccountSchema } from '@/features/auth/schemas';
import { errorMessage, fieldErrors, httpStatus } from '@/services/api';
import { teamApi } from '@/services/crm';
import { ROLE_DESCRIPTION, ROLE_LABEL, fullName } from '@/utils/format';

/** Further admins are added by invitation or by changing a member's role. */
const NEW_MEMBER_ROLES = ['SALES_EXECUTIVE', 'SALES_MANAGER', 'VIEWER'] as const;

const schema = newAccountSchema.extend({ phone: z.string().trim().max(40), jobTitle: z.string().trim().max(120), role: z.enum(NEW_MEMBER_ROLES) });
type Values = z.infer<typeof schema>;

const EMPTY: Values = { firstName: '', lastName: '', email: '', password: '', phone: '', jobTitle: '', role: 'SALES_EXECUTIVE' };

export function CreateMemberModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => void }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const role = useWatch({ control, name: 'role' });

  const close = () => {
    reset(EMPTY);
    onClose();
  };

  const onSubmit = async (v: Values) => {
    try {
      const member = await teamApi.create(v);
      toast.success(`${fullName(member)} can now sign in with ${member.email}`);
      onCreated();
      close();
    } catch (e) {
      if (httpStatus(e) === 409) return setError('email', { message: errorMessage(e) }, { shouldFocus: true });
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      busy={isSubmitting}
      title="Add team member"
      description="They can sign in right away with the email and password you set here."
      footer={
        <>
          <Button variant="secondary" onClick={close} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="create-member" loading={isSubmitting}>
            Add member
          </Button>
        </>
      }
    >
      <form id="create-member" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate autoComplete="off">
        <Select label="Role" options={NEW_MEMBER_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))} hint={ROLE_DESCRIPTION[role]} {...register('role')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" required error={errors.firstName?.message} {...register('firstName')} />
          <Input label="Last name" required error={errors.lastName?.message} {...register('lastName')} />
        </div>
        <Input label="Work email" type="email" required autoComplete="off" leftIcon={<Mail className="h-4 w-4" />} error={errors.email?.message} {...register('email')} />
        <PasswordInput label="Password" autoComplete="new-password" hint={PASSWORD_HINT} error={errors.password?.message} {...register('password')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Phone" error={errors.phone?.message} {...register('phone')} />
          <Input label="Job title" error={errors.jobTitle?.message} {...register('jobTitle')} />
        </div>
      </form>
    </Modal>
  );
}
