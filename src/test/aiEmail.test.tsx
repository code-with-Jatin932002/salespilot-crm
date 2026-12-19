import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { EngagementActions } from '@/components/crm/EngagementActions';
import { aiApi, engagementsApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { AiEmailDraft } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    aiApi: { ...mod.aiApi, emailGenerate: vi.fn(), emailImprove: vi.fn(), emailSubjects: vi.fn() },
    engagementsApi: { ...mod.engagementsApi, email: vi.fn() },
  };
});
const generate = vi.mocked(aiApi.emailGenerate);
const improve = vi.mocked(aiApi.emailImprove);
const subjects = vi.mocked(aiApi.emailSubjects);
const sendEmail = vi.mocked(engagementsApi.email);

const DRAFT: AiEmailDraft = { subject: 'Following up on our demo', body: 'Hi Jane,\n\nThanks for your time today.\n\nAlex', warnings: [] };

function openComposer({ assist = true } = {}) {
  const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { RECORD_SUMMARY: false, EMAIL_ASSIST: assist } } } };
  const store = makeStore({
    auth: { status: 'authenticated', session: makeSession({ permissions: ['notes:manage', 'ai:use'], organization: org }) },
    ui: { sidebarCollapsed: false, mobileNavOpen: false },
  });
  render(
    <Provider store={store}>
      <EngagementActions target={{ leadId: 'l1' }} email="jane@client.example" name="Jane" onDone={() => {}} />
    </Provider>,
  );
  return userEvent.click(screen.getByRole('button', { name: 'Email' }));
}
const subjectField = () => screen.getByLabelText(/^subject/i) as HTMLInputElement;
const bodyField = () => screen.getByLabelText(/^message/i) as HTMLTextAreaElement;
const sendButton = () => screen.getByRole('button', { name: /send email/i });

beforeEach(() => {
  for (const m of [generate, improve, subjects, sendEmail]) m.mockReset();
});

