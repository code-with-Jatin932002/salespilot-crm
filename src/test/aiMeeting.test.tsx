import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { EngagementActions } from '@/components/crm/EngagementActions';
import { aiApi, dealsApi, engagementsApi, tasksApi, teamApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { AiMeetingAnalysis } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    aiApi: { ...mod.aiApi, meetingAnalyze: vi.fn(), meetingCreateTasks: vi.fn() },
    engagementsApi: { ...mod.engagementsApi, log: vi.fn() },
    dealsApi: { ...mod.dealsApi, changeStage: vi.fn() },
    tasksApi: { ...mod.tasksApi, create: vi.fn() },
    teamApi: { ...mod.teamApi, list: vi.fn() },
  };
});
const analyze = vi.mocked(aiApi.meetingAnalyze);
const createTasks = vi.mocked(aiApi.meetingCreateTasks);
const logEngagement = vi.mocked(engagementsApi.log);
const changeStage = vi.mocked(dealsApi.changeStage);
const plainTaskCreate = vi.mocked(tasksApi.create);
const teamList = vi.mocked(teamApi.list);

const NOTES = 'Demo with Jane went well. She wants a proposal for 25 seats by next Friday. Worried about price.';
const ANALYSIS: AiMeetingAnalysis = {
  summary: 'Demo went well; Jane wants a proposal.',
  discussionPoints: ['Product demo'],
  customerRequirements: ['25 seats'],
  decisions: [],
  concerns: ['Price'],
  actionItems: [
    { key: 'a1', title: 'Send pricing proposal', description: 'For 25 seats', priority: 'HIGH', dueDate: '2030-01-10', assignee: { id: 'u2', name: 'Sam Rep' } },
    { key: 'a2', title: 'Book security call', description: null, priority: 'MEDIUM', dueDate: null, assignee: null },
  ],
  followUpDate: '2030-01-12',
  suggestedAssignee: null,
  dealStage: { dealId: 'd1', currentStage: 'QUALIFIED', stage: 'PROPOSAL', reason: 'Customer asked for a proposal.', canApply: true },
  skippedExisting: 0,
};

const onDone = vi.fn();
async function openMeeting({ assist = true, permissions = ['notes:manage', 'ai:use', 'tasks:create', 'tasks:assign'] } = {}) {
  const org = { ...makeSession().organization!, settings: { ai: { enabled: true, features: { RECORD_SUMMARY: false, EMAIL_ASSIST: false, MEETING_ASSIST: assist } } } };
  const store = makeStore({
    auth: { status: 'authenticated', session: makeSession({ permissions, organization: org }) },
    ui: { sidebarCollapsed: false, mobileNavOpen: false },
  });
  render(
    <Provider store={store}>
      <EngagementActions target={{ dealId: 'd1' }} name="Client Co rollout" onDone={onDone} />
    </Provider>,
  );
  await userEvent.click(screen.getByRole('button', { name: /log call/i }));
  await userEvent.selectOptions(screen.getByLabelText(/^type/i), 'MEETING');
}
const notesField = () => screen.getByLabelText(/meeting notes/i) as HTMLTextAreaElement;
const analyzeButton = () => screen.getByRole('button', { name: /analyze with ai|analyze again/i });
async function analyzed() {
  await openMeeting();
  await userEvent.type(notesField(), NOTES);
  await userEvent.click(analyzeButton());
  await screen.findByText(ANALYSIS.summary);
}

beforeEach(() => {
  for (const m of [analyze, createTasks, logEngagement, changeStage, plainTaskCreate, teamList, onDone]) m.mockReset();
  teamList.mockResolvedValue({
    items: [
      { id: 'u1', firstName: 'Alex', lastName: 'Morgan' },
      { id: 'u2', firstName: 'Sam', lastName: 'Rep' },
    ],
  } as never);
  analyze.mockResolvedValue(ANALYSIS);
});

