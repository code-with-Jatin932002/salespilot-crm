import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Maximize2, MessageSquareText, X } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { cn } from '@/utils/cn';
import { AskCrmChat } from './AskCrmChat';

/**
 * Floating "Ask Your CRM" button (bottom right) that opens the chat in a panel
 * on every page. Shown only when the organization has the feature on and the
 * member may use AI; hidden on the full /ask page. The chat stays mounted
 * after the first open, so a conversation survives closing the panel and
 * moving between pages.
 */
export function AskCrmWidget() {
  const { aiOn, organization } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (!organization || !aiOn('ASK_CRM') || pathname.startsWith('/ask')) return null;

  const show = () => {
    setOpened(true);
    setOpen(true);
  };
  // On small screens the panel covers the page, so following a source link closes it.
  const closeOnSmallScreens = () => {
    if (window.innerWidth < 640) setOpen(false);
  };

  return (
    <>
      {opened && (
        <div
          role="dialog"
          aria-label="Ask Your CRM"
          aria-hidden={!open}
          className={cn(
            'fixed z-50 flex flex-col overflow-hidden border-line bg-canvas shadow-2xl',
            'inset-0 sm:inset-auto sm:right-6 sm:bottom-24 sm:h-[min(640px,calc(100vh-8rem))] sm:w-[400px] sm:rounded-2xl sm:border',
            open ? 'animate-fade-in' : 'hidden',
          )}
        >
          <AskCrmChat
            compact
            autoFocus={open}
            onNavigate={closeOnSmallScreens}
            headerExtra={
              <>
                <Link
                  to="/ask"
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1.5 text-muted transition hover:bg-slate-100 hover:text-ink"
                  aria-label="Open full page"
                  title="Open full page"
                >
                  <Maximize2 className="h-4 w-4" />
                </Link>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-md p-1.5 text-muted transition hover:bg-slate-100 hover:text-ink"
                  aria-label="Close Ask Your CRM"
                >
                  <X className="h-4 w-4" />
                </button>
              </>
            }
          />
        </div>
      )}

      <button
        type="button"
        onClick={() => (open ? setOpen(false) : show())}
        aria-label={open ? 'Close Ask Your CRM' : 'Open Ask Your CRM'}
        aria-expanded={open}
        title="Ask Your CRM"
        className={cn(
          'fixed right-5 bottom-5 z-50 h-14 w-14 items-center justify-center rounded-full bg-brand-600 text-white shadow-lg ring-4 ring-brand-600/15 transition hover:scale-105 hover:bg-brand-700 focus-visible:ring-brand-400 focus-visible:outline-none sm:right-6 sm:bottom-6',
          // On phones the open panel is full screen and has its own close button.
          open ? 'hidden sm:flex' : 'flex',
        )}
      >
        {open ? <X className="h-6 w-6" /> : <MessageSquareText className="h-6 w-6" />}
      </button>
    </>
  );
}
