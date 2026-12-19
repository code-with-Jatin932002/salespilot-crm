import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { makeStore, type RootState } from '@/store';
import type { MeResponse } from '@/types';

export function makeSession(over: Partial<MeResponse> = {}): MeResponse {
  return {
    user: {
      id: 'u1',
      email: 'alex@brightwave.dev',
      firstName: 'Alex',
      lastName: 'Morgan',
      phone: null,
      jobTitle: null,
      platformRole: 'USER',
      isActive: true,
      preferences: {},
      lastLoginAt: null,
      createdAt: new Date().toISOString(),
    },
    organization: { id: 'o1', name: 'Brightwave', slug: 'brightwave', email: null, phone: null, industry: null, website: null, address: null, status: 'ACTIVE' },
    role: 'ORG_ADMIN',
    isSuperAdmin: false,
    permissions: ['dashboard:read', 'team:read', 'team:manage', 'leads:read:all'],
    organizations: [],
    ...over,
  };
}

/** Renders `ui` at `route` inside Redux + a MemoryRouter with optional extra routes. */
export function renderWithProviders(
  ui: ReactElement,
  {
    route = '/',
    path = '*',
    auth,
    extraRoutes = [],
  }: {
    route?: string;
    path?: string;
    auth?: Partial<RootState['auth']>;
    extraRoutes?: { path: string; element: ReactElement }[];
  } = {},
) {
  const store = makeStore({
    auth: { status: 'unauthenticated', session: null, ...auth },
    ui: { sidebarCollapsed: false, mobileNavOpen: false },
  });
  const result = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>
        <Routes>
          <Route path={path} element={ui} />
          {extraRoutes.map((r) => (
            <Route key={r.path} path={r.path} element={r.element} />
          ))}
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  return { store, ...result };
}
