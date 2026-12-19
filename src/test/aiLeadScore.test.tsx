import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { AiLeadScoreCard, AiScoreCell } from '@/components/crm/ai/AiLeadScore';
import LeadsPage from '@/features/leads/LeadsPage';
import { AiSettingsTab } from '@/features/settings/AiSettingsTab';
import { aiApi, leadsApi, teamApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { AiLeadScoreResult, AiSettingsView, Lead } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    aiApi: { ...mod.aiApi, leadScore: vi.fn(), generateLeadScore: vi.fn(), settings: vi.fn(), updateSettings: vi.fn() },
    leadsApi: { ...mod.leadsApi, list: vi.fn(), update: vi.fn() },
    teamApi: { ...mod.teamApi, list: vi.fn() },
  };
});
const readScore = vi.mocked(aiApi.leadScore);
const generate = vi.mocked(aiApi.generateLeadScore);
const settings = vi.mocked(aiApi.settings);
const updateSettings = vi.mocked(aiApi.updateSettings);
const listLeads = vi.mocked(leadsApi.list);
const updateLead = vi.mocked(leadsApi.update);

const READY: AiLeadScoreResult = {
  status: 'READY',
  score: {
    score: 82,
    category: 'HOT',
    reasons: ['Qualified with a stated budget.'],
    buyingSignals: ['Asked for pricing'],
    missingInformation: ['No decision timeline'],
    recommendedNextAction: 'Send the pricing proposal.',
  },
  generatedAt: new Date().toISOString(),
  stale: false,
  cached: true,
  canRecalculate: true,
};
const NONE: AiLeadScoreResult = { status: 'NONE', score: null, generatedAt: null, stale: false, cached: false, canRecalculate: true };

beforeEach(() => {
  for (const m of [readScore, generate, settings, updateSettings, listLeads, updateLead]) m.mockReset();
  vi.mocked(teamApi.list).mockResolvedValue({ items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } } as never);
});

describe('AiLeadScoreCard', () => {
  it('shows the score, category, reasons, signals, missing information and next action as text', async () => {
    readScore.mockResolvedValue(READY);
    render(<AiLeadScoreCard leadId="l1" />);
    expect(await screen.findByLabelText('Score 82 out of 100')).toBeInTheDocument();
    expect(screen.getByText('82 · Hot')).toBeInTheDocument();
    for (const t of ['Qualified with a stated budget.', 'Asked for pricing', 'No decision timeline', 'Send the pricing proposal.']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByText(/calculated .*ago/i)).toBeInTheDocument();
    expect(screen.getByText(/not a prediction or guarantee/i)).toBeInTheDocument();
    expect(screen.queryByText(/out of date/i)).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('{');
  });

  it('calculates a first score from the empty state', async () => {
    readScore.mockResolvedValue(NONE);
    generate.mockResolvedValue({ ...READY, cached: false });
    render(<AiLeadScoreCard leadId="l1" />);
    await userEvent.click(await screen.findByRole('button', { name: /calculate ai score/i }));
    expect(generate).toHaveBeenCalledWith('l1', false, expect.any(AbortSignal));
    expect(await screen.findByText('82 · Hot')).toBeInTheDocument();
  });

  it('flags a stale score and recalculates on request', async () => {
    readScore.mockResolvedValue({ ...READY, stale: true });
    generate.mockResolvedValue({ ...READY, cached: false, score: { ...READY.score!, score: 55, category: 'MODERATE' } });
    render(<AiLeadScoreCard leadId="l1" />);
    expect(await screen.findByText(/out of date/i)).toBeInTheDocument();
    expect(screen.getByText(/changed since the score was calculated/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /recalculate score/i }));
    expect(generate).toHaveBeenCalledWith('l1', true, expect.any(AbortSignal));
    expect(await screen.findByText('55 · Moderate')).toBeInTheDocument();
    expect(screen.queryByText(/out of date/i)).not.toBeInTheDocument();
  });

  it('shows a calculation error with retry', async () => {
    readScore.mockResolvedValue(NONE);
    generate.mockRejectedValueOnce(new Error('The AI service is busy. Please try again in a minute.')).mockResolvedValueOnce(READY);
    render(<AiLeadScoreCard leadId="l1" />);
    await userEvent.click(await screen.findByRole('button', { name: /calculate ai score/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI service is busy');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('82 · Hot')).toBeInTheDocument();
  });

  it('shows a load error with retry, and hides recalculation for read-only users', async () => {
    readScore.mockRejectedValueOnce(new Error('AI features are turned off')).mockResolvedValueOnce({ ...READY, canRecalculate: false });
    render(<AiLeadScoreCard leadId="l1" />);
    expect(await screen.findByText('AI features are turned off')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /retry|try again/i }));
    expect(await screen.findByText('82 · Hot')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /recalculate/i })).not.toBeInTheDocument();
  });

  it('read-only users see an empty state without a calculate button', async () => {
    readScore.mockResolvedValue({ ...NONE, canRecalculate: false });
    render(<AiLeadScoreCard leadId="l1" />);
    expect(await screen.findByText(/has not been scored yet/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /calculate/i })).not.toBeInTheDocument();
  });
});

