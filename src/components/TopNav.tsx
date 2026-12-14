import { useEffect, useRef, useState } from 'react';
import { useOrders } from '../context/OrdersContext';
import { AppView } from '../types/orders';
import { BrandLogo } from './BrandLogo';

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'orders', label: 'Orders' },
  { id: 'party', label: 'Party' },
  { id: 'masters', label: 'Masters' },
];

export function TopNav() {
  const {
    session,
    signOut,
    activeView,
    navigate,
    globalSearch,
    setGlobalSearch,
    eraseAllData,
  } = useOrders();
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmEraseOpen, setConfirmEraseOpen] = useState(false);
  const [erasing, setErasing] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const isNavItemActive = (itemId: AppView) => {
    if ((activeView === 'create-po' || activeView === 'fulfillment') && itemId === 'orders') {
      return true;
    }
    return activeView === itemId;
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && activeView !== 'orders') {
      navigate('orders');
    }
  };

  const handleConfirmErase = async () => {
    if (erasing) return;
    setErasing(true);
    try {
      await eraseAllData();
      setConfirmEraseOpen(false);
      navigate('dashboard');
    } finally {
      setErasing(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-14 bg-light-surface-container-lowest border-b border-light-outline-variant px-4 md:px-page-margin flex items-center justify-between gap-gutter-lg no-print">
        <div className="flex items-center gap-6 lg:gap-gutter-xl min-w-0">
          <button
            type="button"
            onClick={() => navigate('dashboard')}
            className="flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary rounded-sm shrink-0 cursor-pointer"
            aria-label="Go to Operations overview"
          >
            <BrandLogo className="h-8 w-auto object-contain" />
          </button>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-gutter-lg h-14">
            {NAV_ITEMS.map((item) => {
              const active = isNavItemActive(item.id);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`h-full inline-flex items-center border-b-2 font-label text-label-lg whitespace-nowrap shrink-0 transition-colors duration-100 cursor-pointer ${
                    active
                      ? 'border-light-primary text-light-primary'
                      : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-gutter-md shrink-0">
          <label className="relative hidden sm:flex items-center w-56 lg:w-72">
            <span className="sr-only font-label text-label-md">Search orders</span>
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant absolute left-3 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search PO #, account, or SKU..."
              className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-low pl-9 pr-3 py-1.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
          </label>

          <div className="relative pl-2 border-l border-light-outline-variant" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="flex items-center gap-2 rounded-DEFAULT px-1.5 py-1 hover:bg-light-surface-container-low transition-colors duration-100 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary"
            >
              <div className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center font-label text-label-md shrink-0">
                <span>{session?.initials || 'GC'}</span>
              </div>
              <div className="hidden lg:flex flex-col text-left">
                <span className="font-label text-label-md text-light-on-surface whitespace-nowrap">
                  {session?.name || 'Glitera Ceramic'}
                </span>
                <span className="font-body text-body-sm text-light-on-surface-variant whitespace-nowrap">
                  {session?.role || 'Ops Lead'}
                </span>
              </div>
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-56 rounded-md border border-light-outline-variant bg-light-surface-container-lowest shadow-lg py-1.5 z-50"
              >
                <div className="px-3.5 py-2 border-b border-light-outline-variant">
                  <p className="font-label text-label-md text-light-on-surface truncate">
                    {session?.name || 'Glitera Ceramic'}
                  </p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {session?.email || 'gliteraceramic@gmail.com'}
                  </p>
                </div>
                <div className="md:hidden border-b border-light-outline-variant py-1">
                  {NAV_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        navigate(item.id);
                        setMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-body-md text-light-on-surface hover:bg-light-surface-container-low cursor-pointer"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmEraseOpen(true);
                  }}
                  className="w-full text-left px-3.5 py-2 text-body-md text-light-on-surface hover:bg-light-surface-container-low flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px] text-light-on-surface-variant" aria-hidden="true">
                    delete_sweep
                  </span>
                  <span>Erase all data</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    signOut();
                  }}
                  className="w-full text-left px-3.5 py-2 text-body-md text-light-error hover:bg-light-error-container/40 flex items-center gap-2 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    logout
                  </span>
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {confirmEraseOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-scrim/50 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="erase-all-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !erasing) {
              setConfirmEraseOpen(false);
            }
          }}
        >
          <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant w-full max-w-md overflow-hidden shadow-xl">
            <div className="px-6 py-5 flex flex-col gap-2">
              <h2 id="erase-all-title" className="font-headline text-title-lg text-light-on-surface">
                Erase all data?
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                This permanently deletes all purchase orders, parties, purchase companies, loading plants, and tile sizes from your workspace.
              </p>
            </div>
            <div className="px-6 py-4 border-t border-light-outline-variant bg-light-surface-container-low flex items-center justify-end gap-3">
              <button
                type="button"
                disabled={erasing}
                onClick={() => setConfirmEraseOpen(false)}
                className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container disabled:opacity-60 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={erasing}
                onClick={() => void handleConfirmErase()}
                className="px-4 py-2 rounded-DEFAULT bg-light-error text-light-on-error font-label text-label-lg hover:opacity-90 disabled:opacity-60 cursor-pointer"
              >
                {erasing ? 'Erasing...' : 'Erase all data'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
