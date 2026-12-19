import { screen } from '@testing-library/react';
import { GuestRoute, ProtectedRoute, RequirePermission } from '@/routes/guards';
import { makeSession, renderWithProviders } from './utils';

describe('route guards', () => {
  it('ProtectedRoute redirects anonymous users to /login', () => {
    renderWithProviders(<ProtectedRoute />, {
      route: '/leads',
      path: '/leads',
      extraRoutes: [{ path: '/login', element: <p>Login screen</p> }],
    });
    expect(screen.getByText('Login screen')).toBeInTheDocument();
  });

  it('ProtectedRoute shows a loader while the session is being restored', () => {
    renderWithProviders(<ProtectedRoute />, { route: '/leads', path: '/leads', auth: { status: 'loading' } });
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  it('ProtectedRoute renders the page for authenticated users', () => {
    renderWithProviders(
      <ProtectedRoute />,
      { route: '/leads', path: '/leads', auth: { status: 'authenticated', session: makeSession() } },
    );
    // Outlet with no child renders nothing, but no redirect happened.
    expect(screen.queryByText('Login screen')).not.toBeInTheDocument();
  });

  it('GuestRoute sends signed-in users to the dashboard', () => {
    renderWithProviders(<GuestRoute />, {
      route: '/login',
      path: '/login',
      auth: { status: 'authenticated', session: makeSession() },
      extraRoutes: [{ path: '/dashboard', element: <p>Dashboard</p> }],
    });
    expect(screen.getByText('Dashboard')).toBeInTheDocument();
  });

  it('GuestRoute sends a super admin without an organization to the platform console', () => {
    renderWithProviders(<GuestRoute />, {
      route: '/login',
      path: '/login',
      auth: { status: 'authenticated', session: makeSession({ organization: null, role: null, isSuperAdmin: true, permissions: ['platform:organizations:read'] }) },
      extraRoutes: [{ path: '/admin/organizations', element: <p>Platform console</p> }],
    });
    expect(screen.getByText('Platform console')).toBeInTheDocument();
  });

  it('RequirePermission blocks users without the permission (sales executive on team management)', () => {
    const exec = makeSession({ role: 'SALES_EXECUTIVE', permissions: ['leads:read:own', 'team:read'] });
    renderWithProviders(
      <RequirePermission perms={['team:manage']}>
        <p>Secret admin area</p>
      </RequirePermission>,
      { auth: { status: 'authenticated', session: exec } },
    );
    expect(screen.queryByText('Secret admin area')).not.toBeInTheDocument();
    expect(screen.getByText("You don't have access to this page")).toBeInTheDocument();
  });

  it('RequirePermission allows users holding any of the listed permissions', () => {
    renderWithProviders(
      <RequirePermission perms={['leads:read:all', 'leads:read:own']} needsOrg>
        <p>Leads list</p>
      </RequirePermission>,
      { auth: { status: 'authenticated', session: makeSession({ permissions: ['leads:read:own'] }) } },
    );
    expect(screen.getByText('Leads list')).toBeInTheDocument();
  });

  it('super-admin-only screens are hidden from org admins', () => {
    renderWithProviders(
      <RequirePermission superAdmin>
        <p>All organizations</p>
      </RequirePermission>,
      { auth: { status: 'authenticated', session: makeSession() } },
    );
    expect(screen.queryByText('All organizations')).not.toBeInTheDocument();
  });
});

