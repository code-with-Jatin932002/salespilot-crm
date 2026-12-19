import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { AiDealHealthCard, AiHealthCell } from '@/components/crm/ai/AiDealHealth';
import DealsPage from '@/features/deals/DealsPage';
import { AiSettingsTab } from '@/features/settings/AiSettingsTab';
import { aiApi, dealsApi, teamApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { AiDealHealthResult, AiSettingsView, Deal } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    aiApi: { ...mod.aiApi, dealHealth: vi.fn(), generateDealHealth: vi.fn(), settings: vi.fn(), updateSettings: vi.fn() },
    dealsApi: { ...mod.dealsApi, list: vi.fn(), board: vi.fn(), update: vi.fn(), changeStage: vi.fn() },
    teamApi: { ...mod.teamApi, list: vi.fn() },
  };
});
const readHealth = vi.mocked(aiApi.dealHealth);
const generate = vi.mocked(aiApi.generateDealHealth);
const settings = vi.mocked(aiApi.settings);
const updateSettings = vi.mocked(aiApi.updateSettings);
const listDeals = vi.mocked(dealsApi.list);
const dealWrites = [vi.mocked(dealsApi.update), vi.mocked(dealsApi.changeStage)];

const READY: AiDealHealthResult = {
  status: 'READY',
  health: {
    healthScore: 74,
    healthCategory: 'HEALTHY',
    overallAssessment: 'Moving well after a successful demo.',
    positiveSignals: ['Demo completed'],
    riskFactors: ['No decision maker identified'],
    missingInformation: ['No budget approval'],
    reasonsForScore: ['Recent meeting and an open follow-up.'],
    recommendedNextSteps: ['Send the proposal'],
    suggestedFollowUp: { action: 'Call to review the proposal', timing: 'next week' },
    closingRisks: ['Close date is near'],
  },
  generatedAt: new Date().toISOString(),
  stale: false,
  cached: true,
  canRecalculate: true,
  closed: false,
};
const NONE: AiDealHealthResult = { status: 'NONE', health: null, generatedAt: null, stale: false, cached: false, canRecalculate: true, closed: false };

beforeEach(() => {
  for (const m of [readHealth, generate, settings, updateSettings, listDeals, ...dealWrites]) m.mockReset();
  vi.mocked(teamApi.list).mockResolvedValue({ items: [], meta: { page: 1, limit: 100, total: 0, totalPages: 1 } } as never);
});

