import { useState } from 'react';
import toast from 'react-hot-toast';
import { ShieldCheck, Smartphone } from 'lucide-react';
import { Button, Card, Modal } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { PasswordInput } from '@/features/auth/PasswordInput';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { reloadSession } from '@/store/authSlice';

type Step = { name: 'password' } | { name: 'scan'; secret: string; qrCode: string } | { name: 'codes'; codes: string[] } | { name: 'disable' };

export function TwoFactorCard() {
  const { user } = useAuth();
  const dispatch = useAppDispatch();
  const [step, setStep] = useState<Step | null>(null);
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const on = Boolean(user?.twoFactorEnabledAt);

  const go = (s: Step | null) => {
    setStep(s);
    setPassword('');
    setCode('');
    setError(null);
  };
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      if (step?.name === 'password') go({ name: 'scan', ...(await authApi.twoFactorSetup(password)) });
      else if (step?.name === 'scan') {
        const { recoveryCodes } = await authApi.twoFactorEnable(code);
        go({ name: 'codes', codes: recoveryCodes });
        await dispatch(reloadSession());
      } else if (step?.name === 'disable') {
        await authApi.twoFactorDisable(password, code);
        go(null);
        toast.success('Two-factor login is off');
        await dispatch(reloadSession());
      }
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const codeInput = <Input name="totp" label={step?.name === 'disable' ? 'Code from your app, or a recovery code' : '6-digit code from your app'} autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />;
  const passwordInput = <PasswordInput name="current" label="Current password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />;

  return (
    <Card title="Two-factor login" subtitle="Ask for a code from your phone as well as your password.">
      <div className="flex items-center gap-4">
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">{on ? <ShieldCheck className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}</span>
        <p className="flex-1 text-sm font-semibold text-ink">{on ? 'On' : 'Off'}</p>
        <Button variant={on ? 'secondary' : 'primary'} size="sm" onClick={() => go({ name: on ? 'disable' : 'password' })}>
          {on ? 'Turn off' : 'Turn on'}
        </Button>
      </div>
      <Modal
        open={Boolean(step)}
        onClose={() => go(null)}
        busy={busy}
        size="sm"
        title={step?.name === 'codes' ? 'Save your recovery codes' : step?.name === 'disable' ? 'Turn off two-factor login' : 'Turn on two-factor login'}
        footer={
          step?.name === 'codes' ? (
            <Button onClick={() => go(null)}>I saved them</Button>
          ) : (
            <Button onClick={submit} loading={busy} disabled={(step?.name !== 'scan' && !password) || (step?.name !== 'password' && code.trim().length < 6)}>
              {step?.name === 'disable' ? 'Turn off' : 'Continue'}
            </Button>
          )
        }
      >
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {error && (
            <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2.5 text-[13px] text-rose-700">
              {error}
            </p>
          )}
          {step?.name === 'password' && passwordInput}
          {step?.name === 'scan' && (
            <>
              <p className="text-[13px] text-ink-2">Scan this with Google Authenticator, Microsoft Authenticator or a similar app.</p>
              <img src={step.qrCode} alt="QR code for your authenticator app" className="mx-auto h-52 w-52" />
              <p className="text-center text-xs break-all text-muted">
                Can't scan? Enter this key: <span className="font-mono text-ink">{step.secret}</span>
              </p>
              {codeInput}
            </>
          )}
          {step?.name === 'disable' && (
            <>
              {passwordInput}
              {codeInput}
            </>
          )}
          {step?.name === 'codes' && (
            <>
              <p className="text-[13px] text-ink-2">If you lose your phone, each code lets you sign in once. They won't be shown again.</p>
              <ul className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-4 text-center font-mono text-sm">
                {step.codes.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
              <Button variant="secondary" className="w-full" onClick={() => navigator.clipboard.writeText(step.codes.join('\n')).then(() => toast.success('Copied'), () => toast.error('Copy failed. Select the codes instead.'))}>
                Copy codes
              </Button>
            </>
          )}
        </form>
      </Modal>
    </Card>
  );
}
