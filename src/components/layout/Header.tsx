import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Briefcase, Building2, ChevronDown, Contact as ContactIcon, KeyRound, LogOut, Menu, Search, Settings, Target, UserRound } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useDebounce } from '@/hooks/useDebounce';
import { searchApi } from '@/services/crm';
import { useAppDispatch } from '@/store';
import { logout } from '@/store/authSlice';
import { setMobileNav } from '@/store/uiSlice';
import type { SearchResults } from '@/types';
import { ROLE_LABEL, STAGE_LABEL, formatCurrency, fullName } from '@/utils/format';
import { Avatar, Dropdown } from '../common';
import { Notifications } from './Notifications';
import { NAV_SECTIONS } from './navigation';

function GlobalSearch() {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  // Results are tagged with their query so stale responses are never shown.
  const [res, setRes] = useState<{ q: string; data: SearchResults | null } | null>(null);
  const debounced = useDebounce(q.trim(), 250);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  useClickOutside(ref, () => setOpen(false));

  useEffect(() => {
    if (debounced.length < 2) return;
    let cancelled = false;
    searchApi
      .search(debounced)
      .then((r) => !cancelled && setRes({ q: debounced, data: r }))
      .catch(() => !cancelled && setRes({ q: debounced, data: null }));
    return () => {
      cancelled = true;
    };
  }, [debounced]);
  const loading = res?.q !== debounced;
  const results = loading ? null : res!.data;

  // "/" focuses search.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);

  const go = (to: string) => {
    setOpen(false);
    setQ('');
    navigate(to);
  };
  const total = results ? results.leads.length + results.contacts.length + results.deals.length + results.companies.length : 0;

  return (
    <div ref={ref} className="relative w-full max-w-md">
      <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle" />
      <input
        ref={inputRef}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        placeholder="Search leads, contacts, companies, deals…"
        aria-label="Global search"
        className="h-9 w-full rounded-lg border border-transparent bg-slate-100 pr-10 pl-9 text-[13px] transition placeholder:text-subtle focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-100 focus:outline-none"
      />
      <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border border-line bg-white px-1.5 text-[10px] font-medium text-subtle sm:block">
        /
      </kbd>
      {open && debounced.length >= 2 && (
        <div className="absolute top-11 left-0 z-40 w-full animate-fade-in overflow-hidden rounded-xl border border-line bg-white shadow-[var(--shadow-pop)]">
          {loading && !results ? (
            <p className="px-4 py-6 text-center text-[13px] text-muted">Searching…</p>
          ) : total === 0 ? (
            <p className="px-4 py-6 text-center text-[13px] text-muted">No matches for “{debounced}”</p>
          ) : (
            <div className="scrollbar-thin max-h-96 overflow-y-auto py-1">
              {results!.leads.length > 0 && (
                <Group label="Leads">
                  {results!.leads.map((l) => (
                    <ResultRow key={l.id} icon={<Target />} title={`${l.firstName} ${l.lastName}`} subtitle={l.company ?? ''} onClick={() => go(`/leads/${l.id}`)} />
                  ))}
                </Group>
              )}
              {results!.contacts.length > 0 && (
                <Group label="Contacts">
                  {results!.contacts.map((c) => (
                    <ResultRow key={c.id} icon={<ContactIcon />} title={`${c.firstName} ${c.lastName}`} subtitle={c.company ?? c.email ?? ''} onClick={() => go(`/contacts/${c.id}`)} />
                  ))}
                </Group>
              )}
              {results!.companies.length > 0 && (
                <Group label="Companies">
                  {results!.companies.map((c) => (
                    <ResultRow key={c.id} icon={<Building2 />} title={c.name} subtitle={c.industry ?? ''} onClick={() => go(`/companies/${c.id}`)} />
                  ))}
                </Group>
              )}
              {results!.deals.length > 0 && (
                <Group label="Deals">
                  {results!.deals.map((d) => (
                    <ResultRow
                      key={d.id}
                      icon={<Briefcase />}
                      title={d.title}
                      subtitle={`${STAGE_LABEL[d.stage]} · ${formatCurrency(d.value, d.currency)}`}
                      onClick={() => go(`/deals/${d.id}`)}
                    />
                  ))}
                </Group>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const Group = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="py-1">
    <p className="px-4 py-1 text-[11px] font-semibold tracking-wider text-subtle uppercase">{label}</p>
    {children}
  </div>
);

const ResultRow = ({ icon, title, subtitle, onClick }: { icon: React.ReactNode; title: string; subtitle: string; onClick: () => void }) => (
  <button onClick={onClick} className="flex w-full items-center gap-3 px-4 py-2 text-left transition hover:bg-slate-50">
    <span className="flex h-7 w-7 items-center justify-center rounded-md bg-slate-100 text-muted [&>svg]:h-3.5 [&>svg]:w-3.5">{icon}</span>
    <span className="min-w-0">
      <span className="block truncate text-[13px] font-medium text-ink">{title}</span>
      {subtitle && <span className="block truncate text-xs text-muted">{subtitle}</span>}
    </span>
  </button>
);

export function Header() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, organization, role, isSuperAdmin } = useAuth();
  const current = NAV_SECTIONS.flatMap((s) => s.items).find((i) => location.pathname.startsWith(i.to));

  const signOut = async () => {
    await dispatch(logout());
    toast.success('Signed out');
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-white/85 px-4 backdrop-blur-md sm:px-6">
      <button onClick={() => dispatch(setMobileNav(true))} className="rounded-lg p-2 text-muted hover:bg-slate-100 lg:hidden" aria-label="Open menu">
        <Menu className="h-5 w-5" />
      </button>
      <p className="text-sm font-semibold text-ink sm:hidden">{current?.label}</p>
      <div className="hidden flex-1 sm:block">{organization && <GlobalSearch />}</div>
      <div className="ml-auto flex items-center gap-1.5">
        <Notifications />
        <div className="mx-1.5 hidden h-6 w-px bg-line sm:block" />
        <Dropdown
          trigger={
            <button className="flex items-center gap-2.5 rounded-lg py-1 pr-2 pl-1 transition hover:bg-slate-100" aria-label="Account menu">
              <Avatar user={user} size="sm" />
              <span className="hidden text-left md:block">
                <span className="block text-[13px] leading-tight font-semibold text-ink">{fullName(user)}</span>
                <span className="block text-[11px] leading-tight text-muted">
                  {isSuperAdmin && !role ? 'Super Admin' : role ? ROLE_LABEL[role] : ''}
                  {organization && ` · ${organization.name}`}
                </span>
              </span>
              <ChevronDown className="hidden h-4 w-4 text-subtle md:block" />
            </button>
          }
          items={[
            { label: 'My profile', icon: <UserRound />, onClick: () => navigate('/settings?tab=profile') },
            { label: 'Change password', icon: <KeyRound />, onClick: () => navigate('/settings?tab=security') },
            { label: 'Settings', icon: <Settings />, onClick: () => navigate('/settings') },
            { label: 'Sign out', icon: <LogOut />, danger: true, onClick: () => void signOut() },
          ]}
        />
      </div>
    </header>
  );
}
