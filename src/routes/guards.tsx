import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button, EmptyState, PageLoader } from '@/components/common';
import { useAuth } from '@/hooks/useAuth';

/** Where a signed-in user lands by default. */
export function useHomePath() {
  const { organization, isSuperAdmin } = useAuth();
  if (organization) return '/dashboard';
  if (isSuperAdmin) return '/admin/organizations';
  return '/settings';
}

/** Requires a signed-in user; otherwise sends them to /login and back afterwards. */
export function ProtectedRoute() {
  const { status } = useAuth();
  const location = useLocation();
  if (status === 'idle' || status === 'loading') return <FullScreenLoader />;
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return <Outlet />;
}

/** Login / register / forgot-password pages: signed-in users are sent to their home page. */
export function GuestRoute() {
  const { status } = useAuth();
  const home = useHomePath();
  if (status === 'idle' || status === 'loading') return <FullScreenLoader />;
  if (status === 'authenticated') return <Navigate to={home} replace />;
  return <Outlet />;
}

/**
 * Role/permission guard. The backend enforces the same rules on every request;
 * this only keeps users away from screens that would return 403.
 */
export function RequirePermission({
  perms,
  needsOrg,
  superAdmin,
  children,
}: {
  perms?: string[];
  needsOrg?: boolean;
  superAdmin?: boolean;
  children: ReactNode;
}) {
  const { can, organization, isSuperAdmin } = useAuth();
  const allowed = (!superAdmin || isSuperAdmin) && (!needsOrg || organization) && (!perms?.length || can(...perms));
  return allowed ? <>{children}</> : <Forbidden />;
}

export function Forbidden() {
  const home = useHomePath();
  return (
    <div className="card mt-10">
      <EmptyState
        icon={<ShieldAlert className="h-6 w-6" />}
        title="You don't have access to this page"
        description="Your role doesn't include permission for this area. Contact your organization admin if you think this is a mistake."
        action={
          <Button variant="secondary" onClick={() => (window.location.href = home)}>
            Go to home
          </Button>
        }
      />
    </div>
  );
}

function FullScreenLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <PageLoader />
    </div>
  );
}
