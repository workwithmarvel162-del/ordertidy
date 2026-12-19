import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BrandMark } from './BrandMark.tsx';
import { FooterBrandReveal } from './FooterBrandReveal.tsx';

interface LayoutProps {
  children: ReactNode;
  wide?: boolean;
}

export function Layout({ children, wide = false }: LayoutProps) {
  const location = useLocation();
  const isHome = location.pathname === '/';
  const isCreatePage = location.pathname === '/new';

  return (
    <div className="min-h-screen flex flex-col text-stone-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to content
      </a>

      <header className="no-print sticky top-0 z-30 border-b border-stone-200/70 bg-canvas/80 backdrop-blur-md">
        <div
          className={`mx-auto flex items-center justify-between px-4 py-3 ${
            wide ? 'max-w-5xl' : 'max-w-3xl'
          }`}
        >
          <Link
            to="/"
            className="group flex items-center gap-2.5 rounded-xl px-1 py-1 text-lg font-bold tracking-tight text-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <BrandMark className="h-9 w-9 transition group-hover:opacity-90" />
            <span>OrderTidy</span>
          </Link>

          {!isHome && !isCreatePage && (
            <Link
              to="/new"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-brand px-3.5 py-2 text-sm font-semibold text-white shadow-card transition hover:bg-brand-hover focus:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>New Order</span>
            </Link>
          )}
        </div>
      </header>

      <main
        id="main-content"
        className={`flex-1 w-full mx-auto px-4 py-6 animate-fade-in ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}
        tabIndex={-1}
      >
        {children}
      </main>

      <footer className="no-print border-t border-stone-200/60 px-4 pb-5 pt-4 text-center text-xs text-stone-500">
        <FooterBrandReveal />
        <div className="mx-auto mt-2 max-w-3xl space-y-1">
          <p>Orders are stored locally in this browser only and are not synced across devices.</p>
          <p className="text-stone-400">
            © {new Date().getFullYear()} OrderTidy · AI extraction with human review before
            confirmation
          </p>
        </div>
      </footer>
    </div>
  );
}
