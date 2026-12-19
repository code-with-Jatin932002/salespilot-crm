import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { AiSummaryCard } from '@/components/crm/ai/AiSummaryCard';
import { useAuth } from '@/hooks/useAuth';
import { aiApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { AiSummaryResult, MeResponse } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return { ...mod, aiApi: { ...mod.aiApi, summary: vi.fn(), generateSummary: vi.fn() } };
});
const summary = vi.mocked(aiApi.summary);
const generate = vi.mocked(aiApi.generateSummary);

const READY: AiSummaryResult = {
  status: 'READY',
  summary: {
    overview: 'Interested buyer who asked for pricing.',
    currentStatus: 'Waiting for the proposal.',
    keyDiscussionPoints: ['Pricing for 25 seats'],
    importantUpdates: [],
    pendingCommitments: ['Send the pricing proposal'],
    potentialRisks: ['No reply for 10 days'],
    recommendedNextSteps: ['Book a follow-up call'],
    limitedData: false,
  },
  openTasks: [{ id: 't1', title: 'Send proposal', status: 'PENDING', priority: 'HIGH', dueAt: '2020-01-01T10:00:00.000Z', overdue: true }],
  generatedAt: new Date().toISOString(),
  stale: false,
  cached: true,
  message: null,
};
const NONE: AiSummaryResult = { ...READY, status: 'NONE', summary: null, openTasks: [], generatedAt: null, cached: false };

beforeEach(() => {
  summary.mockReset();
  generate.mockReset();
});

describe('AiSummaryCard', () => {
  it('shows an empty state, then generates and displays the structured summary as text', async () => {
    summary.mockResolvedValue(NONE);
    generate.mockResolvedValue({ ...READY, cached: false });
    render(<AiSummaryCard recordType="LEAD" recordId="l1" />);

    const button = await screen.findByRole('button', { name: /generate ai summary/i });
    await userEvent.click(button);
    expect(generate).toHaveBeenCalledWith('LEAD', 'l1', false, expect.any(AbortSignal));

    expect(await screen.findByText('Interested buyer who asked for pricing.')).toBeInTheDocument();
    expect(screen.getByText('Waiting for the proposal.')).toBeInTheDocument();
    expect(screen.getByText('Pricing for 25 seats')).toBeInTheDocument();
    expect(screen.getByText('No reply for 10 days')).toBeInTheDocument();
    expect(screen.getByText('Send proposal')).toBeInTheDocument();
    expect(screen.getByText(/Overdue/)).toBeInTheDocument();
    // Empty sections are hidden; no raw JSON anywhere.
    expect(screen.queryByText(/important updates/i)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('{');
  });

  it('shows the saved summary with its time, and regenerates on request', async () => {
    summary.mockResolvedValue(READY);
    generate.mockResolvedValue({ ...READY, cached: false, summary: { ...READY.summary!, overview: 'Fresh overview.' } });
    render(<AiSummaryCard recordType="DEAL" recordId="d1" />);

    expect(await screen.findByText(/generated .*ago/i)).toBeInTheDocument();
    expect(screen.queryByText(/out of date/i)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /regenerate/i }));
    expect(generate).toHaveBeenCalledWith('DEAL', 'd1', true, expect.any(AbortSignal));
    expect(await screen.findByText('Fresh overview.')).toBeInTheDocument();
  });

  it('flags a stale summary and offers to update it', async () => {
    summary.mockResolvedValue({ ...READY, stale: true });
    generate.mockResolvedValue({ ...READY, cached: false });
    render(<AiSummaryCard recordType="CONTACT" recordId="c1" />);

    expect(await screen.findByText(/out of date/i)).toBeInTheDocument();
    expect(screen.getByText(/has changed since the summary was generated/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Update' }));
    await waitFor(() => expect(screen.queryByText(/out of date/i)).not.toBeInTheDocument());
  });

  it('shows the error and lets the user try again', async () => {
    summary.mockResolvedValue(NONE);
    generate.mockRejectedValueOnce(new Error('The AI took too long to answer. Please try again.')).mockResolvedValueOnce({ ...READY, cached: false });
    render(<AiSummaryCard recordType="LEAD" recordId="l1" />);

    await userEvent.click(await screen.findByRole('button', { name: /generate ai summary/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI took too long to answer');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('Interested buyer who asked for pricing.')).toBeInTheDocument();
  });

  it('explains when there is not enough history, without offering to generate', async () => {
    summary.mockResolvedValue({ ...NONE, status: 'INSUFFICIENT_DATA', message: "There isn't enough history on this record to summarize yet." });
    render(<AiSummaryCard recordType="LEAD" recordId="l1" />);
    expect(await screen.findByText(/enough history/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /generate ai summary/i })).toBeDisabled();
  });

  it('shows a load error with a retry', async () => {
    summary.mockRejectedValueOnce(new Error('AI features are turned off')).mockResolvedValueOnce(NONE);
    render(<AiSummaryCard recordType="LEAD" recordId="l1" />);
    expect(await screen.findByText('AI features are turned off')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(await screen.findByRole('button', { name: /generate ai summary/i })).toBeInTheDocument();
  });
});

describe('aiOn', () => {
  const hook = (session: Partial<MeResponse>) => {
    const store = makeStore({ auth: { status: 'authenticated', session: makeSession(session) }, ui: { sidebarCollapsed: false, mobileNavOpen: false } });
    return renderHook(() => useAuth(), { wrapper: ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider> }).result.current;
  };
  const org = (ai: object) => ({ ...makeSession().organization!, settings: { ai } });

  it('is off unless the organization turned the feature on and the user has ai:use', () => {
    expect(hook({ permissions: ['ai:use'] }).aiOn('RECORD_SUMMARY')).toBe(false); // no settings = off
    expect(hook({ permissions: ['ai:use'], organization: org({ enabled: true, features: { RECORD_SUMMARY: false } }) }).aiOn('RECORD_SUMMARY')).toBe(false);
    expect(hook({ permissions: ['ai:use'], organization: org({ enabled: false, features: { RECORD_SUMMARY: true } }) }).aiOn('RECORD_SUMMARY')).toBe(false);
    expect(hook({ permissions: [], organization: org({ enabled: true, features: { RECORD_SUMMARY: true } }) }).aiOn('RECORD_SUMMARY')).toBe(false);
    expect(hook({ permissions: ['ai:use'], organization: org({ enabled: true, features: { RECORD_SUMMARY: true } }) }).aiOn('RECORD_SUMMARY')).toBe(true);
  });
});
