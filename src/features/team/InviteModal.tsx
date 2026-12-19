import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { Check, Copy, Info, Mail } from 'lucide-react';
import { z } from 'zod';
import { Button, Modal } from '@/components/common';
import { Input, Select } from '@/components/forms/Field';
import { errorMessage, fieldErrors } from '@/services/api';
import { invitationsApi } from '@/services/crm';
import type { OrgRole } from '@/types';
import { cn } from '@/utils/cn';
import { ORG_ROLES, ROLE_DESCRIPTION, ROLE_LABEL } from '@/utils/format';

const schema = z.object({
  email: z.string().trim().min(1, 'Email is required').email('Enter a valid email address'),
  role: z.enum(['ORG_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'VIEWER']),
});
type Values = z.infer<typeof schema>;

export function InviteLinkBox({ url, emailSent }: { url: string; emailSent: boolean }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast.success('Invitation link copied');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Copy failed — select the link and copy it manually');
    }
  };
  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <input readOnly value={url} aria-label="Invitation link" className="input font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button variant="secondary" onClick={copy} icon={copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}>
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <div
        className={cn(
          'flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-[13px]',
          emailSent ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900',
        )}
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p>
          {emailSent ? 'We emailed this link to your teammate. You can also share it yourself.' : 'The email could not be sent. Share this link with your teammate yourself.'} It
          can be used once and expires in 72 hours.
        </p>
      </div>
    </div>
  );
}

export function InviteModal({
  open,
  onClose,
  onInvited,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  onInvited: () => void;
  initial?: { email: string; role: OrgRole } | null;
}) {
  const [link, setLink] = useState<{ url: string; emailSent: boolean } | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema), values: { email: initial?.email ?? '', role: initial?.role ?? 'SALES_EXECUTIVE' } });

  const role = useWatch({ control, name: 'role' });

  const close = () => {
    setLink(null);
    reset();
    onClose();
  };

  const onSubmit = async (v: Values) => {
    try {
      const inv = await invitationsApi.create(v.email, v.role);
      setLink({ url: inv.inviteUrl, emailSent: inv.emailSent });
      toast.success(inv.emailSent ? `Invitation sent to ${v.email}` : `Invitation created for ${v.email}`);
      onInvited();
    } catch (e) {
      const fe = fieldErrors(e);
      Object.entries(fe).forEach(([k, m]) => setError(k as keyof Values, { message: m }));
      if (!Object.keys(fe).length) toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      busy={isSubmitting}
      title={link ? (link.emailSent ? 'Invitation sent' : 'Invitation ready') : initial ? 'Re-send invitation' : 'Invite a team member'}
      description={link ? undefined : 'They will join your organization with the selected role.'}
      footer={
        link ? (
          <Button onClick={close}>Done</Button>
        ) : (
          <>
            <Button variant="secondary" onClick={close} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit(onSubmit)} loading={isSubmitting}>
              Send invitation
            </Button>
          </>
        )
      }
    >
      {link ? (
        <InviteLinkBox {...link} />
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Input label="Email address" type="email" required placeholder="teammate@company.com" leftIcon={<Mail className="h-4 w-4" />} error={errors.email?.message} {...register('email')} />
          <Select
            label="Role"
            options={ORG_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
            hint={ROLE_DESCRIPTION[role]}
            {...register('role')}
          />
        </form>
      )}
    </Modal>
  );
}
