import { render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { Provider } from 'react-redux';
import { NotesPanel } from '@/components/crm/NotesPanel';
import { SalesTeamModal } from '@/features/team/SalesTeamModal';
import { useAuth } from '@/hooks/useAuth';
import { notesApi, salesTeamsApi, teamApi } from '@/services/crm';
import { makeStore } from '@/store';
import type { MeResponse } from '@/types';
import { makeSession } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    notesApi: { ...mod.notesApi, list: vi.fn() },
    teamApi: { ...mod.teamApi, list: vi.fn() },
    salesTeamsApi: { ...mod.salesTeamsApi, create: vi.fn() },
  };
});

const wrapper = (session: Partial<MeResponse>) => {
  const store = makeStore({
    auth: { status: 'authenticated', session: makeSession(session) },
    ui: { sidebarCollapsed: false, mobileNavOpen: false },
  });
  return ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
};

describe('canOn follows the all / team / own scopes', () => {
  const check = (s: Partial<MeResponse>) => renderHook(() => useAuth(), { wrapper: wrapper(s) }).result.current;

  it('admin: anything; manager: team only; executive: own only; viewer: nothing', () => {
    const admin = check({ permissions: ['leads:update:all'] });
    expect(admin.canOn('leads:update', null)).toBe(true);

    const manager = check({ role: 'SALES_MANAGER', permissions: ['leads:update:team'], teamUserIds: ['u1', 'rep'] });
    expect(manager.canOn('leads:update', 'rep')).toBe(true);
    expect(manager.canOn('leads:update', 'stranger')).toBe(false);
    expect(manager.canOn('leads:update', null)).toBe(false);

    const exec = check({ role: 'SALES_EXECUTIVE', permissions: ['leads:update:own'] });
    expect(exec.canOn('leads:update', 'u1')).toBe(true);
    expect(exec.canOn('leads:update', 'rep')).toBe(false);

    const viewer = check({ role: 'VIEWER', permissions: ['leads:read:all'] });
    expect(viewer.canOn('leads:update', 'u1')).toBe(false);
    expect(viewer.canBeyondOwn('leads:read')).toBe(true);
  });
});

describe('Notes for a viewer', () => {
  it('shows notes without the composer or edit actions, even on notes they once wrote', async () => {
    const now = new Date().toISOString();
    vi.mocked(notesApi.list).mockResolvedValue([
      { id: 'n1', content: 'Hello', author: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@b.co' }, authorId: 'u1', createdAt: now, updatedAt: now },
    ] as never);
    render(<NotesPanel target={{ leadId: 'l1' }} />, { wrapper: wrapper({ role: 'VIEWER', permissions: ['notes:read'] }) });
    expect(await screen.findByText('Hello')).toBeInTheDocument();
    expect(screen.queryByLabelText('New note')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Note actions')).not.toBeInTheDocument();
  });
});

describe('Create sales team', () => {
  it('submits the manager and the selected members, also with a single candidate', async () => {
    const person = (id: string, firstName: string) => ({ id, firstName, lastName: 'X', email: `${id}@x.io`, status: 'ACTIVE', team: null });
    vi.mocked(teamApi.list).mockImplementation(
      async (p) => ({ items: [p.role === 'SALES_MANAGER' ? person('m1', 'Maya') : person('e1', 'Eli')], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } }) as never,
    );
    vi.mocked(salesTeamsApi.create).mockResolvedValue({} as never);
    const onSaved = vi.fn();
    render(<SalesTeamModal team={null} onClose={() => {}} onSaved={onSaved} />, { wrapper: wrapper({}) });

    await userEvent.type(await screen.findByLabelText(/Team name/), 'North');
    await userEvent.selectOptions(screen.getByLabelText('Sales manager'), 'm1');
    await userEvent.click(screen.getByRole('checkbox', { name: /Eli/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Create team' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(salesTeamsApi.create).toHaveBeenCalledWith({ name: 'North', managerId: 'm1', memberIds: ['e1'] });
  });
});
