import { ClipboardCheck, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';

interface LayoutProps {
  children: ReactNode;
  wide?: boolean;
}

export function Layout({ children, wide = false }: LayoutProps) {
  const location = useLocation();
  const isCreatePage = location.pathname === '/new';

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-stone-900">
      <header className="no-print sticky top-0 z-30 border-b border-stone-200/80 bg-canvas/95 backdrop-blur-sm">
        <div
          className={`mx-auto flex items-center justify-between px-4 py-3 ${
            wide ? 'max-w-5xl' : 'max-w-3xl'
          }`}
        >
          <Link
            to="/"
            className="flex items-center gap-2.5 text-brand font-bold text-lg tracking-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-md px-1"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand text-canvas shadow-sm">
              <ClipboardCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>OrderTidy</span>
          </Link>

          {!isCreatePage && (
            <Link
              to="/new"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-hover active:scale-[0.99] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Order</span>
            </Link>
          )}
        </div>
      </header>

      <main
        className={`flex-1 w-full mx-auto px-4 py-5 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}
      >
        {children}
      </main>

      <footer className="no-print border-t border-stone-200/70 bg-subtle/40 py-4 px-4 text-center text-xs text-stone-600">
        <div className="mx-auto max-w-3xl space-y-1">
          <p>
            Orders are stored locally in this browser only and are not synced across devices.
          </p>
          <p className="text-stone-500">
            OrderTidy MVP — AI extraction with human review before confirmation.
          </p>
        </div>
      </footer>
    </div>
  );
}
