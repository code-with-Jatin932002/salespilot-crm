import { lazy, Suspense } from 'react';
import { Link, Navigate, Route, Routes } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Button, EmptyState, PageLoader } from '@/components/common';
import { AppLayout } from '@/components/layout/AppLayout';
import { GuestRoute, ProtectedRoute, RequirePermission, useHomePath } from './guards';

const LoginPage = lazy(() => import('@/features/auth/LoginPage'));
const RegisterPage = lazy(() => import('@/features/auth/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('@/features/auth/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('@/features/auth/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('@/features/auth/VerifyEmailPage'));
const AcceptInvitePage = lazy(() => import('@/features/auth/AcceptInvitePage'));

const DashboardPage = lazy(() => import('@/features/dashboard/DashboardPage'));
const LeadsPage = lazy(() => import('@/features/leads/LeadsPage'));
const LeadDetailPage = lazy(() => import('@/features/leads/LeadDetailPage'));
const ContactsPage = lazy(() => import('@/features/contacts/ContactsPage'));
const ContactDetailPage = lazy(() => import('@/features/contacts/ContactDetailPage'));
const CompaniesPage = lazy(() => import('@/features/companies/CompaniesPage'));
const CompanyDetailPage = lazy(() => import('@/features/companies/CompanyDetailPage'));
const DealsPage = lazy(() => import('@/features/deals/DealsPage'));
const DealDetailPage = lazy(() => import('@/features/deals/DealDetailPage'));
const TasksPage = lazy(() => import('@/features/tasks/TasksPage'));
const ActivitiesPage = lazy(() => import('@/features/activities/ActivitiesPage'));
const ReportsPage = lazy(() => import('@/features/reports/ReportsPage'));
const AskCrmPage = lazy(() => import('@/features/ask/AskCrmPage'));
const TeamPage = lazy(() => import('@/features/team/TeamPage'));
const SettingsPage = lazy(() => import('@/features/settings/SettingsPage'));
const AdminOrganizationsPage = lazy(() => import('@/features/admin/AdminOrganizationsPage'));

const P = {
  leads: ['leads:read:all', 'leads:read:team', 'leads:read:own'],
  contacts: ['contacts:read:all', 'contacts:read:team', 'contacts:read:own'],
  companies: ['companies:read:all', 'companies:read:team', 'companies:read:own'],
  deals: ['deals:read:all', 'deals:read:team', 'deals:read:own'],
  tasks: ['tasks:read:all', 'tasks:read:team', 'tasks:read:own'],
  activities: ['activities:read:all', 'activities:read:team', 'activities:read:own'],
  reports: ['reports:read:all', 'reports:read:team', 'reports:read:own'],
};

function HomeRedirect() {
  return <Navigate to={useHomePath()} replace />;
}

function NotFound() {
  return (
    <div className="card mt-10">
      <EmptyState
        icon={<Compass className="h-6 w-6" />}
        title="Page not found"
        description="The page you're looking for doesn't exist or may have been moved."
        action={
          <Link to="/">
            <Button variant="secondary">Back to home</Button>
          </Link>
        }
      />
    </div>
  );
}

export function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        </Route>
        {/* Reachable whether signed in or not. */}
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/verify-email" element={<VerifyEmailPage />} />
        <Route path="/accept-invite" element={<AcceptInvitePage />} />

        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<HomeRedirect />} />
            <Route path="/dashboard" element={<RequirePermission perms={['dashboard:read']} needsOrg><DashboardPage /></RequirePermission>} />
            <Route path="/leads" element={<RequirePermission perms={P.leads} needsOrg><LeadsPage /></RequirePermission>} />
            <Route path="/leads/:id" element={<RequirePermission perms={P.leads} needsOrg><LeadDetailPage /></RequirePermission>} />
            <Route path="/contacts" element={<RequirePermission perms={P.contacts} needsOrg><ContactsPage /></RequirePermission>} />
            <Route path="/contacts/:id" element={<RequirePermission perms={P.contacts} needsOrg><ContactDetailPage /></RequirePermission>} />
            <Route path="/companies" element={<RequirePermission perms={P.companies} needsOrg><CompaniesPage /></RequirePermission>} />
            <Route path="/companies/:id" element={<RequirePermission perms={P.companies} needsOrg><CompanyDetailPage /></RequirePermission>} />
            <Route path="/deals" element={<RequirePermission perms={P.deals} needsOrg><DealsPage /></RequirePermission>} />
            <Route path="/deals/:id" element={<RequirePermission perms={P.deals} needsOrg><DealDetailPage /></RequirePermission>} />
            <Route path="/tasks" element={<RequirePermission perms={P.tasks} needsOrg><TasksPage /></RequirePermission>} />
            <Route path="/activities" element={<RequirePermission perms={P.activities} needsOrg><ActivitiesPage /></RequirePermission>} />
            <Route path="/reports" element={<RequirePermission perms={P.reports} needsOrg><ReportsPage /></RequirePermission>} />
            <Route path="/ask" element={<RequirePermission perms={['ai:use']} needsOrg><AskCrmPage /></RequirePermission>} />
            <Route path="/team" element={<RequirePermission perms={['team:read']} needsOrg><TeamPage /></RequirePermission>} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin/organizations" element={<RequirePermission superAdmin perms={['platform:organizations:read']}><AdminOrganizationsPage /></RequirePermission>} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
