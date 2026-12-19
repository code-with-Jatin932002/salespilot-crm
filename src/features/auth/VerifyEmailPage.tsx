import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailCheck, MailX } from 'lucide-react';
import { Button, EmptyState, PageLoader } from '@/components/common';
import { AuthLayout } from '@/components/layout/AuthLayout';
import { errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';
import { useAppDispatch, useAppSelector } from '@/store';
import { reloadSession } from '@/store/authSlice';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const dispatch = useAppDispatch();
  const signedIn = useAppSelector((s) => s.auth.status === 'authenticated');
  const [state, setState] = useState<{ done: boolean; error: string | null }>({ done: false, error: token ? null : 'The link is incomplete.' });
  // The link works once; StrictMode runs effects twice in development.
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true;
    authApi.verifyEmail(token).then(
      () => setState({ done: true, error: null }),
      (e) => setState({ done: false, error: errorMessage(e) }),
    );
  }, [token]);
  useEffect(() => {
    if (state.done && signedIn) void dispatch(reloadSession());
  }, [state.done, signedIn, dispatch]);

  return (
    <AuthLayout title={state.done ? 'Email confirmed' : state.error ? 'Link not valid' : 'Confirming your email…'}>
      {!state.done && !state.error ? (
        <PageLoader />
      ) : (
        <EmptyState
          icon={state.done ? <MailCheck className="h-6 w-6" /> : <MailX className="h-6 w-6" />}
          title={state.done ? 'Thank you, your email is confirmed' : state.error!}
          description={state.done ? 'You can now invite your team and send emails.' : 'Sign in and choose “Send again” to get a new link.'}
          action={
            <Link to="/">
              <Button>{signedIn ? 'Go to SalesPilot' : 'Sign in'}</Button>
            </Link>
          }
        />
      )}
    </AuthLayout>
  );
}