describe('AI Email Assistant in the email composer', () => {
  it('is shown only when the email assistant is turned on', async () => {
    await openComposer({ assist: false });
    expect(screen.queryByRole('region', { name: /ai email assistant/i })).not.toBeInTheDocument();
    expect(subjectField()).toBeInTheDocument();
  });

  it('generates a draft into an empty composer, marks it as AI content, and never sends it', async () => {
    generate.mockResolvedValue(DRAFT);
    await openComposer();
    await userEvent.type(screen.getByLabelText(/what should the email say/i), 'Follow up after the demo');
    await userEvent.click(screen.getByRole('button', { name: /generate draft/i }));

    expect(generate).toHaveBeenCalledWith('LEAD', 'l1', 'Follow up after the demo', expect.any(AbortSignal));
    await waitFor(() => expect(subjectField().value).toBe(DRAFT.subject));
    expect(bodyField().value).toBe(DRAFT.body);
    expect(screen.getByText(/ai-generated content inserted/i)).toBeInTheDocument();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('asks before replacing content the user already wrote, and can undo', async () => {
    improve.mockResolvedValue({ subject: 'Proposal update', body: 'Hello Jane,\n\nCould you share an update on the proposal?\n\nAlex', warnings: [] });
    await openComposer();
    await userEvent.type(subjectField(), 'update?');
    await userEvent.type(bodyField(), 'hey any news on the proposal');
    await userEvent.click(screen.getByRole('button', { name: 'Professional' }));

    expect(improve).toHaveBeenCalledWith('LEAD', 'l1', 'PROFESSIONAL', { subject: 'update?', body: 'hey any news on the proposal' }, expect.any(AbortSignal));
    const preview = await screen.findByLabelText(/ai suggestion/i);
    expect(within(preview).getByText('Proposal update')).toBeInTheDocument();
    // Nothing replaced yet.
    expect(bodyField().value).toBe('hey any news on the proposal');

    await userEvent.click(screen.getByRole('button', { name: /use this/i }));
    expect(subjectField().value).toBe('Proposal update');
    expect(bodyField().value).toContain('Could you share an update on the proposal?');

    await userEvent.click(screen.getByRole('button', { name: /undo/i }));
    expect(subjectField().value).toBe('update?');
    expect(bodyField().value).toBe('hey any news on the proposal');
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('discarding a suggestion keeps the draft', async () => {
    improve.mockResolvedValue({ ...DRAFT, warnings: ['The AI added numbers or dates that are not in your draft or the CRM record. Check them before sending.'] });
    await openComposer();
    await userEvent.type(bodyField(), 'my draft');
    await userEvent.click(screen.getByRole('button', { name: 'Shorter' }));
    expect(await screen.findByText(/added numbers or dates/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /discard/i }));
    expect(bodyField().value).toBe('my draft');
  });

  it.each([
    ['Improve Email', 'IMPROVE'],
    ['Professional', 'PROFESSIONAL'],
    ['Shorter', 'SHORTER'],
    ['Friendlier', 'FRIENDLIER'],
  ])('%s needs a message, then sends the %s action', async (label, action) => {
    improve.mockResolvedValue(DRAFT);
    await openComposer();
    expect(screen.getByRole('button', { name: label })).toBeDisabled();
    await userEvent.type(bodyField(), 'draft text');
    await userEvent.click(screen.getByRole('button', { name: label }));
    expect(improve).toHaveBeenCalledWith('LEAD', 'l1', action, { subject: '', body: 'draft text' }, expect.any(AbortSignal));
  });

  it('suggests subjects and lets the user pick one without touching the message', async () => {
    subjects.mockResolvedValue({ suggestions: ['Next steps', 'Your proposal', 'Quick question'] });
    await openComposer();
    await userEvent.type(bodyField(), 'Sharing the proposal.');
    await userEvent.click(screen.getByRole('button', { name: /suggest subject/i }));
    await userEvent.click(await screen.findByRole('button', { name: 'Your proposal' }));
    expect(subjectField().value).toBe('Your proposal');
    expect(bodyField().value).toBe('Sharing the proposal.');
    expect(screen.queryByRole('button', { name: 'Next steps' })).not.toBeInTheDocument();
  });

  it('disables the actions and Send while the AI is writing', async () => {
    let finish!: (d: AiEmailDraft) => void;
    generate.mockReturnValue(new Promise((r) => (finish = r)));
    await openComposer();
    await userEvent.type(subjectField(), 'Hi');
    await userEvent.type(bodyField(), 'Hello');
    await userEvent.click(screen.getByRole('button', { name: /generate draft/i }));

    expect(await screen.findByText(/writing…/i)).toBeInTheDocument();
    expect(sendButton()).toBeDisabled();
    for (const name of ['Professional', 'Shorter', /suggest subject/i]) expect(screen.getByRole('button', { name })).toBeDisabled();
    finish(DRAFT);
    await waitFor(() => expect(sendButton()).toBeEnabled());
  });

  it('shows the error and retries', async () => {
    generate.mockRejectedValueOnce(new Error('The AI service is busy. Please try again in a minute.')).mockResolvedValueOnce(DRAFT);
    await openComposer();
    await userEvent.click(screen.getByRole('button', { name: /generate draft/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI service is busy');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => expect(subjectField().value).toBe(DRAFT.subject));
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it('sends only when the user clicks Send email, with their edited text, through the existing email action', async () => {
    generate.mockResolvedValue(DRAFT);
    sendEmail.mockResolvedValue(undefined as never);
    await openComposer();
    await userEvent.click(screen.getByRole('button', { name: /generate draft/i }));
    await waitFor(() => expect(subjectField().value).toBe(DRAFT.subject));
    await userEvent.type(bodyField(), '\nP.S. edited');
    expect(sendEmail).not.toHaveBeenCalled();

    await userEvent.click(sendButton());
    await waitFor(() => expect(sendEmail).toHaveBeenCalledTimes(1));
    expect(sendEmail).toHaveBeenCalledWith({ leadId: 'l1' }, DRAFT.subject, `${DRAFT.body}\nP.S. edited`);
  });

  it('without the assistant, the composer still sends as before', async () => {
    sendEmail.mockResolvedValue(undefined as never);
    await openComposer({ assist: false });
    await userEvent.type(subjectField(), 'Hello');
    await userEvent.type(bodyField(), 'Plain email');
    await userEvent.click(sendButton());
    await waitFor(() => expect(sendEmail).toHaveBeenCalledWith({ leadId: 'l1' }, 'Hello', 'Plain email'));
    expect(generate).not.toHaveBeenCalled();
  });
});
