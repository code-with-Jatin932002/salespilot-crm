import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Avatar, Badge, Button, Card } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage, fieldErrors } from '@/services/api';
import { authApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { patchUser } from '@/store/authSlice';
import { ROLE_LABEL, formatDate, fullName } from '@/utils/format';

const schema = z.object({
  firstName: z.string().trim().min(1, 'Required').max(80),
  lastName: z.string().trim().min(1, 'Required').max(80),
  phone: z.string().trim().max(40).optional(),
  jobTitle: z.string().trim().max(120).optional(),
});
type Values = z.infer<typeof schema>;

export function ProfileTab() {
  const { user, role, isSuperAdmin, organization } = useAuth();
  const dispatch = useAppDispatch();
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    values: { firstName: user?.firstName ?? '', lastName: user?.lastName ?? '', phone: user?.phone ?? '', jobTitle: user?.jobTitle ?? '' },
  });

  const onSubmit = async (v: Values) => {
    try {
      const updated = await authApi.updateMe({ firstName: v.firstName, lastName: v.lastName, phone: v.phone || null, jobTitle: v.jobTitle || null });
      dispatch(patchUser(updated));
      reset(v);
      toast.success('Profile updated');
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  if (!user) return null;
  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <Card>
        <div className="flex flex-col items-center text-center">
          <Avatar user={user} size="lg" />
          <p className="mt-3 text-base font-semibold text-ink">{fullName(user)}</p>
          <p className="text-[13px] text-muted">{user.email}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            {isSuperAdmin && <Badge tone="violet">Super Admin</Badge>}
            {role && <Badge tone="indigo">{ROLE_LABEL[role]}</Badge>}
          </div>
          {organization && <p className="mt-4 text-[13px] text-muted">{organization.name}</p>}
          <p className="mt-1 text-xs text-subtle">Member since {formatDate(user.createdAt)}</p>
        </div>
      </Card>
      <Card title="Personal information" subtitle="This is how your teammates see you across SalesPilot.">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" required error={errors.firstName?.message} {...register('firstName')} />
            <Input label="Last name" required error={errors.lastName?.message} {...register('lastName')} />
          </div>
          <Input label="Email" value={user.email} disabled hint="Contact your administrator to change your sign-in email." readOnly />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Phone" placeholder="+1 (555) 000-0000" error={errors.phone?.message} {...register('phone')} />
            <Input label="Job title" placeholder="e.g. Account Executive" error={errors.jobTitle?.message} {...register('jobTitle')} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" disabled={!isDirty || isSubmitting} onClick={() => reset()}>
              Discard
            </Button>
            <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
              Save changes
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
