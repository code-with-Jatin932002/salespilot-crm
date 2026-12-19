import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { LogOut, MonitorSmartphone, ShieldCheck } from 'lucide-react';
import { z } from 'zod';
import { Button, Card, ConfirmDialog, Skeleton } from '@/components/common';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { changePasswordSchema } from '@/features/auth/schemas';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage, fieldErrors } from '@/services/api';
import { authApi, settingsApi } from '@/services/crm';
import { TwoFactorCard } from './TwoFactorCard';

type Values = z.infer<typeof changePasswordSchema>;

export function SecurityTab() {
  const settings = useQuery(() => settingsApi.get(), []);
  const [confirmRevoke, setConfirmRevoke] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(changePasswordSchema) });

  const onSubmit = async (v: Values) => {
    try {
      await authApi.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword });
      reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed. Other devices have been signed out.');
      void settings.refetch();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) {
        const msg = errorMessage(e);
        if (/current password/i.test(msg)) setError('currentPassword', { message: msg });
        else toast.error(msg);
      }
    }
  };

  const revokeOthers = async () => {
    setRevoking(true);
    try {
      const { revoked } = await settingsApi.revokeOtherSessions();
      toast.success(revoked ? `Signed out ${revoked} other session${revoked === 1 ? '' : 's'}` : 'No other active sessions');
      setConfirmRevoke(false);
      void settings.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setRevoking(false);
    }
  };

  const sessions = settings.data?.security.activeSessions;
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <Card title="Change password" subtitle="Use at least 8 characters with a letter and a number.">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <PasswordInput label="Current password" autoComplete="current-password" error={errors.currentPassword?.message} {...register('currentPassword')} />
          <PasswordInput label="New password" autoComplete="new-password" error={errors.newPassword?.message} {...register('newPassword')} />
          <PasswordInput label="Confirm new password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
          <div className="flex justify-end pt-2">
            <Button type="submit" loading={isSubmitting}>
              Update password
            </Button>
          </div>
        </form>
      </Card>

      <div className="space-y-6">
        <TwoFactorCard />
        <Card title="Active sessions" subtitle="Devices currently signed in to your account.">
          <div className="flex items-center gap-4">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <MonitorSmartphone className="h-5 w-5" />
            </span>
            <div className="flex-1">
              {settings.loading ? (
                <Skeleton className="h-5 w-32" />
              ) : settings.error ? (
                <p className="text-[13px] text-rose-600">{settings.error}</p>
              ) : (
                <>
                  <p className="text-sm font-semibold text-ink">
                    {sessions} active session{sessions === 1 ? '' : 's'}
                  </p>
                  <p className="text-[13px] text-muted">Including this browser.</p>
                </>
              )}
            </div>
            <Button variant="secondary" size="sm" icon={<LogOut className="h-3.5 w-3.5" />} onClick={() => setConfirmRevoke(true)} disabled={!sessions || sessions <= 1}>
              Sign out others
            </Button>
          </div>
        </Card>
        <Card title="Security overview">
          <ul className="space-y-3 text-[13px] text-ink-2">
            {[
              'Passwords are hashed with bcrypt and never stored in plain text.',
              'Sessions use short-lived access tokens and rotating, httpOnly refresh cookies.',
              'Changing your password signs out every other device.',
            ].map((t) => (
              <li key={t} className="flex gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                {t}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmRevoke}
        onClose={() => setConfirmRevoke(false)}
        onConfirm={revokeOthers}
        loading={revoking}
        tone="primary"
        title="Sign out other devices?"
        message="All other browsers and devices will need to sign in again. This session stays active."
        confirmLabel="Sign out others"
      />
    </div>
  );
}
