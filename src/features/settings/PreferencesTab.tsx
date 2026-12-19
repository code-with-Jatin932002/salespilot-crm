import { useState } from 'react';
import toast from 'react-hot-toast';
import { Button, Card, ErrorState, Skeleton } from '@/components/common';
import { Select } from '@/components/forms/Field';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { settingsApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { patchUser } from '@/store/authSlice';
import { cn } from '@/utils/cn';

interface Prefs {
  defaultTaskView: 'list' | 'calendar';
  dashboardRange: '30d' | '90d' | '12m' | 'all';
  emailNotifications: boolean;
  taskReminders: boolean;
  weeklyDigest: boolean;
}
const DEFAULTS: Prefs = { defaultTaskView: 'list', dashboardRange: '12m', emailNotifications: true, taskReminders: true, weeklyDigest: false };

function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-6 py-3.5 first:pt-0 last:pb-0">
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="block text-[13px] text-muted">{description}</span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={cn('relative mt-0.5 h-6 w-11 shrink-0 rounded-full transition-colors', checked ? 'bg-brand-600' : 'bg-slate-300')}
      >
        <span className={cn('absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform', checked && 'translate-x-5')} />
      </button>
    </label>
  );
}

function PreferencesForm({ initial }: { initial: Prefs }) {
  const dispatch = useAppDispatch();
  const [prefs, setPrefs] = useState<Prefs>(initial);
  const [saved, setSaved] = useState<Prefs>(initial);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(prefs) !== JSON.stringify(saved);
  const set = <K extends keyof Prefs>(k: K, v: Prefs[K]) => setPrefs((p) => ({ ...p, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const result = await settingsApi.savePreferences({ ...prefs });
      setSaved(prefs);
      dispatch(patchUser({ preferences: result }));
      toast.success('Preferences saved');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Workspace defaults" subtitle="How SalesPilot opens for you.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Default task view"
            value={prefs.defaultTaskView}
            onChange={(e) => set('defaultTaskView', e.target.value as Prefs['defaultTaskView'])}
            options={[
              { value: 'list', label: 'List' },
              { value: 'calendar', label: 'Calendar' },
            ]}
          />
          <Select
            label="Dashboard date range"
            value={prefs.dashboardRange}
            onChange={(e) => set('dashboardRange', e.target.value as Prefs['dashboardRange'])}
            options={[
              { value: '30d', label: 'Last 30 days' },
              { value: '90d', label: 'Last 90 days' },
              { value: '12m', label: 'Last 12 months' },
              { value: 'all', label: 'All time' },
            ]}
          />
        </div>
      </Card>
      <Card title="Notifications" subtitle="In the app and by email.">
        <div className="divide-y divide-line">
          <Toggle checked={prefs.emailNotifications} onChange={(v) => set('emailNotifications', v)} label="Email notifications" description="Email me when a lead, deal or task is assigned to me. Reminders are emailed too." />
          <Toggle checked={prefs.taskReminders} onChange={(v) => set('taskReminders', v)} label="Task reminders" description="One hour before a task is due and when it becomes overdue." />
          <Toggle checked={prefs.weeklyDigest} onChange={(v) => set('weeklyDigest', v)} label="Weekly digest" description="A summary of your pipeline and tasks on Monday morning." />
        </div>
      </Card>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={!dirty || saving} onClick={() => setPrefs(saved)}>
          Discard
        </Button>
        <Button onClick={save} loading={saving} disabled={!dirty}>
          Save preferences
        </Button>
      </div>
    </div>
  );
}

export function PreferencesTab() {
  const q = useQuery(() => settingsApi.get(), []);
  if (q.loading) return <Skeleton className="h-80 w-full rounded-[14px]" />;
  if (q.error || !q.data) return <ErrorState message={q.error ?? 'Unable to load preferences'} onRetry={q.refetch} className="card" />;
  return <PreferencesForm initial={{ ...DEFAULTS, ...(q.data.preferences as Partial<Prefs>) }} />;
}
