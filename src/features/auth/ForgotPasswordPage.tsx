import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MailCheck } from 'lucide-react';
import { z } from 'zod';
import { Button } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';
import { forgotSchema } from './schemas';

export default function ForgotPasswordPage() {
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<z.infer<typeof forgotSchema>>({ resolver: zodResolver(forgotSchema) });

  const onSubmit = async ({ email }: z.infer<typeof forgotSchema>) => {
    setServerError(null);
    try {
      const res = await authApi.forgotPassword(email);
      setDevLink(res?.devResetUrl ?? null);
      setSent(true);
    } catch (e) {
      setServerError(errorMessage(e));
    }
  };

  const back = (
    <Link to="/login" className="inline-flex items-center gap-1.5 font-semibold text-brand-700 hover:text-brand-800">
      <ArrowLeft className="h-4 w-4" /> Back to sign in
    </Link>
  );

  if (sent) {
    return (
      <AuthLayout title="Check your email" subtitle="If an account exists for that address, we've sent a password reset link." footer={back}>
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-[13px] text-emerald-800">
          <MailCheck className="mt-0.5 h-5 w-5 shrink-0" />
          <p>The link expires in 30 minutes. For your security, it can only be used once.</p>
        </div>
        {devLink && (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
            <p className="font-semibold">Development mode</p>
            <p className="mt-1">If the email doesn't arrive, use this link (never shown in production):</p>
            <a href={devLink} className="mt-2 block break-all font-medium text-brand-700 underline">
              {devLink}
            </a>
          </div>
        )}
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Forgot your password?" subtitle="Enter your email and we'll send you a link to reset it." footer={back}>
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {serverError && <p className="rounded-lg bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700">{serverError}</p>}
        <Input label="Email" type="email" autoComplete="email" placeholder="you@company.com" leftIcon={<Mail className="h-4 w-4" />} error={errors.email?.message} {...register('email')} />
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Send reset link
        </Button>
      </form>
    </AuthLayout>
  );
}
