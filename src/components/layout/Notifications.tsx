import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useQuery } from '@/hooks/useQuery';
import { notificationsApi } from '@/services/crm';
import type { AppNotification } from '@/types';
import { cn } from '@/utils/cn';
import { timeAgo } from '@/utils/format';

const POLL_MS = 60_000;

/** Assignments and reminders created by the backend; refreshed on navigation and every minute. */
export function Notifications() {
  const { organization } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useClickOutside(ref, () => setOpen(false));
  const { data, refetch, error } = useQuery(() => notificationsApi.list(), [location.pathname, organization?.id], { enabled: Boolean(organization) });

  useEffect(() => {
    if (!organization) return;
    const t = setInterval(() => document.visibilityState === 'visible' && void refetch(), POLL_MS);
    return () => clearInterval(t);
  }, [organization, refetch]);

  if (!organization) return null;
  const items = data?.items ?? [];
  const unread = data?.unread ?? 0;

  const markRead = (ids?: string[]) => void notificationsApi.markRead(ids).then(refetch, () => undefined);
  const openItem = (n: AppNotification) => {
    setOpen(false);
    if (!n.readAt) markRead([n.id]);
    if (n.link) navigate(n.link);
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted transition hover:bg-slate-100 hover:text-ink"
        aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        aria-expanded={open}
      >
        <Bell className="h-[18px] w-[18px]" />
        {unread > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">{unread > 9 ? '9+' : unread}</span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 animate-fade-in rounded-xl border border-line bg-white shadow-[var(--shadow-pop)]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-sm font-semibold text-ink">Notifications</p>
            {unread > 0 && (
              <button onClick={() => markRead()} className="text-xs font-medium text-brand-700 hover:text-brand-800">
                Mark all as read
              </button>
            )}
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-8 text-center text-[13px] text-muted">{error ?? "You're all caught up"}</p>
          ) : (
            <ul className="scrollbar-thin max-h-96 overflow-y-auto py-1">
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n)} className="flex w-full gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50">
                    <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : n.type === 'TASK_OVERDUE' ? 'bg-rose-500' : 'bg-brand-500')} />
                    <span className="min-w-0">
                      <span className={cn('line-clamp-2 text-[13px]', n.readAt ? 'text-ink-2' : 'font-medium text-ink')}>{n.title}</span>
                      {n.body && <span className="line-clamp-3 text-xs whitespace-pre-line text-muted">{n.body}</span>}
                      <span className="text-xs text-subtle">{timeAgo(n.createdAt)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
