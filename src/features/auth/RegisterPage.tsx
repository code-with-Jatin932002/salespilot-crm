import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, Building2, Mail } from 'lucide-react';
import { Button } from '@/components/common';
import { Input, Select } from '@/components/forms/Field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { INDUSTRIES } from '@/features/settings/orgSchema';
import { errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { startSession } from '@/store/authSlice';
import { PasswordInput } from './PasswordInput';
import { PASSWORD_HINT, registerSchema, type RegisterValues } from './schemas';

export default function RegisterPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (v: RegisterValues) => {
    setServerError(null);
    try {
      const { accessToken } = await authApi.register({
        organization: { name: v.companyName, industry: v.industry || null },
        admin: { firstName: v.firstName, lastName: v.lastName, email: v.email, password: v.password },
      });
      await dispatch(startSession(accessToken)).unwrap();
      toast.success('Your workspace is ready!');
      navigate('/dashboard', { replace: true });
    } catch (e) {
      setServerError(errorMessage(e));
    }
  };

  return (
    <AuthLayout
      title="Create your organization"
      subtitle="Set up a SalesPilot workspace for your team. You'll be its admin."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:text-brand-800">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {serverError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {serverError}
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Company name" placeholder="Acme Inc." leftIcon={<Building2 className="h-4 w-4" />} error={errors.companyName?.message} {...register('companyName')} />
          <Select label="Industry" placeholder="Select industry" options={INDUSTRIES.map((i) => ({ value: i, label: i }))} {...register('industry')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="First name" autoComplete="given-name" error={errors.firstName?.message} {...register('firstName')} />
          <Input label="Last name" autoComplete="family-name" error={errors.lastName?.message} {...register('lastName')} />
        </div>
        <Input label="Work email" type="email" autoComplete="email" placeholder="you@company.com" leftIcon={<Mail className="h-4 w-4" />} error={errors.email?.message} {...register('email')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <PasswordInput label="Password" autoComplete="new-password" error={errors.password?.message} {...register('password')} />
          <PasswordInput label="Confirm password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register('confirmPassword')} />
        </div>
        <p className="text-xs text-muted">{PASSWORD_HINT}</p>
        <label className="flex items-start gap-2.5 text-[13px] text-ink-2">
          <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-line-strong text-brand-600 focus:ring-brand-500" {...register('terms')} />
          <span>I agree to the Terms of Service and Privacy Policy.</span>
        </label>
        {errors.terms && <p className="-mt-2 text-xs font-medium text-rose-600">{errors.terms.message}</p>}
        <Button type="submit" size="lg" className="w-full" loading={isSubmitting}>
          Create workspace
        </Button>
      </form>
    </AuthLayout>
  );
}
