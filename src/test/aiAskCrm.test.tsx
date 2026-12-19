import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import AskCrmPage from '@/features/ask/AskCrmPage';
import { AskCrmWidget } from '@/features/ask/AskCrmWidget';
import { AiSettingsTab } from '@/features/settings/AiSettingsTab';
import { Sidebar } from '@/components/layout/Sidebar';
import { aiApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { AiSettingsView, AskMessage, AskReply } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    aiApi: {
      ...mod.aiApi,
      ask: vi.fn(),
      askConversations: vi.fn(),
      askConversation: vi.fn(),
      deleteAskConversation: vi.fn(),
      settings: vi.fn(),
      updateSettings: vi.fn(),
    },
  };
});
const askApi = vi.mocked(aiApi.ask);
const listApi = vi.mocked(aiApi.askConversations);
const getApi = vi.mocked(aiApi.askConversation);
const deleteApi = vi.mocked(aiApi.deleteAskConversation);
const settings = vi.mocked(aiApi.settings);
const updateSettings = vi.mocked(aiApi.updateSettings);

const LIMITS = { maxConversations: 30, maxMessages: 40, retentionDays: 90, maxMessageChars: 1000 };
const now = new Date().toISOString();
const msg = (over: Partial<AskMessage>): AskMessage => ({
  id: Math.random().toString(36).slice(2),
  role: 'ASSISTANT',
  content: '',
  createdAt: now,
  sources: [],
  suggestions: [],
  insufficientData: false,
  unverifiedFigures: [],
  ...over,
});
const reply = (answer: Partial<AskMessage>, question = 'Which tasks are overdue?', conversationId = 'c1'): AskReply => ({
  conversationId,
  title: question,
  userMessage: msg({ role: 'USER', content: question }),
  message: msg(answer),
});

function renderPage(on = true) {
  const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { ASK_CRM: on } } } };
  const store = makeStore({
    auth: { status: 'authenticated', session: makeSession({ permissions: ['ai:use', 'leads:read:own', 'deals:read:own'], organization: org }) },
    ui: { sidebarCollapsed: false, mobileNavOpen: false },
  });
  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={['/ask']}>
        <AskCrmPage />
      </MemoryRouter>
    </Provider>,
  );
}

beforeEach(() => {
  for (const m of [askApi, listApi, getApi, deleteApi, settings, updateSettings]) m.mockReset();
  listApi.mockResolvedValue({ items: [], limits: LIMITS });
});

