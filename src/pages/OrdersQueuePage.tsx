import { FormEvent, useEffect, useMemo, useState } from 'react';
import { StageBadge } from '../components/StageBadge';
import {
  formatCurrency,
  getStageCategory,
  useOrders,
} from '../context/OrdersContext';
import { PurchaseOrder, StageFilterKey } from '../types/orders';

const PAGE_SIZE = 6;
const GRADE_OPTIONS = ['Premium', 'Standard', 'Commercial', 'Economy'] as const;

interface EditLineRow {
  uid: string;
  id?: string;
  size: string;
  designName: string;
  quantity: string;
  grade: string;
  pricePerBox: string;
}

function isEditableStage(stage: PurchaseOrder['stage']): boolean {
  return stage === 'Order received' || stage === 'Order placed';
}

function extractDesignFromLineItem(
  li: PurchaseOrder['lineItems'][number]
): string {
  const parenMatch = /\(([^)]+)\)$/.exec(li.name.trim());
  if (parenMatch && parenMatch[1].trim()) {
    return parenMatch[1].trim();
  }
  return li.sku || li.name;
}

export function OrdersQueuePage() {
  const {
    orders,
    tileCatalog,
    navigate,
    selectOrder,
    updateOrderItems,
    queueStageFilter,
    setQueueStageFilter,
    globalSearch,
    setGlobalSearch,
    stageCounts,
  } = useOrders();

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [editingOrder, setEditingOrder] = useState<PurchaseOrder | null>(null);
  const [editRows, setEditRows] = useState<EditLineRow[]>([]);
  const [editError, setEditError] = useState<string>('');

  const openEditModal = (po: PurchaseOrder) => {
    if (!isEditableStage(po.stage)) return;
    const rows: EditLineRow[] =
      po.lineItems.length > 0
        ? po.lineItems.map((li, idx) => {
            const matchedCatalog = tileCatalog.find(
              (opt) =>
                opt.label === li.name ||
                opt.size === li.name ||
                opt.size === li.name.split(' (')[0] ||
                opt.sku === li.sku
            );
            const size = matchedCatalog
              ? matchedCatalog.size
              : li.name.split(' (')[0] || '';
            const grade = GRADE_OPTIONS.includes(
              li.expiryOrBatch as (typeof GRADE_OPTIONS)[number]
            )
              ? li.expiryOrBatch
              : 'Premium';
            return {
              uid: `${li.id}-${idx}`,
              id: li.id,
              size,
              designName: extractDesignFromLineItem(li),
              quantity: String(li.requestedQty),
              grade,
              pricePerBox: String(li.unitPrice),
            };
          })
        : [
            {
              uid: `new-${Date.now()}`,
              size: '',
              designName: '',
              quantity: '',
              grade: '',
              pricePerBox: '',
            },
          ];
    setEditRows(rows);
    setEditError('');
    setEditingOrder(po);
  };

  const closeEditModal = () => {
    setEditingOrder(null);
    setEditRows([]);
    setEditError('');
  };

  useEffect(() => {
    if (!editingOrder) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeEditModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editingOrder]);

  const handleEditSizeChange = (uid: string, nextSize: string) => {
    setEditError('');
    const matched = tileCatalog.find((opt) => opt.size === nextSize);
    setEditRows((prev) =>
      prev.map((row) =>
        row.uid === uid
          ? {
              ...row,
              size: nextSize,
              pricePerBox:
                matched && matched.defaultPrice > 0 && !row.pricePerBox
                  ? String(matched.defaultPrice)
                  : row.pricePerBox,
            }
          : row
      )
    );
  };

  const handleEditDesignChange = (uid: string, value: string) => {
    setEditError('');
    setEditRows((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, designName: value } : row))
    );
  };

  const handleEditQuantityChange = (uid: string, value: string) => {
    setEditError('');
    const digitsOnly = value.replace(/[^\d]/g, '');
    setEditRows((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, quantity: digitsOnly } : row))
    );
  };

  const handleEditGradeChange = (uid: string, value: string) => {
    setEditError('');
    setEditRows((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, grade: value } : row))
    );
  };

  const handleEditPriceChange = (uid: string, value: string) => {
    setEditError('');
    const numericVal = value.replace(/[^0-9.]/g, '');
    setEditRows((prev) =>
      prev.map((row) => (row.uid === uid ? { ...row, pricePerBox: numericVal } : row))
    );
  };

  const handleAddEditRow = () => {
    setEditRows((prev) => [
      ...prev,
      {
        uid: `row-${Date.now()}-${prev.length}`,
        size: '',
        designName: '',
        quantity: '',
        grade: '',
        pricePerBox: '',
      },
    ]);
  };

  const handleRemoveEditRow = (uid: string) => {
    setEditRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.uid !== uid)));
  };

  const handleSaveEditOrder = (e: FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;

    const prepared = editRows.map((row) => {
      const quantity = parseInt(row.quantity, 10);
      const pricePerBox = parseFloat(row.pricePerBox);
      return {
        id: row.id,
        size: row.size.trim(),
        designName: row.designName.trim(),
        quantity,
        grade: row.grade.trim(),
        pricePerBox: Number.isNaN(pricePerBox) ? 0 : Math.max(0, pricePerBox),
      };
    });

    if (prepared.some((item) => !item.size)) {
      setEditError('Please select a tile size for every row.');
      return;
    }
    if (prepared.some((item) => !item.designName)) {
      setEditError('Please enter a design name for every row.');
      return;
    }
    if (prepared.some((item) => !item.grade)) {
      setEditError('Please select a grade for every row.');
      return;
    }
    if (prepared.some((item) => Number.isNaN(item.quantity) || item.quantity < 1)) {
      setEditError('Quantity must be at least 1 for every row.');
      return;
    }

    updateOrderItems(editingOrder.id, prepared);
    closeEditModal();
  };

  const editSummary = useMemo(() => {
    return editRows.reduce(
      (acc, row) => {
        const qty = Math.max(0, parseInt(row.quantity, 10) || 0);
        const price = Math.max(0, parseFloat(row.pricePerBox) || 0);
        return {
          totalQty: acc.totalQty + qty,
          totalAmount: acc.totalAmount + qty * price,
        };
      },
      { totalQty: 0, totalAmount: 0 }
    );
  }, [editRows]);

  const activeStageFilter: StageFilterKey =
    queueStageFilter === 'packing' || queueStageFilter === 'exception'
      ? 'all'
      : queueStageFilter;

  useEffect(() => {
    setCurrentPage(1);
  }, [activeStageFilter, globalSearch]);

  const filteredOrders = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return orders.filter((po) => {
      if (activeStageFilter !== 'all') {
        const cat = getStageCategory(po.stage);
        if (cat !== activeStageFilter) return false;
      }
      if (q) {
        const matchesPO = po.poNumber.toLowerCase().includes(q);
        const matchesAccount = po.accountName.toLowerCase().includes(q);
        const matchesCompany = po.purchaseCompany.toLowerCase().includes(q);
        const matchesPlant = po.vaultSource.toLowerCase().includes(q);
        const matchesLocation = po.location.toLowerCase().includes(q);
        const matchesLineItem = po.lineItems.some(
          (li) =>
            li.sku.toLowerCase().includes(q) || li.name.toLowerCase().includes(q)
        );
        if (
          !matchesPO &&
          !matchesAccount &&
          !matchesCompany &&
          !matchesPlant &&
          !matchesLocation &&
          !matchesLineItem
        ) {
          return false;
        }
      }
      return true;
    });
  }, [orders, activeStageFilter, globalSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pagedOrders = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredOrders.slice(start, start + PAGE_SIZE);
  }, [filteredOrders, safePage]);

  const formatTilesSizes = (po: (typeof orders)[number]) => {
    if (!po.lineItems.length) return '—';
    return po.lineItems.map((li) => li.name.split(' (')[0]).join(', ');
  };

  const handleExportCsv = () => {
    const headers = [
      'Po Number',
      'Order date',
      'Party name',
      'Tiles size',
      'Quantity',
      'Purchase company',
      'Loading plant',
      'Status',
    ];
    const rows = filteredOrders.map((po) => [
      po.poNumber,
      po.orderDate || '',
      `"${po.accountName.replace(/"/g, '""')}"`,
      `"${formatTilesSizes(po).replace(/"/g, '""')}"`,
      `${po.cases} ${po.unitLabel}`,
      `"${po.purchaseCompany.replace(/"/g, '""')}"`,
      `"${po.vaultSource.replace(/"/g, '""')}"`,
      po.stage,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `glitera-orders-manifest-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stageTabs: Array<{ key: StageFilterKey; label: string; count: number }> = [
    { key: 'all', label: 'All', count: stageCounts.all },
    { key: 'order-received', label: 'Order received', count: stageCounts.orderReceived },
    { key: 'order-placed', label: 'Order placed', count: stageCounts.orderPlaced },
    { key: 'in-production', label: 'In production', count: stageCounts.inProduction },
    { key: 'ready', label: 'Ready to pick', count: stageCounts.ready },
    { key: 'dispatched', label: 'Dispatched', count: stageCounts.dispatched },
  ];

  const startNum = filteredOrders.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1;
  const endNum = Math.min(filteredOrders.length, safePage * PAGE_SIZE);
  const displayTotalCount = filteredOrders.length;

  return (
    <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <section className="flex flex-wrap items-center justify-between gap-gutter-lg">
        <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
          Orders queue
        </h1>

        <div className="flex items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary transition-colors duration-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="font-label text-label-lg">Export manifest</span>
          </button>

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

      {/* Stage Tabs */}
      <section className="flex flex-col gap-gutter-md">
        <div className="border-b border-light-outline-variant">
          <div role="tablist" aria-label="Order stages" className="flex items-center gap-gutter-lg overflow-x-auto">
            {stageTabs.map((tab) => {
              const selected = activeStageFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setQueueStageFilter(tab.key)}
                  className={`pb-3 border-b-2 font-label text-label-lg tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selected
                      ? 'border-light-primary text-light-primary'
                      : 'border-transparent text-light-on-surface-variant hover:text-light-on-surface'
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Orders Table */}
      <section className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[860px]">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th
                  scope="col"
                  className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap"
                  aria-sort="descending"
                >
                  Po Number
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
                  Loading plant
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md whitespace-nowrap">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right whitespace-nowrap">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {pagedOrders.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center">
                    <div className="flex flex-col items-center gap-3">
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        No purchase orders match your current filters.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setQueueStageFilter('all');
                          setGlobalSearch('');
                        }}
                        className="px-3.5 py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-primary font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                      >
                        Clear all filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                pagedOrders.map((po) => {
                  const canEdit = isEditableStage(po.stage);
                  return (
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
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {po.accountName}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {po.location}
                          </span>
                        </div>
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
                      <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface-variant">
                        {po.vaultSource || '—'}
                      </td>
                      <td className="px-4 py-3.5">
                        {po.stage === 'Packing' ||
                        po.stage === 'In picking wave' ||
                        po.stage === 'Credit hold' ||
                        po.stage === 'Lot short-ship' ? (
                          <span className="font-body text-body-md text-light-on-surface-variant">
                            —
                          </span>
                        ) : (
                          <StageBadge stage={po.stage} />
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openEditModal(po);
                            }}
                            aria-label={`Edit ${po.poNumber} quantity or design`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low focus-visible:outline focus-visible:outline-2 focus-visible:outline-light-primary transition-colors duration-100 cursor-pointer"
                          >
                            <span
                              className="material-symbols-outlined text-[16px]"
                              aria-hidden="true"
                            >
                              edit
                            </span>
                            <span className="font-label text-label-md">Edit</span>
                          </button>
                        ) : (
                          <span className="font-body text-body-md text-light-on-surface-variant">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="px-4 py-3 bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-between gap-4">
          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
            Showing {startNum}–{endNum} of {displayTotalCount} purchase orders
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className={`px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-label text-label-md ${
                safePage <= 1
                  ? 'bg-light-surface-container text-light-on-surface-variant cursor-not-allowed'
                  : 'bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container cursor-pointer'
              }`}
            >
              Previous
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className={`px-3 py-1.5 rounded-DEFAULT border border-light-outline-variant font-label text-label-md ${
                safePage >= totalPages
                  ? 'bg-light-surface-container text-light-on-surface-variant cursor-not-allowed'
                  : 'bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container cursor-pointer'
              }`}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Edit Order Quantity & Design Modal */}
      {editingOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-order-modal-title"
          onClick={closeEditModal}
          className="fixed inset-0 z-50 bg-light-on-surface/40 backdrop-blur-[1px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl bg-light-surface-container-lowest rounded-md border border-light-outline-variant shadow-xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <header className="px-6 py-4 bg-light-surface-container-low border-b border-light-outline-variant flex items-center justify-between gap-4">
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h2
                    id="edit-order-modal-title"
                    className="font-headline text-title-lg text-light-on-surface"
                  >
                    Edit {editingOrder.poNumber}
                  </h2>
                  <StageBadge stage={editingOrder.stage} />
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {editingOrder.accountName} · Update tile sizes, designs, grades, or quantities
                </p>
              </div>
              <button
                type="button"
                onClick={closeEditModal}
                aria-label="Close edit order modal"
                className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form
              onSubmit={handleSaveEditOrder}
              className="flex flex-col flex-1 min-h-0"
            >
              <div className="p-6 overflow-y-auto flex flex-col gap-4">
                <div className="flex items-center justify-between gap-4">
                  <h3 className="font-title text-title-md text-light-on-surface">
                    Tile sizes &amp; quantities
                  </h3>
                  <button
                    type="button"
                    onClick={handleAddEditRow}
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
                      {editRows.map((row) => {
                        const hasCatalogSize = tileCatalog.some(
                          (opt) => opt.size === row.size
                        );

                        return (
                          <tr key={row.uid}>
                            <td className="px-3 py-2.5">
                              <select
                                aria-label="Tile size"
                                value={row.size}
                                onChange={(e) =>
                                  handleEditSizeChange(row.uid, e.target.value)
                                }
                                required
                                className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                              >
                                <option value="" disabled>
                                  Select size
                                </option>
                                {row.size && !hasCatalogSize && (
                                  <option value={row.size}>{row.size}</option>
                                )}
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
                                onChange={(e) =>
                                  handleEditDesignChange(row.uid, e.target.value)
                                }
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
                                onChange={(e) =>
                                  handleEditQuantityChange(row.uid, e.target.value)
                                }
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
                                onChange={(e) =>
                                  handleEditGradeChange(row.uid, e.target.value)
                                }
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
                                onChange={(e) =>
                                  handleEditPriceChange(row.uid, e.target.value)
                                }
                                placeholder="0.00"
                                required
                                aria-label="Price per box"
                                className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-2.5 py-1.5 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                              />
                            </td>
                            <td className="px-2 py-2.5 text-right">
                              <button
                                type="button"
                                disabled={editRows.length <= 1}
                                onClick={() => handleRemoveEditRow(row.uid)}
                                aria-label="Remove size row"
                                className={`inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT transition-colors duration-100 ${
                                  editRows.length <= 1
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
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {editError && (
                  <p
                    role="alert"
                    className="font-body text-body-sm text-light-error"
                  >
                    {editError}
                  </p>
                )}

                <div className="p-3.5 rounded-DEFAULT bg-light-surface-container-low border border-light-outline-variant flex flex-wrap items-center justify-between gap-4">
                  <span className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                    Total quantity:{' '}
                    <strong className="font-medium text-light-on-surface">
                      {editSummary.totalQty.toLocaleString('en-IN')}{' '}
                      {editingOrder.unitLabel}
                    </strong>
                  </span>
                  <span className="font-body text-body-md text-light-on-surface-variant tabular-nums">
                    Total amount:{' '}
                    <strong className="font-medium text-light-on-surface">
                      {formatCurrency(
                        editSummary.totalAmount,
                        editingOrder.currency
                      )}
                    </strong>
                  </span>
                </div>
              </div>

              <footer className="px-6 py-4 bg-light-surface-container-low border-t border-light-outline-variant flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={closeEditModal}
                  className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container font-label text-label-lg transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors cursor-pointer"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    check
                  </span>
                  <span>Save changes</span>
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
