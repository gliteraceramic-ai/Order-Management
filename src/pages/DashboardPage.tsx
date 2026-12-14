import { useMemo } from 'react';
import { StageBadge } from '../components/StageBadge';
import { formatCurrency, useOrders } from '../context/OrdersContext';
import { PurchaseOrder } from '../types/orders';

function formatTilesSizes(po: PurchaseOrder): string {
  if (!po.lineItems.length) return '—';
  return po.lineItems.map((li) => li.name.split(' (')[0]).join(', ');
}

function parseYearMonth(dateStr: string): { year: number; month: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
  };
}

export function DashboardPage() {
  const {
    orders,
    navigate,
    selectOrder,
    stageCounts,
    globalSearch,
  } = useOrders();

  const monthlySummary = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const monthLabel = now.toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });

    const monthOrders = orders.filter((o) => {
      const ym = parseYearMonth(o.orderDate);
      return ym !== null && ym.year === currentYear && ym.month === currentMonth;
    });

    const total = monthOrders.length;
    const dispatchedCount = monthOrders.filter((o) => o.stage === 'Dispatched').length;
    const dispatchedPct = total > 0 ? Math.round((dispatchedCount / total) * 1000) / 10 : 0;
    const dispatchedPctDisplay =
      total === 0
        ? '0%'
        : `${Number.isInteger(dispatchedPct) ? dispatchedPct.toFixed(0) : dispatchedPct.toFixed(1)}%`;

    return {
      monthLabel,
      total,
      dispatchedCount,
      dispatchedPct,
      dispatchedPctDisplay,
    };
  }, [orders]);

  const readyOrders = useMemo(
    () => orders.filter((o) => o.stage === 'Ready to pick'),
    [orders]
  );

  const inProductionOrders = useMemo(
    () => orders.filter((o) => o.stage === 'In production'),
    [orders]
  );

  const stagedTotalValue = useMemo(
    () => orders.reduce((sum, o) => sum + o.totalAmount, 0),
    [orders]
  );

  const recentOrders = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const filtered = q
      ? orders.filter(
          (o) =>
            o.poNumber.toLowerCase().includes(q) ||
            o.accountName.toLowerCase().includes(q) ||
            o.lineItems.some((li) => li.sku.toLowerCase().includes(q))
        )
      : orders;

    const getRecencyScore = (o: (typeof orders)[number]): number => {
      if (typeof o.lastModifiedAt === 'number' && !Number.isNaN(o.lastModifiedAt)) {
        return o.lastModifiedAt;
      }
      const parsed = Date.parse(o.orderDate);
      return Number.isNaN(parsed) ? 0 : parsed;
    };

    return [...filtered]
      .sort((a, b) => getRecencyScore(b) - getRecencyScore(a))
      .slice(0, 5);
  }, [orders, globalSearch]);

  const lastSixMonths = useMemo(() => {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, idx) => {
      const offset = 5 - idx;
      const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const year = d.getFullYear();
      const month = d.getMonth();
      const shortLabel = d.toLocaleDateString('en-US', { month: 'short' });
      const fullLabel = d.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      });
      const count = orders.filter((o) => {
        const ym = parseYearMonth(o.orderDate);
        return ym !== null && ym.year === year && ym.month === month;
      }).length;

      return {
        key: `${year}-${String(month + 1).padStart(2, '0')}`,
        shortLabel,
        fullLabel,
        count,
        isCurrent: offset === 0,
      };
    });

    const maxCount = Math.max(1, ...months.map((m) => m.count));
    const totalPOs = months.reduce((sum, m) => sum + m.count, 0);

    return {
      months,
      maxCount,
      totalPOs,
    };
  }, [orders]);

  const pipelineTotal = useMemo(() => {
    return orders.length;
  }, [orders.length]);

  const pipelineRows = [
    {
      label: 'Order received',
      count: stageCounts.orderReceived,
      barColor: 'bg-light-outline',
      filter: 'order-received' as const,
    },
    {
      label: 'Order placed',
      count: stageCounts.orderPlaced,
      barColor: 'bg-light-outline',
      filter: 'order-placed' as const,
    },
    {
      label: 'In production',
      count: stageCounts.inProduction,
      barColor: 'bg-warning',
      filter: 'in-production' as const,
    },
    {
      label: 'Ready to pick',
      count: stageCounts.ready,
      barColor: 'bg-light-primary',
      filter: 'ready' as const,
    },
    {
      label: 'Packing',
      count: stageCounts.packing,
      barColor: 'bg-light-primary-container',
      filter: 'packing' as const,
    },
    {
      label: 'Dispatched',
      count: stageCounts.dispatched,
      barColor: 'bg-success',
      filter: 'dispatched' as const,
    },
  ];

  return (
    <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col gap-gutter-xl">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-gutter-lg">
        <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
          Operations overview
        </h1>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => navigate('create-po')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-lg">Create purchase order</span>
          </button>
        </div>
      </section>

      {/* Top Summary Strip */}
      <section
        aria-label="Monthly orders and queue metrics"
        className="grid grid-cols-12 gap-gutter-lg items-stretch"
      >
        <button
          type="button"
          onClick={() => navigate('orders', { stageFilter: 'dispatched' })}
          className="col-span-12 lg:col-span-5 h-full w-full text-left bg-light-surface-container-lowest hover:bg-light-surface-container-low/60 hover:border-light-primary/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary rounded-md border border-light-outline-variant p-6 flex flex-col justify-between gap-4 transition-colors duration-100 cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 w-full">
            <h2 className="font-title text-title-md text-light-on-surface">
              {monthlySummary.monthLabel}
            </h2>
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full tabular-nums whitespace-nowrap shrink-0 ${
                monthlySummary.total === 0
                  ? 'bg-light-surface-container text-light-on-surface-variant'
                  : monthlySummary.dispatchedPct >= 80
                  ? 'bg-success-container text-on-success-container'
                  : monthlySummary.dispatchedPct >= 40
                  ? 'bg-warning-container text-on-warning-container'
                  : 'bg-light-surface-container text-light-on-surface-variant'
              }`}
            >
              <span className="font-label text-label-md">
                {monthlySummary.dispatchedPctDisplay} dispatched
              </span>
            </span>
          </div>
          <div className="flex flex-col gap-3 w-full">
            <div className="flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
                  {monthlySummary.total}
                </p>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  {monthlySummary.total === 1 ? 'PO generated' : 'POs generated'}
                </p>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                {monthlySummary.total === 0
                  ? `No POs generated in ${monthlySummary.monthLabel} yet`
                  : `${monthlySummary.dispatchedCount} of ${monthlySummary.total} dispatched (${monthlySummary.dispatchedPctDisplay})`}
              </p>
            </div>
            <div
              className="w-full h-2 rounded-full bg-light-surface-container overflow-hidden"
              role="progressbar"
              aria-valuenow={Math.round(monthlySummary.dispatchedPct)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${monthlySummary.dispatchedPctDisplay} of orders dispatched in ${monthlySummary.monthLabel}`}
            >
              <div
                className="h-full bg-success rounded-full transition-all duration-200"
                style={{ width: `${monthlySummary.dispatchedPct}%` }}
              />
            </div>
          </div>
        </button>

        <div className="col-span-12 lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-gutter-lg items-stretch">
          <article className="h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-md text-light-on-surface">
                Ready orders
              </h2>
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                inventory_2
              </span>
            </header>
            <div className="flex flex-col gap-2">
              <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
                {readyOrders.length}
              </p>
              {readyOrders.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No orders ready to pick
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {readyOrders.map((po) => (
                    <button
                      key={po.id}
                      type="button"
                      onClick={() => selectOrder(po.id)}
                      className="inline-flex items-center px-2 py-0.5 rounded-DEFAULT bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant font-mono text-mono-sm text-light-primary hover:underline tabular-nums transition-colors cursor-pointer"
                    >
                      {po.poNumber}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </article>

          <article className="h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col justify-between gap-3">
            <header className="flex items-center justify-between gap-2">
              <h2 className="font-title text-title-md text-light-on-surface">
                In production
              </h2>
              <span
                className="material-symbols-outlined text-[20px] text-warning"
                aria-hidden="true"
              >
                precision_manufacturing
              </span>
            </header>
            <div className="flex flex-col gap-2">
              <p className="font-headline text-display-lg text-light-on-surface tabular-nums">
                {inProductionOrders.length}
              </p>
              {inProductionOrders.length === 0 ? (
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  No orders in production
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {inProductionOrders.map((po) => (
                    <button
                      key={po.id}
                      type="button"
                      onClick={() => selectOrder(po.id)}
                      className="inline-flex items-center px-2 py-0.5 rounded-DEFAULT bg-light-surface-container-low hover:bg-light-surface-container border border-light-outline-variant font-mono text-mono-sm text-light-primary hover:underline tabular-nums transition-colors cursor-pointer"
                    >
                      {po.poNumber}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </article>
        </div>
      </section>

      {/* 2-Column Split: Pipeline + Urgent Exceptions Queue */}
      <section className="grid grid-cols-12 gap-gutter-lg items-stretch">
        <article className="col-span-12 lg:col-span-7 h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col justify-between gap-6">
          <header className="flex items-center justify-between gap-4">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Pipeline
            </h2>
            <button
              type="button"
              onClick={() => navigate('orders', { stageFilter: 'all' })}
              className="font-label text-label-md text-light-primary hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Filter by stage
            </button>
          </header>

          <div className="flex flex-col gap-4">
            {pipelineRows.map((row) => {
              const pct = Math.min(100, Math.round((row.count / Math.max(1, pipelineTotal)) * 1000) / 10);
              return (
                <button
                  key={row.label}
                  type="button"
                  onClick={() => navigate('orders', { stageFilter: row.filter })}
                  className="grid grid-cols-12 items-center gap-4 text-left group rounded-sm py-0.5 hover:bg-light-surface-container-low/70 transition-colors cursor-pointer"
                >
                  <span className="col-span-4 font-label text-label-md text-light-on-surface group-hover:text-light-primary transition-colors">
                    {row.label}
                  </span>
                  <div className="col-span-6 h-2.5 rounded-full bg-light-surface-container overflow-hidden">
                    <div
                      className={`h-full ${row.barColor} rounded-full transition-all duration-200`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="col-span-2 text-right font-mono text-mono-md text-light-on-surface tabular-nums">
                    {row.count} POs
                  </span>
                </button>
              );
            })}
          </div>

          <footer className="pt-4 border-t border-light-outline-variant flex items-center justify-end text-body-sm text-light-on-surface-variant">
            <span className="tabular-nums">
              Total staged value: {formatCurrency(stagedTotalValue, 'INR')}
            </span>
          </footer>
        </article>

        <article className="col-span-12 lg:col-span-5 h-full bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col justify-between gap-6">
          <header className="flex items-center justify-between gap-2">
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Monthly review
            </h2>
            <span className="font-label text-label-md text-light-on-surface-variant tabular-nums whitespace-nowrap shrink-0">
              {lastSixMonths.totalPOs} {lastSixMonths.totalPOs === 1 ? 'PO' : 'POs'} · Last 6 months
            </span>
          </header>

          <div
            className="flex-1 flex flex-col justify-end gap-3"
            role="img"
            aria-label={`POs generated over the last 6 months: ${lastSixMonths.months
              .map((m) => `${m.fullLabel} ${m.count}`)
              .join(', ')}`}
          >
            <div className="relative pt-6">
              {/* Subtle horizontal reference lines */}
              <div
                className="pointer-events-none absolute inset-x-0 top-6 bottom-7 flex flex-col justify-between"
                aria-hidden="true"
              >
                <div className="border-t border-dashed border-light-outline-variant/60" />
                <div className="border-t border-dashed border-light-outline-variant/60" />
                <div className="border-t border-light-outline-variant" />
              </div>

              <div className="relative grid grid-cols-6 gap-2.5 items-end">
                {lastSixMonths.months.map((m) => {
                  const heightPct =
                    m.count > 0
                      ? Math.max(12, Math.round((m.count / lastSixMonths.maxCount) * 100))
                      : 0;

                  return (
                    <div
                      key={m.key}
                      title={`${m.fullLabel}: ${m.count} ${m.count === 1 ? 'PO' : 'POs'}`}
                      className="flex flex-col items-center gap-2"
                    >
                      <div className="w-full h-40 flex flex-col items-center justify-end gap-1.5">
                        <span
                          className={`font-mono text-mono-sm tabular-nums ${
                            m.count > 0
                              ? 'text-light-on-surface font-medium'
                              : 'text-light-on-surface-variant/60'
                          }`}
                        >
                          {m.count}
                        </span>
                        <div className="w-full max-w-10 flex-1 flex items-end justify-center">
                          <div
                            className={`w-full rounded-t-DEFAULT transition-all duration-200 ${
                              m.count === 0
                                ? 'h-1 bg-light-surface-container-high'
                                : m.isCurrent
                                ? 'bg-light-primary'
                                : 'bg-light-primary/65 hover:bg-light-primary'
                            }`}
                            style={m.count > 0 ? { height: `${heightPct}%` } : undefined}
                          />
                        </div>
                      </div>
                      <span
                        className={`font-label text-label-md tabular-nums ${
                          m.isCurrent
                            ? 'text-light-on-surface font-medium'
                            : 'text-light-on-surface-variant'
                        }`}
                      >
                        {m.shortLabel}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </article>
      </section>

      {/* Bottom Recent Actions Table */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-headline text-title-lg text-light-on-surface">
            Recent actions
          </h2>
          <button
            type="button"
            onClick={() => navigate('orders', { stageFilter: 'all' })}
            className="font-label text-label-md text-light-primary hover:underline cursor-pointer"
          >
            See all {stageCounts.all} orders
          </button>
        </div>

        <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  PO number
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  Order date
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  Party name
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  Tiles size
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right whitespace-nowrap">
                  Quantity
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  Purchase company
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {recentOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-4 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                  >
                    {globalSearch.trim()
                      ? `No purchase orders match "${globalSearch}".`
                      : 'No purchase orders yet.'}
                  </td>
                </tr>
              ) : (
                recentOrders.map((po) => (
                  <tr
                    key={po.id}
                    onClick={() => selectOrder(po.id)}
                    className="hover:bg-light-surface-container-low transition-colors duration-100 cursor-pointer"
                  >
                    <td className="px-4 py-3.5 font-mono text-mono-md text-light-primary tabular-nums whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          selectOrder(po.id);
                        }}
                        className="hover:underline cursor-pointer"
                      >
                        {po.poNumber}
                      </button>
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface-variant tabular-nums whitespace-nowrap">
                      {po.orderDate || '—'}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                      {po.accountName}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                      {formatTilesSizes(po)}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface text-right tabular-nums whitespace-nowrap">
                      {po.cases} {po.unitLabel}
                    </td>
                    <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                      {po.purchaseCompany || '—'}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <StageBadge stage={po.stage} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