describe('AiDealHealthCard', () => {
  it('shows score, category, assessment, signals, risks, missing information and next steps as text', async () => {
    readHealth.mockResolvedValue(READY);
    render(<AiDealHealthCard dealId="d1" />);
    expect(await screen.findByLabelText('Health 74 out of 100')).toBeInTheDocument();
    expect(screen.getByText('74 · Healthy')).toBeInTheDocument();
    for (const t of ['Moving well after a successful demo.', 'Demo completed', 'No decision maker identified', 'No budget approval', 'Recent meeting and an open follow-up.', 'Send the proposal', 'Close date is near', 'Call to review the proposal']) {
      expect(screen.getByText(t)).toBeInTheDocument();
    }
    expect(screen.getByText(/calculated .*ago/i)).toBeInTheDocument();
    expect(screen.getByText(/not a prediction that the deal will be won or lost/i)).toBeInTheDocument();
    expect(screen.queryByText(/out of date/i)).not.toBeInTheDocument();
    expect(generate).not.toHaveBeenCalled();
  });

  it('starts empty and analyses on request, without touching the deal', async () => {
    readHealth.mockResolvedValue(NONE);
    generate.mockResolvedValue({ ...READY, cached: false });
    render(<AiDealHealthCard dealId="d1" />);
    await userEvent.click(await screen.findByRole('button', { name: /analyse deal health/i }));
    expect(await screen.findByText('74 · Healthy')).toBeInTheDocument();
    expect(generate).toHaveBeenCalledWith('d1', false, expect.any(AbortSignal));
    for (const w of dealWrites) expect(w).not.toHaveBeenCalled();
  });

  it('marks a stale analysis and recalculates with force', async () => {
    readHealth.mockResolvedValue({ ...READY, stale: true });
    generate.mockResolvedValue({ ...READY, cached: false, health: { ...READY.health!, healthScore: 35, healthCategory: 'CRITICAL' } });
    render(<AiDealHealthCard dealId="d1" />);
    expect(await screen.findByText(/out of date/i)).toBeInTheDocument();
    expect(screen.getByText(/this deal has changed/i)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: /^recalculate$/i })[0]);
    expect(await screen.findByText('35 · Critical')).toBeInTheDocument();
    expect(generate).toHaveBeenCalledWith('d1', true, expect.any(AbortSignal));
  });

  it('shows the error with a retry when analysis fails', async () => {
    readHealth.mockResolvedValue(NONE);
    generate.mockRejectedValueOnce({ isAxiosError: true, response: { status: 503, data: { error: { message: 'The AI service is not available right now.' } } } });
    render(<AiDealHealthCard dealId="d1" />);
    await userEvent.click(await screen.findByRole('button', { name: /analyse deal health/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/not available/i);
    generate.mockResolvedValueOnce({ ...READY, cached: false });
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText('74 · Healthy')).toBeInTheDocument();
  });

  it('shows a load error (e.g. AI unavailable) with Try again', async () => {
    readHealth.mockRejectedValueOnce({ isAxiosError: true, response: { status: 503, data: { error: { message: 'The AI service is not available right now.' } } } });
    readHealth.mockResolvedValueOnce(NONE);
    render(<AiDealHealthCard dealId="d1" />);
    expect(await screen.findByText(/not available/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByRole('button', { name: /analyse deal health/i })).toBeInTheDocument();
  });

  it('is read-only for people who cannot edit the deal, and explains closed deals', async () => {
    readHealth.mockResolvedValue({ ...READY, canRecalculate: false });
    const { unmount } = render(<AiDealHealthCard dealId="d1" />);
    await screen.findByText('74 · Healthy');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    unmount();

    readHealth.mockResolvedValue({ ...NONE, canRecalculate: false, closed: true });
    render(<AiDealHealthCard dealId="d2" />);
    expect(await screen.findByText(/only calculated for open deals/i)).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('AiHealthCell', () => {
  it('analyses from the list without opening the row; shows "—" for closed or read-only deals', async () => {
    generate.mockResolvedValue({ ...READY, cached: false });
    const rowClick = vi.fn();
    const { unmount } = render(
      <div onClick={rowClick}>
        <AiHealthCell deal={{ id: 'd1', stage: 'QUALIFIED' }} canAnalyse />
      </div>,
    );
    await userEvent.click(screen.getByRole('button', { name: /calculate ai deal health/i }));
    expect(await screen.findByText('74 · Healthy')).toBeInTheDocument();
    expect(rowClick).not.toHaveBeenCalled();
    unmount();

    render(
      <>
        <AiHealthCell deal={{ id: 'd2', stage: 'WON' }} canAnalyse />
        <AiHealthCell deal={{ id: 'd3', stage: 'NEW' }} canAnalyse={false} />
      </>,
    );
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('Deals list AI Health column', () => {
  const deal = (over: Partial<Deal>): Deal =>
    ({
      id: 'd1', title: 'Client Co rollout', description: null, value: 1000, baseValue: 1000, currency: 'USD', stage: 'QUALIFIED', expectedCloseDate: null,
      contactId: null, contact: null, leadId: null, lead: null, ownerId: 'u1', owner: null, closedAt: null, lostReason: null,
      aiHealthScore: null, aiHealthLabel: null, aiHealthAt: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
      ...over,
    }) as Deal;

  function renderPage(health: boolean) {
    const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { DEAL_HEALTH: health } } } };
    const store = makeStore({
      auth: { status: 'authenticated', session: makeSession({ permissions: ['deals:read:all', 'deals:update:all', 'ai:use'], organization: org }) },
      ui: { sidebarCollapsed: false, mobileNavOpen: false },
    });
    listDeals.mockResolvedValue({
      items: [deal({ id: 'd1', title: 'Strong deal', aiHealthScore: 81, aiHealthLabel: 'HEALTHY', aiHealthAt: new Date().toISOString() }), deal({ id: 'd2', title: 'New deal' })],
      meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
    } as never);
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/deals?view=list']}>
          <DealsPage />
        </MemoryRouter>
      </Provider>,
    );
  }

  it('shows a sortable health column when deal health is on', async () => {
    renderPage(true);
    expect(await screen.findByText('81 · Healthy')).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toContain('AI Health');
    expect(screen.getByRole('button', { name: /calculate ai deal health/i })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('columnheader', { name: /ai health/i }).querySelector('button') ?? screen.getByRole('columnheader', { name: /ai health/i }));
    await waitFor(() => expect(listDeals).toHaveBeenLastCalledWith(expect.objectContaining({ sortBy: 'aiHealthScore' })));
    for (const w of dealWrites) expect(w).not.toHaveBeenCalled();
  });

  it('hides it when deal health is off', async () => {
    renderPage(false);
    await screen.findAllByText('Strong deal');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).not.toContain('AI Health');
    expect(screen.queryByText('81 · Healthy')).not.toBeInTheDocument();
  });
});

describe('Settings → AI: deal health', () => {
  const VIEW: AiSettingsView = {
    enabled: true,
    features: { RECORD_SUMMARY: true, EMAIL_ASSIST: false, MEETING_ASSIST: false, LEAD_SCORING: true, DEAL_HEALTH: false, ASK_CRM: false },
    monthlyTokenLimit: 2_000_000,
    consentAcceptedAt: '2026-12-01T00:00:00.000Z',
    geminiConsentAcceptedAt: '2026-12-01T00:00:00.000Z',
    geminiConsentFeatures: ['LEAD_SCORING'],
    providerConfigured: true,
    providers: { GROQ: true, GEMINI: false },
    usage: { tokens: 0, requests: 0 },
  };

  it('asks for the Gemini notice for deal health even when lead scoring already has it, and warns when Gemini is missing', async () => {
    settings.mockResolvedValue(VIEW);
    updateSettings.mockResolvedValue({ ...VIEW, features: { ...VIEW.features, DEAL_HEALTH: true }, geminiConsentFeatures: ['LEAD_SCORING', 'DEAL_HEALTH'] });
    const store = makeStore({ auth: { status: 'authenticated', session: makeSession({ permissions: ['ai:manage'] }) }, ui: { sidebarCollapsed: false, mobileNavOpen: false } });
    render(
      <Provider store={store}>
        <AiSettingsTab />
      </Provider>,
    );
    const toggle = await screen.findByRole('checkbox', { name: /ai deal health/i });
    expect(toggle).not.toBeChecked(); // off by default
    expect(screen.queryByRole('checkbox', { name: /i understand/i })).not.toBeInTheDocument();
    await userEvent.click(toggle);
    expect(screen.getByText(/so deal health won't work yet/i)).toBeInTheDocument();
    const save = screen.getByRole('button', { name: /save/i });
    expect(save).toBeDisabled();

    await userEvent.click(screen.getByRole('checkbox', { name: /deal health sends a deal's details.*google gemini/i }));
    await userEvent.click(save);
    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings.mock.calls[0][0]).toMatchObject({ features: { DEAL_HEALTH: true, LEAD_SCORING: true }, acceptGeminiTerms: true });
  });
});
