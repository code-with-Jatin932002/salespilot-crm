import type { ReactNode } from 'react';
import { BarChart3, CheckCircle2, ShieldCheck, Workflow } from 'lucide-react';
import { Logo } from './Sidebar';

const POINTS = [
  { icon: Workflow, title: 'Visual pipeline', text: 'Drag deals across stages and never lose track of an opportunity.' },
  { icon: BarChart3, title: 'Live analytics', text: 'Revenue, conversion and team performance, straight from your data.' },
  { icon: ShieldCheck, title: 'Secure by design', text: 'Role-based access and strict data isolation for every workspace.' },
];

export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_minmax(0,560px)] xl:grid-cols-[1fr_minmax(0,640px)]">
      {/* Brand panel */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-indigo-700 p-12 text-white lg:flex lg:flex-col">
        <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-[28rem] w-[28rem] rounded-full bg-indigo-400/20 blur-3xl" />
        <div className="relative flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/25 backdrop-blur">
            <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden>
              <path d="M7 22 14 9l3.6 7L21 11l3 11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </span>
          <span className="text-lg font-semibold tracking-tight">SalesPilot</span>
        </div>
        <div className="relative my-auto max-w-lg">
          <h2 className="text-4xl leading-tight font-semibold tracking-tight">Close more deals with a CRM your team will actually use.</h2>
          <p className="mt-4 text-lg text-blue-100">Leads, contacts, pipeline, tasks and reporting in one fast, focused workspace.</p>
          <ul className="mt-10 space-y-5">
            {POINTS.map((p) => (
              <li key={p.title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/20">
                  <p.icon className="h-5 w-5" />
                </span>
                <span>
                  <span className="block font-semibold">{p.title}</span>
                  <span className="text-sm text-blue-100">{p.text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative flex items-center gap-2 text-sm text-blue-100">
          <CheckCircle2 className="h-4 w-4" /> Built for startups, sales teams and growing businesses.
        </p>
      </div>

      {/* Form panel */}
      <div className="flex flex-col bg-white px-6 py-10 sm:px-12">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto my-auto w-full max-w-md py-10">
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-muted">{footer}</div>}
        </div>
        <p className="text-center text-xs text-subtle">© {new Date().getFullYear()} SalesPilot. All rights reserved.</p>
      </div>
    </div>
  );
}
