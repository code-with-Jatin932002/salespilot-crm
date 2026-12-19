import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Building2, MailX } from 'lucide-react';
import { z } from 'zod';
import { Button, EmptyState, PageLoader, RoleBadge } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { useQuery } from '@/hooks/useQuery';
import { errorCode, errorMessage } from '@/services/api';
import { invitationsApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { startSession } from '@/store/authSlice';
import { PasswordInput } from './PasswordInput';
import { password } from './schemas';

/** New invitees create an account; existing users only confirm their password. */
const buildSchema = (hasAccount: boolean) =>
  z
    .object({
      firstName: z.string().trim().max(80).optional(),
      lastName: z.string().trim().max(80).optional(),
      password: z.string().min(1, 'Enter your password'),
      confirmPassword: z.string().optional(),
      code: z.string().trim().optional(),
    })
    .superRefine((d, ctx) => {
      if (hasAccount) return;
      if (!d.firstName) ctx.addIssue({ code: 'custom', path: ['firstName'], message: 'Required' });
      if (!d.lastName) ctx.addIssue({ code: 'custom', path: ['lastName'], message: 'Required' });
      const pw = password.safeParse(d.password);
      if (!pw.success) ctx.addIssue({ code: 'custom', path: ['password'], message: pw.error.issues[0].message });
      if (d.password !== d.confirmPassword) ctx.addIssue({ code: 'custom', path: ['confirmPassword'], message: 'Passwords do not match' });
    });

type Values = z.infer<ReturnType<typeof buildSchema>>;

export default function AcceptInvitePage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [needsCode, setNeedsCode] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const invite = useQuery(() => invitationsApi.preview(token), [token], { enabled: Boolean(token) });
  const hasAccount = invite.data?.hasAccount ?? false;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(buildSchema(hasAccount)) });

  const onSubmit = async (v: Values) => {
    setServerError(null);
    try {
      const { accessToken } = await invitationsApi.accept({ token, password: v.password, firstName: v.firstName, lastName: v.lastName, code: v.code || undefined });
      await dispatch(startSession(accessToken)).unwrap();
      toast.success(`Welcome to ${invite.data?.organization.name}!`);
      navigate('/dashboard', { replace: true });
    } catch (e) {
      if (errorCode(e) === 'TWO_FACTOR_REQUIRED') return setNeedsCode(true);
      setServerError(errorMessage(e));
    }
  };

  if (!token || invite.error) {
    return (
      <AuthLayout title="Invitation unavailable">
        <EmptyState
          icon={<MailX className="h-6 w-6" />}
          title={token ? 'This invitation is no longer valid' : 'Missing invitation token'}
          description={invite.error ?? 'Ask your organization admin to send you a new invitation link.'}
          action={
            <Link to="/login">
              <Button variant="secondary">Go to sign in</Button>
            </Link>
          }
        />
      </AuthLayout>
    );
  }
  if (invite.loading || !invite.data) {
    return (
      <AuthLayout title="Loading invitation…">
        <PageLoader />
      </AuthLayout>
    );
  }

  const inv = invite.data;
  return (
    <AuthLayout title={`Join ${inv.organization.name}`} subtitle={hasAccount ? 'Sign in with your existing SalesPilot password to join.' : 'Create your account to get started.'}>
      <div className="mb-6 flex items-center gap-3 rounded-xl border border-line bg-slate-50 p-4">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand-600 text-white">
          <Building2 className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-ink">{inv.organization.name}</p>
          <p className="truncate text-[13px] text-muted">{inv.email}</p>
        </div>
        <RoleBadge role={inv.role} />
      </div>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && <p className="rounded-lg bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700">{serverError}</p>}
        {!hasAccount && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="First name" autoComplete="given-name" error={errors.firstName?.message} {...register('firstName')} />
            <Input label="Last name" autoComplete="family-name" error={errors.lastName?.message} {...register('lastName')} />
          </div>
        )}
        <PasswordInput
          label={hasAccount ? 'Your password' : 'Create password'}
          autoComplete={hasAccount ? 'current-password' : 'new-password'}
          hint={hasAccount ? undefined : '8+ characters, including a letter and a number.'}
          error={errors.password?.message}
          {...register('password')}
        />
        {!hasAccount && <PasswordInput label="Confirm password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />}
        {needsCode && (
          <Input
            label="Authenticator code"
            hint="6 digits from your app, or a recovery code."
            autoComplete="one-time-code"
            autoFocus
            {...register('code')}
          />
        )}
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Accept invitation
        </Button>
      </form>
    </AuthLayout>
  );
}
