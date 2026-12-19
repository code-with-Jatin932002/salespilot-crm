import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CreateOrganizationModal } from '@/features/admin/CreateOrganizationModal';
import { CreateMemberModal } from '@/features/team/CreateMemberModal';
import { organizationsApi, teamApi } from '@/services/crm';
import { renderWithProviders } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return {
    ...mod,
    organizationsApi: { ...mod.organizationsApi, create: vi.fn() },
    teamApi: { ...mod.teamApi, create: vi.fn() },
  };
});

describe('Create organization', () => {
  it('validates, then submits the organization together with its admin', async () => {
    const onCreated = vi.fn();
    const onClose = vi.fn();
    vi.mocked(organizationsApi.create).mockResolvedValue({ name: 'Acme', admin: { email: 'ada@acme.io' } } as never);
    renderWithProviders(<CreateOrganizationModal open onClose={onClose} onCreated={onCreated} />);

    const submit = screen.getByRole('button', { name: 'Create organization' });
    await userEvent.click(submit);
    expect(await screen.findByText('Company name is required')).toBeInTheDocument();
    expect(organizationsApi.create).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText(/Company name/), 'Acme');
    await userEvent.type(screen.getByLabelText(/First name/), 'Ada');
    await userEvent.type(screen.getByLabelText(/Last name/), 'Lovelace');
    await userEvent.type(screen.getByLabelText(/Admin email/), 'ada@acme.io');
    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rd');
    await userEvent.click(submit);

    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onClose).toHaveBeenCalled();
    expect(organizationsApi.create).toHaveBeenCalledWith({
      organization: { name: 'Acme', email: null, phone: null, industry: null, website: null, address: null },
      admin: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@acme.io', password: 'Passw0rd' },
    });
  });
});

describe('Add team member', () => {
  it('requires a strong password, then creates the account', async () => {
    const onCreated = vi.fn();
    vi.mocked(teamApi.create).mockResolvedValue({ firstName: 'Rita', lastName: 'Rep', email: 'rita@acme.io' } as never);
    renderWithProviders(<CreateMemberModal open onClose={() => {}} onCreated={onCreated} />);

    await userEvent.type(screen.getByLabelText(/First name/), 'Rita');
    await userEvent.type(screen.getByLabelText(/Last name/), 'Rep');
    await userEvent.type(screen.getByLabelText(/Work email/), 'rita@acme.io');
    await userEvent.type(screen.getByLabelText('Password'), 'weak');
    const submit = screen.getByRole('button', { name: 'Add member' });
    await userEvent.click(submit);
    expect(await screen.findByText('At least 8 characters')).toBeInTheDocument();
    expect(teamApi.create).not.toHaveBeenCalled();

    await userEvent.type(screen.getByLabelText('Password'), 'Passw0rd');
    await userEvent.click(submit);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(teamApi.create).toHaveBeenCalledWith(expect.objectContaining({ email: 'rita@acme.io', password: 'weakPassw0rd', role: 'SALES_EXECUTIVE' }));
  });
});