describe('Ask Your CRM page', () => {
  it('explains when the feature is off and calls nothing', () => {
    renderPage(false);
    expect(screen.getByText(/ask your crm is turned off/i)).toBeInTheDocument();
    expect(listApi).not.toHaveBeenCalled();
  });

  it('shows the empty state with example questions and sends one', async () => {
    let resolve!: (r: AskReply) => void;
    askApi.mockReturnValue(new Promise((r) => (resolve = r)));
    renderPage();
    expect(await screen.findByText(/what would you like to know/i)).toBeInTheDocument();
    expect(screen.getByText(/can't create, edit or delete/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Which tasks are overdue?' }));
    expect(askApi).toHaveBeenCalledWith('Which tasks are overdue?', null, expect.any(AbortSignal));
    expect(screen.getByRole('status')).toHaveTextContent(/looking through your crm/i);
    resolve(reply({ content: 'One task is overdue: Call Alice back.' }));
    expect(await screen.findByText('One task is overdue: Call Alice back.')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows sources as links to the records, suggestions apart from facts, and data warnings', async () => {
    askApi.mockResolvedValue(
      reply({
        content: 'Big Rollout closes this month.',
        sources: [
          { type: 'DEAL', id: 'd1', label: 'Big Rollout', related: null },
          { type: 'LEAD', id: 'l1', label: 'Alice Admin (Alpha Co)', related: null },
          { type: 'CONTACT', id: 'c9', label: 'Carla Contact', related: null },
          { type: 'TASK', id: 't1', label: 'Call Alice back', related: { type: 'LEAD', id: 'l1' } },
          { type: 'TASK', id: 't2', label: 'Loose task', related: null },
        ],
        suggestions: ['Book a call with Alice this week'],
        insufficientData: true,
        unverifiedFigures: ['1234567'],
      }),
    );
    renderPage();
    await userEvent.type(await screen.findByLabelText(/ask a question/i), 'Which deals close this month?{Enter}');
    expect(await screen.findByText('Big Rollout closes this month.')).toBeInTheDocument();
    const hrefs = Object.fromEntries(screen.getAllByRole('link').map((a) => [a.textContent!.replace(/^\w+: /, ''), a.getAttribute('href')]));
    expect(hrefs).toEqual({
      'Big Rollout': '/deals/d1',
      'Alice Admin (Alpha Co)': '/leads/l1',
      'Carla Contact': '/contacts/c9',
      'Call Alice back': '/leads/l1',
      'Loose task': '/tasks',
    });
    expect(screen.getByText(/ai suggestions \(not crm data\)/i)).toBeInTheDocument();
    expect(screen.getByText('Book a call with Alice this week')).toBeInTheDocument();
    expect(screen.getByText(/may not be enough to fully answer/i)).toBeInTheDocument();
    expect(screen.getByText(/check these figures.*1234567/i)).toBeInTheDocument();
  });

  it('marks read-only replies', async () => {
    askApi.mockResolvedValue(reply({ content: "I can only answer questions about your CRM data, so I can't create, change or delete anything.", readOnlyNotice: true }, 'Delete all my leads'));
    renderPage();
    await userEvent.type(await screen.findByLabelText(/ask a question/i), 'Delete all my leads{Enter}');
    expect(await screen.findByText(/read-only assistant/i)).toBeInTheDocument();
  });

  it('shows an error with Retry, which sends the same question again', async () => {
    askApi.mockRejectedValueOnce({ isAxiosError: true, response: { status: 503, data: { error: { message: 'The AI service is not available right now.' } } } });
    askApi.mockResolvedValueOnce(reply({ content: 'You have 3 leads.' }, 'How many leads do I have?'));
    renderPage();
    await userEvent.type(await screen.findByLabelText(/ask a question/i), 'How many leads do I have?{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent(/not available/i);
    expect(screen.getByText('How many leads do I have?')).toBeInTheDocument(); // the question is kept
    await userEvent.click(screen.getByRole('button', { name: /retry/i }));
    expect(await screen.findByText('You have 3 leads.')).toBeInTheDocument();
    expect(askApi).toHaveBeenNthCalledWith(2, 'How many leads do I have?', null, expect.any(AbortSignal));
  });

  it('limits the input and does not send empty questions', async () => {
    renderPage();
    const box = await screen.findByLabelText(/ask a question/i);
    expect(box).toHaveAttribute('maxLength', '1000');
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
    await userEvent.type(box, '   {Enter}');
    expect(askApi).not.toHaveBeenCalled();
  });

  it('opens a past conversation, continues it, and deletes it after confirming', async () => {
    listApi.mockResolvedValue({ items: [{ id: 'c7', title: 'Pipeline check', createdAt: now, updatedAt: now, messageCount: 2 }], limits: LIMITS });
    getApi.mockResolvedValue({
      id: 'c7',
      title: 'Pipeline check',
      createdAt: now,
      updatedAt: now,
      messages: [msg({ role: 'USER', content: 'What is our pipeline?' }), msg({ content: 'Your open pipeline is 58,000 USD.' })],
    });
    askApi.mockResolvedValue(reply({ content: 'Two of them close this month.' }, 'Which close this month?', 'c7'));
    deleteApi.mockResolvedValue(null);
    renderPage();

    const history = screen.getAllByRole('complementary', { name: /conversation history/i })[0];
    await userEvent.click(await within(history).findByRole('button', { name: /^pipeline check/i }));
    expect(await screen.findByText('Your open pipeline is 58,000 USD.')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/ask a question/i), 'Which close this month?{Enter}');
    expect(await screen.findByText('Two of them close this month.')).toBeInTheDocument();
    expect(askApi).toHaveBeenCalledWith('Which close this month?', 'c7', expect.any(AbortSignal));

    await userEvent.click(within(history).getByRole('button', { name: /delete conversation: pipeline check/i }));
    await userEvent.click(await screen.findByRole('button', { name: /^delete$/i }));
    await waitFor(() => expect(deleteApi).toHaveBeenCalledWith('c7'));
    expect(await screen.findByText(/what would you like to know/i)).toBeInTheDocument();
    expect(screen.getByText(/only you can see your conversations/i)).toBeInTheDocument();
  });
});

