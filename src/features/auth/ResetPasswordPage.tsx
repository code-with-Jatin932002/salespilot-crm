import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, EmptyState } from '@/components/common';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';
import { PasswordInput } from './PasswordInput';
import { resetSchema } from './schemas';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof resetSchema>>({ resolver: zodResolver(resetSchema) });

  const onSubmit = async (v: z.infer<typeof resetSchema>) => {
    setServerError(null);
    try {
      await authApi.resetPassword(token, v.password);
      toast.success('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  };

  if (!token) {
    return (
      <AuthLayout title="Invalid reset link">
        <EmptyState
          title="This link is missing its token"
          description="Request a new password reset link and try again."
          action={
            <Link to="/forgot-password">
              <Button>Request new link</Button>
            </Link>
          }
        />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Set a new password" subtitle="Choose a strong password you haven't used before.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {serverError && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700">
            {serverError}{' '}
            <Link to="/forgot-password" className="font-semibold underline">
              Request a new link
            </Link>
          </p>
        )}
        <PasswordInput label="New password" autoComplete="new-password" hint="8+ characters, including a letter and a number." error={errors.password?.message} {...register('password')} />
        <PasswordInput label="Confirm new password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Update password
        </Button>
      </form>
    </AuthLayout>
  );
}