describe('AiScoreCell', () => {
  const unscored = { id: 'l1', aiScore: null, aiScoreLabel: null, aiScoredAt: null };

  it('shows a saved score', () => {
    render(<AiScoreCell lead={{ id: 'l1', aiScore: 45, aiScoreLabel: 'MODERATE', aiScoredAt: new Date().toISOString() }} canScore />);
    expect(screen.getByText('45 · Moderate')).toBeInTheDocument();
  });

  it('scores one lead with a loading state, an error and a retry, without opening the row', async () => {
    const rowClick = vi.fn();
    let fail!: (e: Error) => void;
    generate.mockReturnValueOnce(new Promise((_, reject) => (fail = reject))).mockResolvedValueOnce({ ...READY, score: { ...READY.score!, score: 30, category: 'COLD' } });
    render(
      <div onClick={rowClick}>
        <AiScoreCell lead={unscored} canScore />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: /calculate ai score/i }));
    expect(screen.getByText(/scoring/i)).toBeInTheDocument();
    fail(new Error('AI is turned off'));
    await userEvent.click(await screen.findByRole('button', { name: /retry ai score: ai is turned off/i }));
    expect(await screen.findByText('30 · Cold')).toBeInTheDocument();
    expect(generate).toHaveBeenNthCalledWith(1, 'l1', false);
    expect(rowClick).not.toHaveBeenCalled();
  });

  it('offers nothing to users who cannot edit the lead', () => {
    render(<AiScoreCell lead={unscored} canScore={false} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Leads list AI Score column', () => {
  const lead = (over: Partial<Lead>): Lead =>
    ({
      id: 'l1', firstName: 'Jane', lastName: 'Buyer', email: null, phone: null, company: 'Client Co', jobTitle: null, industry: null, source: 'REFERRAL',
      budget: null, requirements: null, status: 'NEW', priority: 'MEDIUM', assignedToId: 'u1', assignedTo: null, createdById: 'u1', contactId: null,
      contact: null, convertedAt: null, aiScore: null, aiScoreLabel: null, aiScoredAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      ...over,
    }) as Lead;

  function renderPage(scoring: boolean) {
    const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { RECORD_SUMMARY: false, EMAIL_ASSIST: false, MEETING_ASSIST: false, LEAD_SCORING: scoring } } } };
    const store = makeStore({
      auth: { status: 'authenticated', session: makeSession({ permissions: ['leads:read:all', 'leads:update:all', 'ai:use'], organization: org }) },
      ui: { sidebarCollapsed: false, mobileNavOpen: false },
    });
    listLeads.mockResolvedValue({
      items: [lead({ id: 'l1', firstName: 'Hot', aiScore: 91, aiScoreLabel: 'HOT', aiScoredAt: new Date().toISOString() }), lead({ id: 'l2', firstName: 'New' })],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    } as never);
    render(
      <Provider store={store}>
        <MemoryRouter>
          <LeadsPage />
        </MemoryRouter>
      </Provider>,
    );
  }

  it('shows the score column when lead scoring is on', async () => {
    renderPage(true);
    expect(await screen.findByText('91 · Hot')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toContain('AI Score');
    expect(screen.getByRole('button', { name: /calculate ai score/i })).toBeInTheDocument();
    expect(updateLead).not.toHaveBeenCalled();
  });

  it('hides it when lead scoring is off', async () => {
    renderPage(false);
    await screen.findAllByText('Client Co');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).not.toContain('AI Score');
    expect(screen.queryByText('91 · Hot')).not.toBeInTheDocument();
  });
});

describe('Settings → AI: lead scoring', () => {
  const VIEW: AiSettingsView = {
    enabled: true,
    features: { RECORD_SUMMARY: true, EMAIL_ASSIST: false, MEETING_ASSIST: false, LEAD_SCORING: false, DEAL_HEALTH: false, ASK_CRM: false },
    monthlyTokenLimit: 2_000_000,
    consentAcceptedAt: '2026-12-01T00:00:00.000Z',
    geminiConsentAcceptedAt: null,
    providerConfigured: true,
    providers: { GROQ: true, GEMINI: false },
    usage: { tokens: 0, requests: 0 },
  };

  it('asks for the Gemini data notice before turning lead scoring on, and warns when Gemini is not configured', async () => {
    settings.mockResolvedValue(VIEW);
    updateSettings.mockResolvedValue({ ...VIEW, features: { ...VIEW.features, LEAD_SCORING: true }, geminiConsentAcceptedAt: new Date().toISOString() });
    const store = makeStore({ auth: { status: 'authenticated', session: makeSession({ permissions: ['ai:manage'] }) }, ui: { sidebarCollapsed: false, mobileNavOpen: false } });
    render(
      <Provider store={store}>
        <AiSettingsTab />
      </Provider>,
    );
    const toggle = await screen.findByRole('checkbox', { name: /ai lead scoring/i });
    await userEvent.click(toggle);
    expect(screen.getByText(/gemini isn't configured on this server/i)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: /save/i });
    expect(save).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox', { name: /sends a lead's details.*google gemini/i }));
    await userEvent.click(save);
    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings.mock.calls[0][0]).toMatchObject({ features: { LEAD_SCORING: true }, acceptGeminiTerms: true });
    expect(updateSettings.mock.calls[0][0]).not.toHaveProperty('acceptTerms');
  });
});
