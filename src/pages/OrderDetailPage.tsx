import { StageBadge } from '../components/StageBadge';
import { formatCurrency, useOrders } from '../context/OrdersContext';
import { OrderStage } from '../types/orders';

const TIMELINE_STAGES: ReadonlyArray<OrderStage> = [
  'Order received',
  'Order placed',
  'In production',
  'Ready to pick',
  'Dispatched',
];

function getTimelineStageIndex(stage: OrderStage): number {
  switch (stage) {
    case 'Order received':
      return 0;
    case 'Order placed':
      return 1;
    case 'In production':
      return 2;
    case 'Ready to pick':
    case 'Packing':
    case 'In picking wave':
      return 3;
    case 'Dispatched':
      return 4;
    default:
      return -1;
  }
}

export function OrderDetailPage() {
  const {
    selectedOrder,
    navigate,
    advanceOrderStage,
    openPrintDoc,
    orders,
    selectOrder,
  } = useOrders();

  const order = selectedOrder;
  if (!order) {
    return (
      <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col items-center justify-center gap-4 text-center">
        <p className="font-headline text-title-lg text-light-on-surface">
          No purchase order selected
        </p>
        <p className="font-body text-body-md text-light-on-surface-variant max-w-md">
          Create your first purchase order to view fulfillment details and print documents.
        </p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('orders', { stageFilter: 'all' })}
            className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low cursor-pointer"
          >
            Back to orders
          </button>
          <button
            type="button"
            onClick={() => navigate('create-po')}
            className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
          >
            Create purchase order
          </button>
        </div>
      </main>
    );
  }

  const currentStageIndex = getTimelineStageIndex(order.stage);

  const renderPrimaryAction = () => {
    if (order.stage === 'Order received') {
      return (
        <button
          type="button"
          onClick={() => advanceOrderStage(order.id, 'Order placed')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
        >
          <span className="font-label text-label-lg">Move to Order placed</span>
        </button>
      );
    }

    if (order.stage === 'Order placed') {
      return (
        <button
          type="button"
          onClick={() => advanceOrderStage(order.id, 'In production')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
        >
          <span className="font-label text-label-lg">Move to In production</span>
        </button>
      );
    }

    if (order.stage === 'In production') {
      return (
        <button
          type="button"
          onClick={() => advanceOrderStage(order.id, 'Ready to pick')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
        >
          <span className="font-label text-label-lg">Move to Ready to pick</span>
        </button>
      );
    }

    if (order.stage === 'Ready to pick' || order.stage === 'Packing' || order.stage === 'In picking wave') {
      return (
        <button
          type="button"
          onClick={() => advanceOrderStage(order.id, 'Dispatched')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
        >
          <span className="font-label text-label-lg">Mark as Dispatched</span>
        </button>
      );
    }

    if (order.stage === 'Dispatched') {
      return (
        <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-DEFAULT bg-success-container text-on-success-container font-label text-label-lg whitespace-nowrap">
          <span className="material-symbols-outlined material-symbols-filled text-[18px]" aria-hidden="true">
            check_circle
          </span>
          Dispatched
        </span>
      );
    }

    return (
      <button
        type="button"
        onClick={() => advanceOrderStage(order.id, 'Order received')}
        className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
      >
        <span className="font-label text-label-lg">Move to Order received</span>
      </button>
    );
  };

  return (
    <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col gap-gutter-xl">
      {/* Contextual Detail Header */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigate('orders')}
            className="inline-flex items-center gap-1.5 font-label text-label-md text-light-on-surface-variant hover:text-light-primary w-fit transition-colors duration-100 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>Back to orders queue</span>
          </button>

          <label className="inline-flex items-center gap-2 text-body-sm text-light-on-surface-variant">
            <span>Inspect PO:</span>
            <select
              aria-label="Switch active purchase order"
              value={order.id}
              onChange={(e) => selectOrder(e.target.value)}
              className="rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1 font-mono text-mono-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.poNumber} — {o.accountName}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-lg">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="font-mono text-headline-lg text-light-on-surface tabular-nums">
              {order.poNumber}
            </h1>
            <StageBadge stage={order.stage} />

            <div className="flex flex-wrap items-center gap-5 sm:pl-4 sm:border-l sm:border-light-outline-variant">
              <div className="flex flex-col">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Order date
                </span>
                <span className="font-body text-body-md text-light-on-surface tabular-nums">
                  {order.orderDate || '—'}
                </span>
              </div>

              <div className="flex flex-col">
                <span className="font-label text-label-md text-light-on-surface-variant">
                  Estimated dispatch date
                </span>
                <span className="font-body text-body-md text-light-on-surface tabular-nums">
                  {order.estimatedDispatchDate || '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => openPrintDoc([order], 'packing-slip')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
            >
              <span className="font-label text-label-lg">Print packing slip</span>
            </button>

            {renderPrimaryAction()}
          </div>
        </div>
      </section>

      {/* 4 Key Attribute Cards */}
      <section
        aria-label="Order attributes"
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch"
      >
        <article className="h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-5 flex flex-col gap-1.5">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Party name
          </span>
          <p className="font-title text-title-md text-light-on-surface">
            {order.accountName || '—'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-5 flex flex-col gap-1.5">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Purchase party
          </span>
          <p className="font-title text-title-md text-light-on-surface">
            {order.purchaseCompany || '—'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-5 flex flex-col gap-1.5">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Loading plant
          </span>
          <p className="font-title text-title-md text-light-on-surface">
            {order.vaultSource || '—'}
          </p>
        </article>

        <article className="h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-5 flex flex-col gap-2">
          <span className="font-label text-label-md text-light-on-surface-variant">
            Order details
          </span>
          <dl className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className="font-label text-label-md text-light-on-surface-variant shrink-0">
                Size
              </dt>
              <dd className="font-body text-body-md text-light-on-surface text-right">
                {order.lineItems.length
                  ? order.lineItems.map((li) => li.name.split(' (')[0]).join(', ')
                  : '—'}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <dt className="font-label text-label-md text-light-on-surface-variant shrink-0">
                Quantity
              </dt>
              <dd className="font-body text-body-md text-light-on-surface text-right tabular-nums">
                {order.cases.toLocaleString('en-IN')} {order.unitLabel}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-3 pt-1 border-t border-light-outline-variant">
              <dt className="font-label text-label-md text-light-on-surface-variant shrink-0">
                Amount
              </dt>
              <dd className="font-title text-title-md text-light-on-surface text-right tabular-nums">
                {formatCurrency(order.totalAmount, order.currency)}
              </dd>
            </div>
          </dl>
        </article>
      </section>

      {/* Timeline & Ship-to Destination */}
      <section className="grid grid-cols-12 gap-gutter-lg items-start">
        <article className="col-span-12 lg:col-span-8 bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col gap-5">
          <h2 className="font-headline text-title-lg text-light-on-surface">
            Timeline
          </h2>

          <ol className="flex flex-col gap-4">
            {TIMELINE_STAGES.map((stageLabel, idx) => {
              const isCompleted =
                order.stage === 'Dispatched' ||
                (currentStageIndex >= 0 && idx < currentStageIndex);
              const isCurrent =
                order.stage !== 'Dispatched' && idx === currentStageIndex;

              let detailText = 'Pending';
              if (isCompleted) {
                if (idx === 0 && order.orderDate) {
                  detailText = `Completed · ${order.orderDate}`;
                } else if (idx === 4 && order.estimatedDispatchDate) {
                  detailText = `Completed · ${order.estimatedDispatchDate}`;
                } else {
                  detailText = 'Completed';
                }
              } else if (isCurrent) {
                if (idx === 0 && order.orderDate) {
                  detailText = `Current status · ${order.orderDate}`;
                } else {
                  detailText = 'Current status';
                }
              } else if (idx === 4 && order.estimatedDispatchDate) {
                detailText = `Est. dispatch · ${order.estimatedDispatchDate}`;
              }

              return (
                <li key={stageLabel} className="flex items-start gap-3">
                  {isCompleted ? (
                    <span
                      className="material-symbols-outlined material-symbols-filled text-[20px] text-success mt-0.5 shrink-0"
                      aria-hidden="true"
                    >
                      check_circle
                    </span>
                  ) : isCurrent ? (
                    <span
                      className="material-symbols-outlined text-[20px] text-light-primary mt-0.5 shrink-0"
                      aria-hidden="true"
                    >
                      radio_button_checked
                    </span>
                  ) : (
                    <span
                      className="material-symbols-outlined text-[20px] text-light-outline mt-0.5 shrink-0"
                      aria-hidden="true"
                    >
                      radio_button_unchecked
                    </span>
                  )}
                  <div className="flex flex-col">
                    <span
                      className={`font-label text-label-md ${
                        isCompleted
                          ? 'text-light-on-surface'
                          : isCurrent
                          ? 'text-light-primary'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {stageLabel}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                      {detailText}
                    </span>
                  </div>
                </li>
              );
            })}
          </ol>
        </article>

        <aside className="col-span-12 lg:col-span-4 flex flex-col gap-gutter-lg">
          <article className="bg-light-surface-container-low rounded-md border border-light-outline-variant p-6 flex flex-col gap-3">
            <h2 className="font-title text-title-md text-light-on-surface">
              Ship-to destination
            </h2>
            <p className="font-body text-body-md text-light-on-surface">
              {order.shipTo.facility}
              <br />
              {order.shipTo.address}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Receiving contact: {order.shipTo.contact}
            </p>
          </article>
        </aside>
      </section>
    </main>
  );
}
