import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LoginPage from '@/features/auth/LoginPage';
import { authApi } from '@/services/crm';
import { tokenStore } from '@/services/api';
import { makeSession, renderWithProviders } from './utils';

vi.mock('@/services/crm', async (orig) => {
  const mod = await orig<typeof import('@/services/crm')>();
  return { ...mod, authApi: { ...mod.authApi, login: vi.fn(), me: vi.fn() } };
});

describe('Login workflow', () => {
  beforeEach(() => {
    vi.mocked(authApi.login).mockReset();
    vi.mocked(authApi.me).mockReset();
    tokenStore.set(null);
  });

  it('shows validation errors and does not call the API for invalid input', async () => {
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();
    expect(authApi.login).not.toHaveBeenCalled();
  });

  it('signs in, stores the access token in memory and redirects to the dashboard', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ accessToken: 'token-123' });
    vi.mocked(authApi.me).mockResolvedValue(makeSession());
    const { store } = renderWithProviders(<LoginPage />, {
      route: '/login',
      path: '/login',
      extraRoutes: [{ path: '/dashboard', element: <p>Dashboard home</p> }],
    });

    await userEvent.type(screen.getByLabelText('Work email'), 'alex@brightwave.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'Demo@1234');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByText('Dashboard home')).toBeInTheDocument();
    expect(authApi.login).toHaveBeenCalledWith({ email: 'alex@brightwave.dev', password: 'Demo@1234' });
    expect(tokenStore.get()).toBe('token-123');
    expect(store.getState().auth.status).toBe('authenticated');
    // Never persisted to web storage.
    expect(JSON.stringify(localStorage)).not.toContain('token-123');
  });

  it('shows the server error for wrong credentials', async () => {
    vi.mocked(authApi.login).mockRejectedValue(new Error('Invalid email or password'));
    renderWithProviders(<LoginPage />, { route: '/login', path: '/login' });
    await userEvent.type(screen.getByLabelText('Work email'), 'alex@brightwave.dev');
    await userEvent.type(screen.getByLabelText('Password'), 'wrong');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Invalid email or password'));
  });
});
