import { useEffect, useMemo, useState } from 'react';
import { StageBadge } from '../components/StageBadge';
import {
  CreatePurchaseOrderPayload,
  formatCurrency,
  useOrders,
} from '../context/OrdersContext';
import { getLocalIsoDate } from '../data/seedData';
import { OrderStage, PurchaseOrder } from '../types/orders';

const GRADE_OPTIONS = ['Premium', 'Standard', 'Commercial', 'Economy'] as const;

interface LineDraft {
  uid: string;
  size: string;
  designName: string;
  quantity: string;
  grade: string;
  pricePerBox: string;
}

interface PendingOrderPreview {
  poNumber: string;
  payload: CreatePurchaseOrderPayload;
  totalBoxes: number;
  grandTotal: number;
  linePreviews: Array<{
    key: string;
    size: string;
    designName: string;
    grade: string;
    quantity: number;
    pricePerBox: number;
    subtotal: number;
  }>;
}

export function CreatePurchaseOrderPage() {
  const {
    navigate,
    nextPoNumber,
    createPurchaseOrder,
    openPrintDoc,
    purchaseCompanies,
    loadingPlants,
    accounts,
    tileCatalog,
  } = useOrders();

  const partyOptions = useMemo(() => accounts.map((a) => a.name), [accounts]);

  const [purchaseParty, setPurchaseParty] = useState('');
  const [partyName, setPartyName] = useState('');
  const [loadingPlant, setLoadingPlant] = useState('');
  const [status, setStatus] = useState<OrderStage | ''>('');
  const [orderDate, setOrderDate] = useState(() => getLocalIsoDate());
  const [dispatchDate, setDispatchDate] = useState('');
  const [rows, setRows] = useState<LineDraft[]>([
    {
      uid: 'row-1',
      size: '',
      designName: '',
      quantity: '',
      grade: '',
      pricePerBox: '',
    },
  ]);

  const [pendingPreview, setPendingPreview] = useState<PendingOrderPreview | null>(null);
  const [createdOrder, setCreatedOrder] = useState<PurchaseOrder | null>(null);

  useEffect(() => {
    if (!pendingPreview && !createdOrder) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (createdOrder) {
          setCreatedOrder(null);
          navigate('orders', { stageFilter: 'all' });
        } else {
          setPendingPreview(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingPreview, createdOrder, navigate]);

  const summary = useMemo(() => {
    const totalQty = rows.reduce((sum, r) => sum + (parseInt(r.quantity, 10) || 0), 0);
    const grandTotal = rows.reduce(
      (sum, r) =>
        sum + (parseInt(r.quantity, 10) || 0) * (parseFloat(r.pricePerBox) || 0),
      0
    );
    return { totalQty, grandTotal };
  }, [rows]);

  const handleSizeChange = (uid: string, nextSize: string) => {
    const match = tileCatalog.find((c) => c.size === nextSize);
    setRows((prev) =>
      prev.map((r) =>
        r.uid === uid
          ? {
              ...r,
              size: nextSize,
              pricePerBox:
                match && match.defaultPrice > 0 && !r.pricePerBox
                  ? String(match.defaultPrice)
                  : r.pricePerBox,
            }
          : r
      )
    );
  };

  const handleDesignNameChange = (uid: string, val: string) => {
    setRows((prev) =>
      prev.map((r) => (r.uid === uid ? { ...r, designName: val } : r))
    );
  };

  const handleQuantityChange = (uid: string, val: string) => {
    const digitsOnly = val.replace(/[^\d]/g, '');
    setRows((prev) =>
      prev.map((r) => (r.uid === uid ? { ...r, quantity: digitsOnly } : r))
    );
  };

  const handleGradeChange = (uid: string, val: string) => {
    setRows((prev) =>
      prev.map((r) => (r.uid === uid ? { ...r, grade: val } : r))
    );
  };

  const handlePriceChange = (uid: string, val: string) => {
    const numericVal = val.replace(/[^0-9.]/g, '');
    setRows((prev) =>
      prev.map((r) => (r.uid === uid ? { ...r, pricePerBox: numericVal } : r))
    );
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        uid: `row-${Date.now()}`,
        size: '',
        designName: '',
        quantity: '',
        grade: '',
        pricePerBox: '',
      },
    ]);
  };

  const handleRemoveRow = (uid: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.uid !== uid) : prev));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !purchaseParty ||
      !partyName ||
      !loadingPlant ||
      !status ||
      !orderDate ||
      !dispatchDate
    ) {
      return;
    }
    const validRows = rows.filter(
      (r) =>
        r.size &&
        r.designName.trim() &&
        r.grade &&
        (parseInt(r.quantity, 10) || 0) > 0
    );
    if (validRows.length === 0) return;

    const items = validRows.map((r) => ({
      size: r.size,
      designName: r.designName.trim(),
      quantity: Math.max(1, parseInt(r.quantity, 10) || 1),
      grade: r.grade,
      pricePerBox: Math.max(0, parseFloat(r.pricePerBox) || 0),
    }));

    const linePreviews = items.map((item, idx) => ({
      key: `${item.size}-${idx}`,
      size: item.size,
      designName: item.designName,
      grade: item.grade,
      quantity: item.quantity,
      pricePerBox: item.pricePerBox,
      subtotal: item.quantity * item.pricePerBox,
    }));

    const totalBoxes = linePreviews.reduce((acc, item) => acc + item.quantity, 0);
    const grandTotal = linePreviews.reduce((acc, item) => acc + item.subtotal, 0);

    // Open review popup without creating or saving any order yet
    setPendingPreview({
      poNumber: nextPoNumber,
      payload: {
        purchaseCompany: purchaseParty,
        partyName,
        loadingPlant,
        status,
        orderDate,
        estimatedDispatchDate: dispatchDate,
        items,
      },
      totalBoxes,
      grandTotal,
      linePreviews,
    });
  };

  const handleConfirmCreateOrder = () => {
    if (!pendingPreview) return;
    const newOrder = createPurchaseOrder(pendingPreview.payload);
    setPendingPreview(null);
    setCreatedOrder(newOrder);
  };

  const handleCloseCreatedPopup = () => {
    setCreatedOrder(null);
    navigate('orders', { stageFilter: 'all' });
  };

  const handlePrintCreatedOrder = () => {
    if (!createdOrder) return;
    const orderToPrint = createdOrder;
    setCreatedOrder(null);
    navigate('orders', { stageFilter: 'all' });
    openPrintDoc([orderToPrint], 'packing-slip');
  };

  return (
    <>
      <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col gap-gutter-xl">
        {/* Contextual Page Header */}
        <section className="flex flex-col gap-gutter-md">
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

          <div className="flex flex-wrap items-center justify-between gap-gutter-lg">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Create purchase order
            </h1>
            <span className="font-mono text-mono-md text-light-on-surface-variant tabular-nums">
              Draft · {nextPoNumber}
            </span>
          </div>
        </section>

        {/* 2-Column Form + Live Summary */}
        <section className="grid grid-cols-12 gap-gutter-lg items-start">
          <form
            onSubmit={handleSubmit}
            className="col-span-12 lg:col-span-8 bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col gap-6"
          >
            <header className="border-b border-light-outline-variant pb-4 flex items-center justify-between gap-4">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Order details
              </h2>
              <span className="font-body text-body-sm text-light-on-surface-variant">
                All fields required
              </span>
            </header>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Purchase party
                </span>
                <select
                  value={purchaseParty}
                  onChange={(e) => setPurchaseParty(e.target.value)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                >
                  <option value="" disabled>
                    Select purchase party
                  </option>
                  {purchaseCompanies.map((company) => (
                    <option key={company} value={company}>
                      {company}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Party name
                </span>
                <select
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                >
                  <option value="" disabled>
                    Select party name
                  </option>
                  {partyOptions.map((party) => (
                    <option key={party} value={party}>
                      {party}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Loading plant
                </span>
                <select
                  value={loadingPlant}
                  onChange={(e) => setLoadingPlant(e.target.value)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                >
                  <option value="" disabled>
                    Select loading plant
                  </option>
                  {loadingPlants.map((plant) => (
                    <option key={plant} value={plant}>
                      {plant}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Status
                </span>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as OrderStage)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                >
                  <option value="" disabled>
                    Select status
                  </option>
                  <option value="Order received">Order received</option>
                  <option value="Order placed">Order placed</option>
                  <option value="In production">In production</option>
                  <option value="Ready to pick">Ready to pick</option>
                  <option value="Dispatched">Dispatched</option>
                  <option value="Pending approval">Pending approval</option>
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Order date
                </span>
                <input
                  type="date"
                  value={orderDate}
                  onChange={(e) => setOrderDate(e.target.value)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Estimated dispatch date
                </span>
                <input
                  type="date"
                  value={dispatchDate}
                  onChange={(e) => setDispatchDate(e.target.value)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>
            </div>

            {/* Multi-Size Line Items Table */}
            <div className="flex flex-col gap-3 pt-2">
              <div className="flex items-center justify-between gap-4">
                <h3 className="font-title text-title-md text-light-on-surface">
                  Tile sizes &amp; quantities
                </h3>
                <button
                  type="button"
                  onClick={handleAddRow}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-DEFAULT bg-light-surface-container-lowest text-light-primary border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    add
                  </span>
                  <span className="font-label text-label-md">Add size</span>
                </button>
              </div>

              <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[700px]">
                  <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                    <tr>
                      <th scope="col" className="px-3 py-3 text-light-on-surface-variant font-label text-label-md">
                        Size
                      </th>
                      <th scope="col" className="px-3 py-3 text-light-on-surface-variant font-label text-label-md">
                        Design name
                      </th>
                      <th scope="col" className="px-3 py-3 text-light-on-surface-variant font-label text-label-md w-28">
                        Quantity
                      </th>
                      <th scope="col" className="px-3 py-3 text-light-on-surface-variant font-label text-label-md w-36">
                        Grade
                      </th>
                      <th scope="col" className="px-3 py-3 text-light-on-surface-variant font-label text-label-md w-32">
                        Price / box
                      </th>
                      <th scope="col" className="px-2 py-3 text-light-on-surface-variant font-label text-label-md w-12">
                        <span className="sr-only">Remove</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant">
                    {rows.map((row) => (
                      <tr key={row.uid}>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label="Tile size"
                            value={row.size}
                            onChange={(e) => handleSizeChange(row.uid, e.target.value)}
                            required
                            className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                          >
                            <option value="" disabled>
                              Select size
                            </option>
                            {tileCatalog.map((opt) => (
                              <option key={opt.sku} value={opt.size}>
                                {opt.size}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            value={row.designName}
                            onChange={(e) => handleDesignNameChange(row.uid, e.target.value)}
                            placeholder="e.g. Statuario Gloss"
                            maxLength={80}
                            required
                            aria-label="Design name"
                            className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row.quantity}
                            onChange={(e) => handleQuantityChange(row.uid, e.target.value)}
                            placeholder="0"
                            required
                            aria-label="Quantity"
                            className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            aria-label="Grade"
                            value={row.grade}
                            onChange={(e) => handleGradeChange(row.uid, e.target.value)}
                            required
                            className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                          >
                            <option value="" disabled>
                              Select grade
                            </option>
                            {GRADE_OPTIONS.map((grade) => (
                              <option key={grade} value={grade}>
                                {grade}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={row.pricePerBox}
                            onChange={(e) => handlePriceChange(row.uid, e.target.value)}
                            placeholder="0.00"
                            required
                            aria-label="Price per box"
                            className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                          />
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            disabled={rows.length <= 1}
                            onClick={() => handleRemoveRow(row.uid)}
                            aria-label="Remove size row"
                            className={`inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT transition-colors duration-100 ${
                              rows.length <= 1
                                ? 'text-light-outline-variant cursor-not-allowed'
                                : 'text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-error cursor-pointer'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Form Actions */}
            <footer className="pt-4 border-t border-light-outline-variant flex flex-wrap items-center justify-end gap-4">
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => navigate('orders')}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
                >
                  <span className="font-label text-label-lg">Cancel</span>
                </button>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap cursor-pointer"
                >
                  <span className="font-label text-label-lg">Create purchase order</span>
                </button>
              </div>
            </footer>
          </form>

          {/* Right: Live Order Summary */}
          <aside className="col-span-12 lg:col-span-4 bg-light-surface-container-low rounded-md border border-light-outline-variant p-6 flex flex-col gap-5">
            <header className="flex items-center justify-between gap-2 border-b border-light-outline-variant pb-4">
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Order summary
              </h2>
              {status ? (
                <StageBadge stage={status} />
              ) : (
                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-label-md">
                  Not selected
                </span>
              )}
            </header>

            <dl className="flex flex-col gap-3">
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Purchase party
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right">
                  {purchaseParty || '—'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Party name
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right">
                  {partyName || '—'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Loading plant
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right">
                  {loadingPlant || '—'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Sizes
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right tabular-nums">
                  {rows.filter((r) => r.size).length}{' '}
                  {rows.filter((r) => r.size).length === 1 ? 'line item' : 'line items'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Total quantity
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right tabular-nums">
                  {summary.totalQty} boxes
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Order date
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right tabular-nums">
                  {orderDate || '—'}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Est. dispatch
                </dt>
                <dd className="font-body text-body-md text-light-on-surface text-right tabular-nums">
                  {dispatchDate || '—'}
                </dd>
              </div>
            </dl>

            <div className="pt-4 border-t border-light-outline-variant flex items-baseline justify-between gap-4">
              <span className="font-title text-title-md text-light-on-surface">
                Order total
              </span>
              <span className="font-headline text-headline-md text-light-primary tabular-nums">
                {formatCurrency(summary.grandTotal, 'INR')}
              </span>
            </div>
          </aside>
        </section>
      </main>

      {/* Review & Confirm Purchase Order Modal */}
      {pendingPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-light-scrim/50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPendingPreview(null);
          }}
        >
          <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant w-full max-w-2xl p-6 flex flex-col gap-5">
            <header className="flex items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 id="modal-title" className="font-headline text-title-lg text-light-on-surface">
                    Review purchase order {pendingPreview.poNumber}
                  </h2>
                  <StageBadge stage={pendingPreview.payload.status} compact />
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  Confirm the order details below before creating the purchase order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingPreview(null)}
                aria-label="Back to form"
                className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors duration-100 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-light-surface-container-low rounded-DEFAULT border border-light-outline-variant p-4">
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Purchase party
                </dt>
                <dd className="font-body text-body-md text-light-on-surface">
                  {pendingPreview.payload.purchaseCompany}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Party name
                </dt>
                <dd className="font-body text-body-md text-light-on-surface">
                  {pendingPreview.payload.partyName}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Loading plant
                </dt>
                <dd className="font-body text-body-md text-light-on-surface">
                  {pendingPreview.payload.loadingPlant}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Order date
                </dt>
                <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                  {pendingPreview.payload.orderDate}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="font-label text-label-md text-light-on-surface-variant">
                  Estimated dispatch
                </dt>
                <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                  {pendingPreview.payload.estimatedDispatchDate}
                </dd>
              </div>
            </dl>

            <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant font-label text-label-md">
                      Size
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant font-label text-label-md">
                      Design name
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant font-label text-label-md">
                      Grade
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant font-label text-label-md text-right">
                      Quantity
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant font-label text-label-md text-right">
                      Price / box
                    </th>
                    <th scope="col" className="px-4 py-2.5 text-light-on-surface-variant font-label text-label-md text-right">
                      Line total
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {pendingPreview.linePreviews.map((li) => (
                    <tr key={li.key}>
                      <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface whitespace-nowrap">
                        {li.size}
                      </td>
                      <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface">
                        {li.designName}
                      </td>
                      <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface-variant whitespace-nowrap">
                        {li.grade}
                      </td>
                      <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface text-right tabular-nums whitespace-nowrap">
                        {li.quantity} boxes
                      </td>
                      <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(li.pricePerBox, 'INR')}
                      </td>
                      <td className="px-4 py-2.5 font-body text-body-md text-light-on-surface text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(li.subtotal, 'INR')}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-light-surface-container-low border-t border-light-outline-variant">
                  <tr>
                    <td colSpan={3} className="px-4 py-3 font-title text-title-md text-light-on-surface">
                      Total
                    </td>
                    <td className="px-4 py-3 font-label text-label-lg text-light-on-surface text-right tabular-nums whitespace-nowrap">
                      {pendingPreview.totalBoxes} boxes
                    </td>
                    <td className="px-4 py-3" />
                    <td className="px-4 py-3 font-headline text-title-lg text-light-primary text-right tabular-nums whitespace-nowrap">
                      {formatCurrency(pendingPreview.grandTotal, 'INR')}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <footer className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setPendingPreview(null)}
                className="inline-flex items-center justify-center px-4 py-2 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-100 cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleConfirmCreateOrder}
                className="inline-flex items-center justify-center px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-100 cursor-pointer"
              >
                Create order
              </button>
            </footer>
          </div>
        </div>
      )}

      {/* Order Created — Print Prompt Popup */}
      {createdOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-light-scrim/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="order-created-title"
        >
          <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant shadow-xl w-full max-w-sm p-6 flex flex-col gap-5">
            <div className="flex items-start gap-3">
              <span
                className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-success-container text-on-success-container shrink-0"
                aria-hidden="true"
              >
                <span className="material-symbols-outlined text-[20px]">
                  check_circle
                </span>
              </span>
              <div className="flex flex-col gap-1">
                <h2
                  id="order-created-title"
                  className="font-headline text-title-md text-light-on-surface"
                >
                  Order is created
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Do you want to print?
                </p>
                <p className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                  {createdOrder.poNumber}
                </p>
              </div>
            </div>

            <footer className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCloseCreatedPopup}
                className="inline-flex items-center justify-center px-4 py-2 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low font-label text-label-lg transition-colors duration-100 cursor-pointer"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handlePrintCreatedOrder}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-100 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  print
                </span>
                <span>Print</span>
              </button>
            </footer>
          </div>
        </div>
      )}
    </>
  );
}
