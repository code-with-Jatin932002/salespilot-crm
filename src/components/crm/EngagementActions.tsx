import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Mail, PhoneCall } from 'lucide-react';
import { Button, Modal } from '@/components/common';
import { Input, Select, Textarea } from '@/components/forms/Field';
import { AiEmailAssistant } from './ai/AiEmailAssistant';
import { AiMeetingAssistant } from './ai/AiMeetingAssistant';
import { useAuth } from '@/hooks/useAuth';
import { errorMessage } from '@/services/api';
import { engagementsApi, type NoteTarget } from '@/services/crm';

const OUTCOMES = {
  CALL: ['Connected', 'No answer', 'Left voicemail', 'Wrong number', 'Call back later'],
  MEETING: ['Completed', 'No show', 'Rescheduled', 'Cancelled'],
};
/** Local time in the format of <input type="datetime-local">. */
const localNow = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

/** "Log call / meeting" and, when the record has an address, "Email". */
export function EngagementActions({ target, email, name, onDone }: { target: NoteTarget; email?: string | null; name: string; onDone: () => void }) {
  const { can } = useAuth();
  const [open, setOpen] = useState<'log' | 'email' | null>(null);
  if (!can('notes:manage')) return null;
  const close = () => setOpen(null);
  return (
    <>
      <Button variant="secondary" icon={<PhoneCall className="h-4 w-4" />} onClick={() => setOpen('log')}>
        Log call
      </Button>
      {email && (
        <Button variant="secondary" icon={<Mail className="h-4 w-4" />} onClick={() => setOpen('email')}>
          Email
        </Button>
      )}
      {/* Mounted only while open, so each opening starts with a fresh form. */}
      {open === 'log' && <LogModal target={target} name={name} onClose={close} onDone={onDone} />}
      {open === 'email' && <EmailModal target={target} email={email!} onClose={close} onDone={onDone} />}
    </>
  );
}

interface FormProps {
  target: NoteTarget;
  onClose: () => void;
  onDone: () => void;
}

function useSubmit({ onClose, onDone }: FormProps) {
  const [busy, setBusy] = useState(false);
  const submit = async (fn: () => Promise<unknown>, message: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(message);
      onDone();
      onClose();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  return { busy, submit };
}

const Footer = ({ onClose, busy, disabled, onSubmit, label }: { onClose: () => void; busy: boolean; disabled: boolean; onSubmit: () => void; label: string }) => (
  <>
    <Button variant="secondary" onClick={onClose} disabled={busy}>
      Cancel
    </Button>
    <Button onClick={onSubmit} loading={busy} disabled={disabled}>
      {label}
    </Button>
  </>
);

function LogModal({ name, ...p }: FormProps & { name: string }) {
  const { aiOn } = useAuth();
  const { busy, submit } = useSubmit(p);
  const [type, setType] = useState<'CALL' | 'MEETING'>('CALL');
  const [outcome, setOutcome] = useState(OUTCOMES.CALL[0]);
  const [minutes, setMinutes] = useState('');
  const [when, setWhen] = useState(localNow);
  const [notes, setNotes] = useState('');
  const save = () =>
    submit(
      () =>
        engagementsApi.log(p.target, {
          type,
          outcome,
          notes: notes.trim() || undefined,
          durationMinutes: minutes ? Number(minutes) : undefined,
          occurredAt: when ? new Date(when).toISOString() : undefined,
        }),
      type === 'CALL' ? 'Call logged' : 'Meeting logged',
    );
  // AI Meeting Assistant (meetings only). It never saves the meeting or edits the notes.
  const assist = type === 'MEETING' && aiOn('MEETING_ASSIST');
  const [pendingTasks, setPendingTasks] = useState(0);
  const [confirmSave, setConfirmSave] = useState(false);
  const changed = useRef(false);
  const close = () => {
    if (changed.current) p.onDone(); // tasks or the deal stage changed: refresh the page
    p.onClose();
  };
  const onSave = () => {
    if (assist && pendingTasks > 0 && !confirmSave) return setConfirmSave(true);
    save();
  };
  return (
    <Modal
      open
      onClose={close}
      busy={busy}
      size={assist ? 'lg' : 'md'}
      title="Log a call or meeting"
      description={name}
      footer={<Footer onClose={close} busy={busy} disabled={false} onSubmit={onSave} label={confirmSave && pendingTasks > 0 ? 'Save anyway' : 'Save'} />}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Select
          name="log-type"
          label="Type"
          value={type}
          onChange={(e) => {
            const t = e.target.value as 'CALL' | 'MEETING';
            setType(t);
            setOutcome(OUTCOMES[t][0]);
          }}
          options={[
            { value: 'CALL', label: 'Call' },
            { value: 'MEETING', label: 'Meeting' },
          ]}
        />
        <Select name="log-outcome" label="Outcome" value={outcome} onChange={(e) => setOutcome(e.target.value)} options={OUTCOMES[type].map((o) => ({ value: o, label: o }))} />
        <Input name="log-when" label="When" type="datetime-local" max={localNow()} value={when} onChange={(e) => setWhen(e.target.value)} />
        <Input name="log-minutes" label="Duration (minutes)" type="number" min={0} max={1440} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <Textarea
          name="log-notes"
          className="sm:col-span-2"
          label={type === 'MEETING' ? 'Meeting notes' : 'Notes'}
          rows={assist ? 6 : 4}
          maxLength={5000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        {assist && (
          <div className="sm:col-span-2">
            <AiMeetingAssistant
              target={p.target}
              notes={notes}
              meetingAt={when}
              disabled={busy}
              onChanged={() => {
                changed.current = true;
              }}
              onPendingChange={setPendingTasks}
            />
          </div>
        )}
        {assist && confirmSave && pendingTasks > 0 && (
          <p className="text-[13px] text-amber-800 sm:col-span-2" role="alert">
            {pendingTasks === 1 ? '1 suggested task is' : `${pendingTasks} suggested tasks are`} ticked but not created. Save the meeting anyway?
          </p>
        )}
      </div>
    </Modal>
  );
}

function EmailModal({ email, ...p }: FormProps & { email: string }) {
  const { user, aiOn } = useAuth();
  const { busy, submit } = useSubmit(p);
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  // While the AI is writing, Send is disabled so a half-finished draft can't go out.
  const [aiBusy, setAiBusy] = useState(false);
  return (
    <Modal
      open
      onClose={p.onClose}
      busy={busy}
      size="lg"
      title={`Email ${email}`}
      description={`Sent in your name. Replies go to ${user?.email}.`}
      footer={<Footer onClose={p.onClose} busy={busy} disabled={!subject.trim() || !body.trim() || aiBusy} onSubmit={() => submit(() => engagementsApi.email(p.target, subject, body), 'Email queued for sending')} label="Send email" />}
    >
      <div className="space-y-4">
        {aiOn('EMAIL_ASSIST') && (
          <AiEmailAssistant
            target={p.target}
            subject={subject}
            body={body}
            disabled={busy}
            onBusyChange={setAiBusy}
            onApply={(next) => {
              setSubject(next.subject);
              setBody(next.body);
            }}
          />
        )}
        <Input name="email-subject" label="Subject" required maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} />
        <Textarea name="email-body" label="Message" required rows={10} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
    </Modal>
  );
}
