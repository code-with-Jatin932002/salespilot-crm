import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { AlertCircle, Mail } from 'lucide-react';
import { Button } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { errorCode, errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { startSession } from '@/store/authSlice';
import { PasswordInput } from './PasswordInput';
import { loginSchema, type LoginValues } from './schemas';

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [needsCode, setNeedsCode] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const { accessToken } = await authApi.login({ ...values, code: values.code || undefined });
      const me = await dispatch(startSession(accessToken)).unwrap();
      toast.success(`Welcome back, ${me.user.firstName}!`);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from !== '/login' ? from : me.organization ? '/dashboard' : me.isSuperAdmin ? '/admin/organizations' : '/settings', {
        replace: true,
      });
    } catch (e) {
      if (errorCode(e) === 'TWO_FACTOR_REQUIRED') return setNeedsCode(true);
      setServerError(errorMessage(e));
    }
  };

  return (
    <AuthLayout
      title="Sign in to SalesPilot"
      subtitle="Welcome back! Enter your details to access your workspace."
      footer={
        <>
          New to SalesPilot?{' '}
          <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
            Create an organization
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
        {serverError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {serverError}
          </div>
        )}
        <Input
          label="Work email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          leftIcon={<Mail className="h-4 w-4" />}
          error={errors.email?.message}
          {...register('email')}
        />
        <div>
          <PasswordInput label="Password" autoComplete="current-password" placeholder="••••••••" error={errors.password?.message} {...register('password')} />
          <div className="mt-2 text-right">
            <Link to="/forgot-password" className="text-[13px] font-medium text-brand-700 hover:text-brand-800">
              Forgot password?
            </Link>
          </div>
        </div>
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
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
