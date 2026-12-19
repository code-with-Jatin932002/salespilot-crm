import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { AskCrmWidget } from '@/features/ask/AskCrmWidget';
import { PageLoader } from '../common/States';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { VerifyEmailBanner } from './VerifyEmailBanner';

export function AppLayout() {
  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <VerifyEmailBanner />
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <AskCrmWidget />
    </div>
  );
}

/** Consistent page wrapper (kept for pages that need extra spacing rules). */
export function PageContainer({ children }: { children: React.ReactNode }) {
  return <div className="animate-fade-in space-y-6">{children}</div>;
}
