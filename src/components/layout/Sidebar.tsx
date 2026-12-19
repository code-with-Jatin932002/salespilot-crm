import { NavLink } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useAppDispatch, useAppSelector } from '@/store';
import { setMobileNav, toggleSidebar } from '@/store/uiSlice';
import { cn } from '@/utils/cn';
import { NAV_SECTIONS } from './navigation';

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 shadow-sm shadow-brand-600/30">
        <svg viewBox="0 0 32 32" className="h-5 w-5" aria-hidden>
          <path d="M7 22 14 9l3.6 7L21 11l3 11" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      {!collapsed && (
        <span className="text-[17px] font-semibold tracking-tight text-ink">
          Sales<span className="text-brand-600">Pilot</span>
        </span>
      )}
    </div>
  );
}

function NavContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { can, organization, isSuperAdmin, aiOn } = useAuth();
  const sections = NAV_SECTIONS.map((s) => ({
    ...s,
    items: s.items.filter(
      (i) => (!i.superAdminOnly || isSuperAdmin) && (!i.needsOrg || organization) && (i.perms.length === 0 || can(...i.perms)) && (!i.aiFeature || aiOn(i.aiFeature)),
    ),
  })).filter((s) => s.items.length > 0);

  return (
    <nav className="scrollbar-thin flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Main">
      {sections.map((section) => (
        <div key={section.title}>
          {!collapsed && <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-subtle uppercase">{section.title}</p>}
          <ul className="space-y-0.5">
            {section.items.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={onNavigate}
                  title={collapsed ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] font-medium transition-colors',
                      collapsed && 'justify-center px-0',
                      isActive ? 'bg-brand-50 text-brand-700' : 'text-ink-2 hover:bg-slate-100 hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-brand-600' : 'text-subtle group-hover:text-muted')} />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function Sidebar() {
  const dispatch = useAppDispatch();
  const { sidebarCollapsed: collapsed, mobileNavOpen } = useAppSelector((s) => s.ui);
  const { organization } = useAuth();

  return (
    <>
      {/* Desktop */}
      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 flex-col border-r border-line bg-white transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <div className={cn('flex h-16 items-center border-b border-line', collapsed ? 'justify-center' : 'px-5')}>
          <Logo collapsed={collapsed} />
        </div>
        <NavContent collapsed={collapsed} />
        <div className="border-t border-line p-3">
          {!collapsed && organization && (
            <div className="mb-2 rounded-lg bg-slate-50 px-3 py-2.5">
              <p className="text-[11px] font-medium tracking-wide text-subtle uppercase">Organization</p>
              <p className="truncate text-[13px] font-semibold text-ink">{organization.name}</p>
            </div>
          )}
          <button
            onClick={() => dispatch(toggleSidebar())}
            className="flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition hover:bg-slate-100 hover:text-ink"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
            {!collapsed && 'Collapse'}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-slate-900/40" onClick={() => dispatch(setMobileNav(false))} />
          <aside className="absolute inset-y-0 left-0 flex w-72 animate-slide-in-left flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-line px-5">
              <Logo />
              <button onClick={() => dispatch(setMobileNav(false))} className="rounded-lg p-1.5 text-muted hover:bg-slate-100" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavContent collapsed={false} onNavigate={() => dispatch(setMobileNav(false))} />
            {organization && (
              <div className="border-t border-line p-4">
                <p className="text-[11px] font-medium tracking-wide text-subtle uppercase">Organization</p>
                <p className="truncate text-sm font-semibold text-ink">{organization.name}</p>
              </div>
            )}
          </aside>
        </div>
      )}
    </>
  );
}