describe('AI Meeting Assistant in the log modal', () => {
  it('only appears for meetings when the feature is on', async () => {
    await openMeeting({ assist: false });
    expect(screen.queryByRole('region', { name: /ai meeting assistant/i })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText(/^type/i), 'CALL');
    expect(screen.queryByRole('region', { name: /ai meeting assistant/i })).not.toBeInTheDocument();
  });

  it('needs notes first, then shows the structured analysis without saving or changing the notes', async () => {
    await openMeeting();
    expect(screen.getByText(/write the meeting notes above/i)).toBeInTheDocument();
    expect(analyzeButton()).toBeDisabled();
    await userEvent.type(notesField(), NOTES);
    await userEvent.click(analyzeButton());

    expect(analyze).toHaveBeenCalledWith({ dealId: 'd1' }, NOTES, expect.any(String), expect.any(AbortSignal));
    expect(await screen.findByText(ANALYSIS.summary)).toBeInTheDocument();
    expect(screen.getByText('25 seats')).toBeInTheDocument();
    expect(screen.getByText('Price')).toBeInTheDocument();
    expect(screen.queryByText(/decisions made/i)).not.toBeInTheDocument(); // empty lists are hidden
    expect(screen.getByLabelText('Task 1 title')).toHaveValue('Send pricing proposal');
    expect(screen.getByLabelText('Task 1 assignee')).toHaveValue('u2');
    expect(screen.getByLabelText('Task 2 due date')).toHaveValue('2030-01-12'); // follow-up date as default
    expect(notesField().value).toBe(NOTES);
    expect(logEngagement).not.toHaveBeenCalled();
    expect(createTasks).not.toHaveBeenCalled();
    expect(changeStage).not.toHaveBeenCalled();
  });

  it('shows a loading state, then an error with retry', async () => {
    let fail!: (e: Error) => void;
    analyze.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    await openMeeting();
    await userEvent.type(notesField(), NOTES);
    await userEvent.click(analyzeButton());
    expect(await screen.findByText(/analyzing the notes/i)).toBeInTheDocument();
    expect(analyzeButton()).toBeDisabled();
    fail(new Error('The AI service is busy. Please try again in a minute.'));
    expect(await screen.findByRole('alert')).toHaveTextContent('The AI service is busy');
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(await screen.findByText(ANALYSIS.summary)).toBeInTheDocument();
  });

  it('shows an empty state when there are no action items', async () => {
    analyze.mockResolvedValue({ ...ANALYSIS, actionItems: [], dealStage: null, skippedExisting: 1 });
    await openMeeting();
    await userEvent.type(notesField(), NOTES);
    await userEvent.click(analyzeButton());
    expect(await screen.findByText(/no action items found/i)).toHaveTextContent('1 suggested task(s) already exist');
    expect(screen.queryByRole('button', { name: /create \d task/i })).not.toBeInTheDocument();
  });

  it('creates only the edited, selected tasks, and only after confirmation', async () => {
    createTasks.mockResolvedValue({ results: [{ index: 0, status: 'CREATED', taskId: 't1', title: 'Send revised proposal' }] });
    await analyzed();

    await userEvent.clear(screen.getByLabelText('Task 1 title'));
    await userEvent.type(screen.getByLabelText('Task 1 title'), 'Send revised proposal');
    await userEvent.selectOptions(screen.getByLabelText('Task 1 priority'), 'MEDIUM');
    await userEvent.selectOptions(screen.getByLabelText('Task 1 assignee'), 'u1');
    await userEvent.click(screen.getByRole('checkbox', { name: /book security call/i })); // untick
    await userEvent.click(screen.getByRole('button', { name: 'Create 1 task' }));
    expect(createTasks).not.toHaveBeenCalled();

    const confirm = screen.getByRole('alertdialog', { name: /confirm tasks/i });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Confirm' }));
    expect(createTasks).toHaveBeenCalledTimes(1);
    expect(createTasks).toHaveBeenCalledWith({ dealId: 'd1' }, [
      { title: 'Send revised proposal', description: 'For 25 seats', priority: 'MEDIUM', dueDate: '2030-01-10', assignedToId: 'u1' },
    ]);
    expect(await screen.findByText('Created')).toBeInTheDocument();
    expect(screen.getByLabelText('Task 1 title')).toBeDisabled();
    expect(plainTaskCreate).not.toHaveBeenCalled();
  });

  it('removes tasks, and cancelling the confirmation creates nothing', async () => {
    await analyzed();
    await userEvent.click(screen.getByRole('button', { name: /remove "book security call"/i }));
    expect(screen.queryByLabelText('Task 2 title')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Create 1 task' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(createTasks).not.toHaveBeenCalled();
  });

  it('prevents creating the same tasks twice and shows duplicates', async () => {
    let finish!: (v: { results: never[] }) => void;
    createTasks.mockReturnValueOnce(new Promise((r) => (finish = r as never)));
    await analyzed();
    await userEvent.click(screen.getByRole('button', { name: 'Create 2 tasks' }));
    const confirm = within(screen.getByRole('alertdialog'));
    await userEvent.click(confirm.getByRole('button', { name: 'Confirm' }));
    await userEvent.click(confirm.getByRole('button', { name: /confirm/i }));
    expect(createTasks).toHaveBeenCalledTimes(1);
    finish({
      results: [
        { index: 0, status: 'CREATED', taskId: 't1', title: 'Send pricing proposal' },
        { index: 1, status: 'DUPLICATE', existingTaskId: 't0', title: 'Book security call' },
      ] as never,
    });
    expect(await screen.findByText('Already exists')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create \d task/i })).not.toBeInTheDocument();
  });

  it('shows a task creation error from the server', async () => {
    createTasks.mockRejectedValue(new Error('Choose an assignee you can assign tasks to'));
    await analyzed();
    await userEvent.click(screen.getByRole('button', { name: 'Create 2 tasks' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirm' }));
    expect(await screen.findByText('Choose an assignee you can assign tasks to')).toBeInTheDocument();
    expect(screen.queryByText('Created')).not.toBeInTheDocument();
  });

  it('changes the deal stage only after approval, through the existing stage action', async () => {
    changeStage.mockResolvedValue({} as never);
    await analyzed();
    const card = within(screen.getByLabelText(/suggested deal stage/i));
    expect(card.getByText(/customer asked for a proposal/i)).toBeInTheDocument();
    expect(changeStage).not.toHaveBeenCalled();
    await userEvent.click(card.getByRole('button', { name: /approve stage change/i }));
    expect(changeStage).toHaveBeenCalledWith('d1', 'PROPOSAL', undefined);
    expect(await card.findByText(/stage updated/i)).toBeInTheDocument();

    // Closing the modal refreshes the page because the deal changed.
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDone).toHaveBeenCalled();
  });

  it('dismissing the stage suggestion changes nothing, and it cannot be approved without permission', async () => {
    await analyzed();
    await userEvent.click(screen.getByRole('button', { name: /dismiss/i }));
    expect(screen.queryByLabelText(/suggested deal stage/i)).not.toBeInTheDocument();
    expect(changeStage).not.toHaveBeenCalled();

    analyze.mockResolvedValue({ ...ANALYSIS, dealStage: { ...ANALYSIS.dealStage!, canApply: false } });
    await userEvent.click(analyzeButton());
    expect(await screen.findByText(/can't make this stage change/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /approve stage change/i })).not.toBeInTheDocument();
  });

  it('without tasks:assign, tasks go to the user and the assignee cannot be changed', async () => {
    await openMeeting({ permissions: ['notes:manage', 'ai:use', 'tasks:create'] });
    await userEvent.type(notesField(), NOTES);
    await userEvent.click(analyzeButton());
    expect(await screen.findByLabelText('Task 1 assignee')).toBeDisabled();
    expect(screen.getByLabelText('Task 1 assignee')).toHaveValue('u1');
    expect(teamList).not.toHaveBeenCalled();
  });

  it('logs the meeting as before; asks first if ticked tasks were not created', async () => {
    logEngagement.mockResolvedValue({} as never);
    await analyzed();
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(logEngagement).not.toHaveBeenCalled();
    expect(screen.getByText(/2 suggested tasks are ticked but not created/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Save anyway' }));
    await waitFor(() => expect(logEngagement).toHaveBeenCalledTimes(1));
    expect(logEngagement).toHaveBeenCalledWith({ dealId: 'd1' }, expect.objectContaining({ type: 'MEETING', outcome: 'Completed', notes: NOTES }));
    expect(createTasks).not.toHaveBeenCalled();
  });

  it('without the assistant, a meeting is logged exactly as before', async () => {
    logEngagement.mockResolvedValue({} as never);
    await openMeeting({ assist: false });
    await userEvent.type(screen.getByLabelText(/notes/i), 'Short meeting');
    await userEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(logEngagement).toHaveBeenCalledWith({ dealId: 'd1' }, expect.objectContaining({ type: 'MEETING', notes: 'Short meeting' })));
    expect(analyze).not.toHaveBeenCalled();
  });
});