describe('navigation and settings', () => {
  function renderSidebar(on: boolean) {
    const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { ASK_CRM: on } } } };
    const store = makeStore({
      auth: { status: 'authenticated', session: makeSession({ permissions: ['ai:use', 'reports:read:own'], organization: org }) },
      ui: { sidebarCollapsed: false, mobileNavOpen: false },
    });
    return render(
      <Provider store={store}>
        <MemoryRouter>
          <Sidebar />
        </MemoryRouter>
      </Provider>,
    );
  }

  it('shows "Ask Your CRM" in the sidebar only when the feature is on', () => {
    const { unmount } = renderSidebar(true);
    expect(screen.getAllByRole('link', { name: /ask your crm/i })[0]).toHaveAttribute('href', '/ask');
    unmount();
    renderSidebar(false);
    expect(screen.queryByRole('link', { name: /ask your crm/i })).not.toBeInTheDocument();
  });

  it('lets an admin turn it on in Settings → AI (off by default, no Gemini notice needed)', async () => {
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
    settings.mockResolvedValue(VIEW);
    updateSettings.mockResolvedValue({ ...VIEW, features: { ...VIEW.features, ASK_CRM: true } });
    const store = makeStore({ auth: { status: 'authenticated', session: makeSession({ permissions: ['ai:manage'] }) }, ui: { sidebarCollapsed: false, mobileNavOpen: false } });
    render(
      <Provider store={store}>
        <AiSettingsTab />
      </Provider>,
    );
    const toggle = await screen.findByRole('checkbox', { name: /ask your crm/i });
    expect(toggle).not.toBeChecked();
    await userEvent.click(toggle);
    expect(screen.queryByRole('checkbox', { name: /i understand/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(updateSettings).toHaveBeenCalledTimes(1));
    expect(updateSettings.mock.calls[0][0]).toMatchObject({ features: { ASK_CRM: true } });
    expect(updateSettings.mock.calls[0][0]).not.toHaveProperty('acceptGeminiTerms');
  });
});

describe('floating Ask Your CRM button', () => {
  function renderWidget({ on = true, route = '/dashboard' } = {}) {
    const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { ASK_CRM: on } } } };
    const store = makeStore({
      auth: { status: 'authenticated', session: makeSession({ permissions: ['ai:use', 'leads:read:own'], organization: org }) },
      ui: { sidebarCollapsed: false, mobileNavOpen: false },
    });
    return render(
      <Provider store={store}>
        <MemoryRouter initialEntries={[route]}>
          <AskCrmWidget />
        </MemoryRouter>
      </Provider>,
    );
  }

  it('opens the chat in a panel, answers, and keeps the conversation after closing and reopening', async () => {
    askApi.mockResolvedValue(
      reply({ content: 'One task is overdue: Call Alice back.', sources: [{ type: 'TASK', id: 't1', label: 'Call Alice back', related: { type: 'LEAD', id: 'l1' } }] }),
    );
    renderWidget();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(listApi).not.toHaveBeenCalled(); // nothing loads until it is opened

    await userEvent.click(screen.getByRole('button', { name: 'Open Ask Your CRM' }));
    const panel = await screen.findByRole('dialog', { name: 'Ask Your CRM' });
    expect(within(panel).getByText(/what would you like to know/i)).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /open full page/i })).toHaveAttribute('href', '/ask');

    await userEvent.click(within(panel).getByRole('button', { name: 'Which tasks are overdue?' }));
    expect(await within(panel).findByText('One task is overdue: Call Alice back.')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: /call alice back/i })).toHaveAttribute('href', '/leads/l1');

    await userEvent.click(within(panel).getByRole('button', { name: 'Close Ask Your CRM' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Open Ask Your CRM' }));
    expect(await screen.findByText('One task is overdue: Call Alice back.')).toBeInTheDocument();
    expect(listApi).toHaveBeenCalledTimes(2); // initial load + refresh after the answer, not on reopen
  });

  it('closes with Escape and shows history inside the panel', async () => {
    listApi.mockResolvedValue({ items: [{ id: 'c7', title: 'Pipeline check', createdAt: now, updatedAt: now, messageCount: 2 }], limits: LIMITS });
    renderWidget();
    await userEvent.click(screen.getByRole('button', { name: 'Open Ask Your CRM' }));
    const panel = await screen.findByRole('dialog');
    await userEvent.click(within(panel).getByRole('button', { name: 'History' }));
    expect(await within(panel).findByRole('button', { name: /^pipeline check/i })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is hidden when the feature is off and on the full Ask Your CRM page', () => {
    const { unmount } = renderWidget({ on: false });
    expect(screen.queryByRole('button', { name: /ask your crm/i })).not.toBeInTheDocument();
    unmount();
    renderWidget({ route: '/ask' });
    expect(screen.queryByRole('button', { name: /ask your crm/i })).not.toBeInTheDocument();
  });
});
