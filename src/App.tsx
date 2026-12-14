import { ErrorBoundary } from './components/ErrorBoundary';
import { Footer } from './components/Footer';
import { PrintableDocModal } from './components/PrintableDocModal';
import { TopNav } from './components/TopNav';
import { OrdersProvider, useOrders } from './context/OrdersContext';
import { AccountsPage } from './pages/AccountsPage';
import { CreatePurchaseOrderPage } from './pages/CreatePurchaseOrderPage';
import { DashboardPage } from './pages/DashboardPage';
import { MastersPage } from './pages/MastersPage';
import { OrderDetailPage } from './pages/OrderDetailPage';
import { OrdersQueuePage } from './pages/OrdersQueuePage';
import { SignInPage } from './pages/SignInPage';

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
