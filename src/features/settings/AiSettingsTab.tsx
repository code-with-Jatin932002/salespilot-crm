import { useState } from 'react';
import toast from 'react-hot-toast';
import { AlertTriangle, Sparkles } from 'lucide-react';
import { Button, Card, ErrorState, Skeleton } from '@/components/common';
import { Input } from '@/components/forms/Field';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { aiApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { reloadSession } from '@/store/authSlice';
import type { AiSettingsView } from '@/types';

/** Organization admins turn AI on or off, choose features and set the monthly budget. */
export function AiSettingsTab() {
  const q = useQuery(() => aiApi.settings(), []);
  if (q.error) return <ErrorState message={q.error} onRetry={q.refetch} className="card" />;
  if (!q.data) return <Skeleton className="h-80 w-full rounded-[14px]" />;
  return <AiSettingsForm initial={q.data} onSaved={(v) => q.setData(v)} />;
}

const checkbox = 'mt-0.5 h-4 w-4 rounded border-line-strong text-brand-600 focus:ring-brand-500';
const fmt = (n: number) => n.toLocaleString();

function AiSettingsForm({ initial, onSaved }: { initial: AiSettingsView; onSaved: (v: AiSettingsView) => void }) {
  const dispatch = useAppDispatch();
  const [enabled, setEnabled] = useState(initial.enabled);
  const [summary, setSummary] = useState(initial.features.RECORD_SUMMARY);
  const [emailAssist, setEmailAssist] = useState(initial.features.EMAIL_ASSIST);
  const [meetingAssist, setMeetingAssist] = useState(initial.features.MEETING_ASSIST);
  const [leadScoring, setLeadScoring] = useState(initial.features.LEAD_SCORING);
  const [dealHealth, setDealHealth] = useState(initial.features.DEAL_HEALTH);
  const [askCrm, setAskCrm] = useState(initial.features.ASK_CRM);
  const [limit, setLimit] = useState(String(initial.monthlyTokenLimit));
  const [accepted, setAccepted] = useState(false);
  const [saving, setSaving] = useState(false);

  const needsConsent = enabled && !initial.consentAcceptedAt;
  const [geminiAccepted, setGeminiAccepted] = useState(false);
  // The Gemini notice is accepted per Gemini feature (older settings: lead scoring only).
  const geminiAcceptedFor = initial.geminiConsentFeatures ?? (initial.geminiConsentAcceptedAt ? ['LEAD_SCORING'] : []);
  const geminiPending = [
    ...(leadScoring && !geminiAcceptedFor.includes('LEAD_SCORING') ? ['lead scoring'] : []),
    ...(dealHealth && !geminiAcceptedFor.includes('DEAL_HEALTH') ? ['deal health'] : []),
  ];
  const needsGeminiConsent = enabled && geminiPending.length > 0;
  const geminiMissing = Boolean(initial.providers && !initial.providers.GEMINI);
  const limitValid = /^\d+$/.test(limit) && Number(limit) <= 1_000_000_000;
  const canSave = limitValid && (!needsConsent || accepted) && (!needsGeminiConsent || geminiAccepted);
  const used = initial.usage.tokens;
  const pct = initial.monthlyTokenLimit > 0 ? Math.min(100, Math.round((used / initial.monthlyTokenLimit) * 100)) : 100;

  const save = async () => {
    setSaving(true);
    try {
      const view = await aiApi.updateSettings({
        enabled,
        features: { RECORD_SUMMARY: summary, EMAIL_ASSIST: emailAssist, MEETING_ASSIST: meetingAssist, LEAD_SCORING: leadScoring, DEAL_HEALTH: dealHealth, ASK_CRM: askCrm },
        monthlyTokenLimit: Number(limit),
        ...(needsConsent ? { acceptTerms: true as const } : {}),
        ...(needsGeminiConsent ? { acceptGeminiTerms: true as const } : {}),
      });
      onSaved(view);
      setAccepted(false);
      setGeminiAccepted(false);
      // Members get the new switches through their session.
      await dispatch(reloadSession());
      toast.success('AI settings saved');
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {!initial.providerConfigured && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          The AI provider isn't configured on this server yet, so AI features won't work even when turned on.
        </div>
      )}

      <Card title={<span className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-brand-600" /> AI features</span>} subtitle="Off by default. Only organization admins can change these settings.">
        <div className="space-y-5">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" className={checkbox} checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
            <span>
              <span className="font-medium text-ink">Turn on AI for this organization</span>
              <span className="block text-[13px] text-muted">Members can use the features selected below on the records they can already see.</span>
            </span>
          </label>

          <fieldset className="space-y-3 border-l-2 border-line pl-4" disabled={!enabled}>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className={checkbox} checked={summary} onChange={(e) => setSummary(e.target.checked)} />
              <span>
                <span className="font-medium text-ink">AI record summaries</span>
                <span className="block text-[13px] text-muted">A summary card on lead, contact and deal pages.</span>
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className={checkbox} checked={emailAssist} onChange={(e) => setEmailAssist(e.target.checked)} />
              <span>
                <span className="font-medium text-ink">AI Email Assistant</span>
                <span className="block text-[13px] text-muted">
                  Draft, rewrite and suggest subjects in the lead and contact email composer. It never sends: people still review and click Send.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className={checkbox} checked={meetingAssist} onChange={(e) => setMeetingAssist(e.target.checked)} />
              <span>
                <span className="font-medium text-ink">AI Meeting Assistant</span>
                <span className="block text-[13px] text-muted">
                  Summarise meeting notes and suggest tasks and deal stage changes when logging a meeting. Nothing is created or changed until someone confirms it.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className={checkbox} checked={leadScoring} onChange={(e) => setLeadScoring(e.target.checked)} />
              <span>
                <span className="font-medium text-ink">AI Lead Scoring</span>
                <span className="block text-[13px] text-muted">
                  A 0–100 score with reasons on leads, calculated by Google Gemini when someone clicks Score. It never changes the lead.
                </span>
                {leadScoring && geminiMissing && (
                  <span className="mt-1 block text-[13px] text-amber-800">Gemini isn't configured on this server (GEMINI_API_KEY and GEMINI_MODEL), so scoring won't work yet.</span>
                )}
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className={checkbox} checked={dealHealth} onChange={(e) => setDealHealth(e.target.checked)} />
              <span>
                <span className="font-medium text-ink">AI Deal Health</span>
                <span className="block text-[13px] text-muted">
                  A 0–100 health score for open deals with risks, missing information and suggested next steps, calculated by Google Gemini when someone asks.
                  It never changes the deal or its tasks.
                </span>
                {dealHealth && geminiMissing && (
                  <span className="mt-1 block text-[13px] text-amber-800">Gemini isn't configured on this server (GEMINI_API_KEY and GEMINI_MODEL), so deal health won't work yet.</span>
                )}
              </span>
            </label>
            <label className="flex items-start gap-3 text-sm">
              <input type="checkbox" className={checkbox} checked={askCrm} onChange={(e) => setAskCrm(e.target.checked)} />
              <span>
                <span className="font-medium text-ink">Ask Your CRM</span>
                <span className="block text-[13px] text-muted">
                  A chat assistant that answers questions from the CRM records each member can already see, with links to the records. Read-only: it never
                  creates, changes or deletes anything.
                </span>
              </span>
            </label>
          </fieldset>

          {needsConsent && (
            <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-[13px] text-ink-2">
              <input type="checkbox" className={checkbox} checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
              <span>
                I understand that, when someone uses an AI feature, the record's details, timeline, notes and tasks (and, for the email assistant, the
                draft being written, or the meeting notes; for Ask Your CRM, the question and the member's matching records and totals) are sent to our AI
                provider (Groq) to generate the result. Email addresses and phone numbers are removed first.
                Nothing is sent to the provider until a member clicks an AI button.
              </span>
            </label>
          )}
          {needsGeminiConsent && (
            <label className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-[13px] text-ink-2">
              <input type="checkbox" className={checkbox} checked={geminiAccepted} onChange={(e) => setGeminiAccepted(e.target.checked)} />
              <span>
                I understand that {geminiPending.join(' and ')} sends a {geminiPending.length > 1 ? "lead's or deal's" : geminiPending[0] === 'deal health' ? "deal's" : "lead's"}{' '}
                details, timeline and notes, and aggregated conversion rates, to Google Gemini. Email addresses and phone numbers are not sent. On Google's free tier,
                Google may use this data to improve its products, so use a paid Gemini plan for real customer data.
              </span>
            </label>
          )}
        </div>
      </Card>

      <Card title="Monthly budget" subtitle="AI requests stop for the rest of the month once the organization reaches this many tokens.">
        <div className="space-y-4">
          <Input
            className="w-56"
            label="Tokens per month"
            type="number"
            min={0}
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            error={limitValid ? undefined : 'Enter a whole number up to 1,000,000,000'}
          />
          <div>
            <div className="mb-1 flex justify-between text-[13px] text-muted">
              <span>Used this month</span>
              <span className="tabular-nums">
                {fmt(used)} / {fmt(initial.monthlyTokenLimit)} tokens · {fmt(initial.usage.requests)} requests
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="AI budget used">
              <div className={pct >= 90 ? 'h-full bg-rose-500' : 'h-full bg-brand-500'} style={{ width: `${pct}%` }} />
            </div>
          </div>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button onClick={() => void save()} loading={saving} disabled={!canSave}>
          Save AI settings
        </Button>
      </div>
    </div>
  );
}
