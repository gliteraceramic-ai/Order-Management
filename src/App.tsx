import { useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { PrintableDocModal } from './components/PrintableDocModal';
import { TopNav } from './components/TopNav';
import { OrdersProvider, useOrders } from './context/OrdersContext';
import { AUTHORIZED_EMAIL } from './firebase';
import { AccountsPage } from './pages/AccountsPage';
import { CreatePurchaseOrderPage } from './pages/CreatePurchaseOrderPage';
import { DashboardPage } from './pages/DashboardPage';
import { MastersPage } from './pages/MastersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersQueuePage } from './pages/OrdersQueuePage';
import { SignInPage } from './pages/SignInPage';

function EmailVerificationBanner() {
  const { emailVerified, sendVerification, refreshVerificationStatus } = useOrders();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (emailVerified) return null;

  const handleSend = async () => {
    setBusy(true);
    const res = await sendVerification();
    setBusy(false);
    setNotice(
      res.ok
        ? `Verification link sent to ${AUTHORIZED_EMAIL}.`
        : res.error || 'Could not send verification email.'
    );
  };

  const handleRefresh = async () => {
    setBusy(true);
    const verified = await refreshVerificationStatus();
    setBusy(false);
    if (!verified) {
      setNotice('Email is not verified yet. Open the verification link in your inbox, then refresh.');
    }
  };

  return (
    <div className="bg-warning-container text-on-warning-container border-b border-light-outline-variant px-4 md:px-page-margin py-2.5 no-print">
      <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <p className="font-body text-body-sm">
          {notice ||
            `Verify ${AUTHORIZED_EMAIL} to enable cloud Firestore sync across devices.`}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleSend()}
            className="px-3 py-1 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer disabled:opacity-60"
          >
            Send verification email
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRefresh()}
            className="px-3 py-1 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-md hover:bg-light-primary-container cursor-pointer disabled:opacity-60"
          >
            Check status
          </button>
        </div>
      </div>
    </div>
  );
}

function AppShell() {
  const { authReady, session, activeView } = useOrders();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-light-surface">
        <span className="font-body text-body-md text-light-on-surface-variant">
          Checking session...
        </span>
      </div>
    );
  }

  if (!session) {
    return <SignInPage />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-light-surface">
      <TopNav />
      <EmailVerificationBanner />
      {activeView === 'dashboard' && <DashboardPage />}
      {activeView === 'orders' && <OrdersQueuePage />}
      {activeView === 'fulfillment' && <OrderDetailPage />}
      {activeView === 'create-po' && <CreatePurchaseOrderPage />}
      {activeView === 'party' && <AccountsPage />}
      {activeView === 'masters' && <MastersPage />}
      <Footer />
      <PrintableDocModal />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <OrdersProvider>
        <AppShell />
      </OrdersProvider>
    </ErrorBoundary>
  );
}
