import { useState } from 'react';
import toast from 'react-hot-toast';
import { MailWarning } from 'lucide-react';
import { Button } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import { authApi } from '@/services/crm';

export function VerifyEmailBanner() {
  const { user } = useAuth();
  const [sending, setSending] = useState(false);
  if (!user || user.emailVerifiedAt !== null) return null;
  const resend = async () => {
    setSending(true);
    try {
      await authApi.resendVerification();
      toast.success(`Link sent to ${user.email}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-[13px] text-amber-900 sm:px-6 lg:px-8">
      <MailWarning className="h-4 w-4 shrink-0" />
      <p className="flex-1">
        Confirm <strong>{user.email}</strong> to invite your team and send emails. Check your inbox for the link.
      </p>
      <Button size="sm" variant="secondary" loading={sending} onClick={resend}>
        Send again
      </Button>
    </div>
  );
}
