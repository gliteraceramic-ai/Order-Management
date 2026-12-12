import { useEffect, useMemo, useState } from 'react';
import { formatCurrency, useOrders } from '../context/OrdersContext';
import { TileCatalogOption } from '../types/orders';

type MasterTab = 'companies' | 'plants' | 'tiles';

type EditModalState =
  | { type: 'company'; originalName: string; name: string }
  | { type: 'plant'; originalName: string; name: string }
  | {
      type: 'tile';
      originalSku: string;
      size: string;
      desc: string;
      sku: string;
      price: string;
    };

function extractTileFinish(tile: TileCatalogOption): string {
  const match = tile.label.match(/\((.+)\)$/);
  return match ? match[1] : '';
}

export function MastersPage() {
  const {
    purchaseCompanies,
    addPurchaseCompany,
    updatePurchaseCompany,
    deletePurchaseCompany,
    loadingPlants,
    addLoadingPlant,
    updateLoadingPlant,
    deleteLoadingPlant,
    tileCatalog,
    addTileSize,
    updateTileSize,
    deleteTileSize,
    globalSearch,
  } = useOrders();

  const [activeTab, setActiveTab] = useState<MasterTab | null>(null);
  const [newCompany, setNewCompany] = useState('');
  const [newPlant, setNewPlant] = useState('');
  const [newTileSize, setNewTileSize] = useState('');
  const [newTileDesc, setNewTileDesc] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [editModal, setEditModal] = useState<EditModalState | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  useEffect(() => {
    if (!editModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setEditModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editModal]);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const q = globalSearch.trim().toLowerCase();

  const filteredCompanies = useMemo(
    () =>
      purchaseCompanies.filter((c) => !q || c.toLowerCase().includes(q)),
    [purchaseCompanies, q]
  );

  const filteredPlants = useMemo(
    () => loadingPlants.filter((p) => !q || p.toLowerCase().includes(q)),
    [loadingPlants, q]
  );

  const filteredTiles = useMemo(
    () =>
      tileCatalog.filter(
        (t) =>
          !q ||
          t.size.toLowerCase().includes(q) ||
          t.label.toLowerCase().includes(q) ||
          t.sku.toLowerCase().includes(q)
      ),
    [tileCatalog, q]
  );

  const handleAddCompany = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCompany.trim();
    if (!trimmed) return;
    addPurchaseCompany(trimmed);
    setNewCompany('');
    showNotice(`Added "${trimmed}" to purchase company master.`);
  };

  const handleAddPlant = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPlant.trim();
    if (!trimmed) return;
    addLoadingPlant(trimmed);
    setNewPlant('');
    showNotice(`Added "${trimmed}" to loading plant master.`);
  };

  const handleAddTile = (e: React.FormEvent) => {
    e.preventDefault();
    const size = newTileSize.trim();
    if (!size) return;
    const desc = newTileDesc.trim() || 'Ceramic Tile';
    const sku = `GC-TIL-${Math.floor(1000 + Math.random() * 9000)}`;
    addTileSize({
      size,
      label: `${size} (${desc})`,
      sku,
      defaultPrice: 0,
    });
    setNewTileSize('');
    setNewTileDesc('');
    showNotice(`Added tile size "${size}" to catalog master.`);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editModal) return;

    if (editModal.type === 'company') {
      const trimmed = editModal.name.trim();
      if (!trimmed) return;
      updatePurchaseCompany(editModal.originalName, trimmed);
      setEditModal(null);
      showNotice(`Updated purchase company to "${trimmed}".`);
      return;
    }

    if (editModal.type === 'plant') {
      const trimmed = editModal.name.trim();
      if (!trimmed) return;
      updateLoadingPlant(editModal.originalName, trimmed);
      setEditModal(null);
      showNotice(`Updated loading plant to "${trimmed}".`);
      return;
    }

    const size = editModal.size.trim();
    if (!size) return;
    const desc = editModal.desc.trim() || 'Ceramic Tile';
    const sku = editModal.sku.trim().toUpperCase() || editModal.originalSku;
    const price = Math.max(0, parseFloat(editModal.price) || 0);
    updateTileSize(editModal.originalSku, {
      size,
      label: `${size} (${desc})`,
      sku,
      defaultPrice: price,
    });
    setEditModal(null);
    showNotice(`Updated tile size "${size}".`);
  };

  const masterButtons: ReadonlyArray<{
    id: MasterTab;
    label: string;
    count: number;
    icon: string;
  }> = [
    {
      id: 'companies',
      label: 'Purchase companies',
      count: purchaseCompanies.length,
      icon: 'domain',
    },
    {
      id: 'plants',
      label: 'Loading plant',
      count: loadingPlants.length,
      icon: 'factory',
    },
    {
      id: 'tiles',
      label: 'Tile sizes & rates',
      count: tileCatalog.length,
      icon: 'grid_view',
    },
  ];

  return (
    <>
      <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col gap-gutter-xl">
        <section className="flex flex-wrap items-center justify-between gap-gutter-lg">
          <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
            Masters
          </h1>
        </section>

        <section
          aria-label="Master categories"
          className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-lg"
        >
          {masterButtons.map((master) => {
            const active = activeTab === master.id;
            return (
              <button
                key={master.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setConfirmDeleteKey(null);
                  setActiveTab((prev) => (prev === master.id ? null : master.id));
                }}
                className={`w-full text-left rounded-md border p-5 flex items-center justify-between gap-4 transition-colors duration-100 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-light-primary ${
                  active
                    ? 'bg-light-primary text-light-on-primary border-light-primary'
                    : 'bg-light-surface-container-lowest text-light-on-surface border-light-outline-variant hover:bg-light-surface-container-low hover:border-light-primary'
                }`}
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <span
                    className={`inline-flex items-center justify-center w-10 h-10 rounded-DEFAULT shrink-0 ${
                      active
                        ? 'bg-light-on-primary/15 text-light-on-primary'
                        : 'bg-light-surface-container-low text-light-primary'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                      {master.icon}
                    </span>
                  </span>
                  <div className="flex flex-col min-w-0">
                    <span className="font-title text-title-md truncate">
                      {master.label}
                    </span>
                    <span
                      className={`font-body text-body-sm tabular-nums ${
                        active
                          ? 'text-light-on-primary/80'
                          : 'text-light-on-surface-variant'
                      }`}
                    >
                      {master.count} {master.count === 1 ? 'record' : 'records'}
                    </span>
                  </div>
                </div>
                <span
                  className={`material-symbols-outlined text-[20px] shrink-0 ${
                    active ? 'text-light-on-primary' : 'text-light-on-surface-variant'
                  }`}
                  aria-hidden="true"
                >
                  {active ? 'expand_less' : 'chevron_right'}
                </span>
              </button>
            );
          })}
        </section>

        {notice && (
          <div
            role="status"
            className="bg-success-container text-on-success-container rounded-md px-5 py-3 flex items-center justify-between gap-4"
          >
            <span className="font-label text-label-md">{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="font-label text-label-md hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'companies' && (
          <section className="grid grid-cols-12 gap-gutter-lg items-start">
            <div className="col-span-12 lg:col-span-8 bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[540px]">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      Company name
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      Dispatch hub
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredCompanies.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-6 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        No purchase companies found.
                      </td>
                    </tr>
                  ) : (
                    filteredCompanies.map((company) => {
                      const rowKey = `company:${company}`;
                      const confirming = confirmDeleteKey === rowKey;
                      return (
                        <tr key={company} className="hover:bg-light-surface-container-low transition-colors">
                          <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                            {company}
                          </td>
                          <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface-variant">
                            Morbi Ceramic Hub
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              role="status"
                              className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container"
                            >
                              <span className="font-label text-label-md">Active</span>
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {confirming ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deletePurchaseCompany(company);
                                    setConfirmDeleteKey(null);
                                    showNotice(`Deleted "${company}" from purchase company master.`);
                                  }}
                                  className="px-2.5 py-1 rounded-DEFAULT bg-light-error text-light-on-error font-label text-label-md hover:opacity-90 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteKey(null);
                                    setEditModal({
                                      type: 'company',
                                      originalName: company,
                                      name: company,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary hover:text-light-primary font-label text-label-md transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    edit
                                  </span>
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(rowKey)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:border-light-error hover:bg-light-error-container/40 font-label text-label-md transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    delete
                                  </span>
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddCompany}
              className="col-span-12 lg:col-span-4 bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col gap-4"
            >
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Add purchase company
              </h2>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Legal entity name
                </span>
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  placeholder="e.g. Glitera Porcelain India Pvt. Ltd."
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer"
              >
                <span className="font-label text-label-lg">Save company</span>
              </button>
            </form>
          </section>
        )}

        {activeTab === 'plants' && (
          <section className="grid grid-cols-12 gap-gutter-lg items-start">
            <div className="col-span-12 lg:col-span-8 bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[480px]">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      Loading plant
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      Status
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredPlants.length === 0 ? (
                    <tr>
                      <td
                        colSpan={3}
                        className="px-6 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        No loading plants found.
                      </td>
                    </tr>
                  ) : (
                    filteredPlants.map((plant) => {
                      const rowKey = `plant:${plant}`;
                      const confirming = confirmDeleteKey === rowKey;
                      return (
                        <tr key={plant} className="hover:bg-light-surface-container-low transition-colors">
                          <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                            {plant}
                          </td>
                          <td className="px-4 py-3.5">
                            <span
                              role="status"
                              className="inline-flex items-center px-2.5 py-1 rounded-full bg-success-container text-on-success-container"
                            >
                              <span className="font-label text-label-md">Active</span>
                            </span>
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {confirming ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteLoadingPlant(plant);
                                    setConfirmDeleteKey(null);
                                    showNotice(`Deleted "${plant}" from loading plant master.`);
                                  }}
                                  className="px-2.5 py-1 rounded-DEFAULT bg-light-error text-light-on-error font-label text-label-md hover:opacity-90 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteKey(null);
                                    setEditModal({
                                      type: 'plant',
                                      originalName: plant,
                                      name: plant,
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary hover:text-light-primary font-label text-label-md transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    edit
                                  </span>
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(rowKey)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:border-light-error hover:bg-light-error-container/40 font-label text-label-md transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    delete
                                  </span>
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddPlant}
              className="col-span-12 lg:col-span-4 bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col gap-4"
            >
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Add loading plant
              </h2>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Plant name
                </span>
                <input
                  type="text"
                  value={newPlant}
                  onChange={(e) => setNewPlant(e.target.value)}
                  placeholder="e.g. Morbi Plant 4 — GVT Unit"
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer"
              >
                <span className="font-label text-label-lg">Save loading plant</span>
              </button>
            </form>
          </section>
        )}

        {activeTab === 'tiles' && (
          <section className="grid grid-cols-12 gap-gutter-lg items-start">
            <div className="col-span-12 lg:col-span-8 bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[620px]">
                <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
                  <tr>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      SKU
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                      Size &amp; finish
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right">
                      Default rate / box
                    </th>
                    <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant">
                  {filteredTiles.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="px-6 py-8 text-center font-body text-body-md text-light-on-surface-variant"
                      >
                        No tile sizes found.
                      </td>
                    </tr>
                  ) : (
                    filteredTiles.map((tile) => {
                      const rowKey = `tile:${tile.sku}`;
                      const confirming = confirmDeleteKey === rowKey;
                      return (
                        <tr key={tile.sku} className="hover:bg-light-surface-container-low transition-colors">
                          <td className="px-4 py-3.5 font-mono text-mono-md text-light-primary whitespace-nowrap">
                            {tile.sku}
                          </td>
                          <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface">
                            {tile.label}
                          </td>
                          <td className="px-4 py-3.5 font-body text-body-md text-light-on-surface text-right tabular-nums whitespace-nowrap">
                            {formatCurrency(tile.defaultPrice, 'INR')}
                          </td>
                          <td className="px-4 py-3.5 text-right whitespace-nowrap">
                            {confirming ? (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deleteTileSize(tile.sku);
                                    setConfirmDeleteKey(null);
                                    showNotice(`Deleted tile size "${tile.size}".`);
                                  }}
                                  className="px-2.5 py-1 rounded-DEFAULT bg-light-error text-light-on-error font-label text-label-md hover:opacity-90 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(null)}
                                  className="px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteKey(null);
                                    setEditModal({
                                      type: 'tile',
                                      originalSku: tile.sku,
                                      size: tile.size,
                                      desc: extractTileFinish(tile),
                                      sku: tile.sku,
                                      price: String(tile.defaultPrice),
                                    });
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:border-light-primary hover:text-light-primary font-label text-label-md transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    edit
                                  </span>
                                  <span>Edit</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteKey(rowKey)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-error hover:border-light-error hover:bg-light-error-container/40 font-label text-label-md transition-colors cursor-pointer"
                                >
                                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                    delete
                                  </span>
                                  <span>Delete</span>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <form
              onSubmit={handleAddTile}
              className="col-span-12 lg:col-span-4 bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col gap-4"
            >
              <h2 className="font-headline text-title-lg text-light-on-surface">
                Add tile size master
              </h2>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Dimensions
                </span>
                <input
                  type="text"
                  value={newTileSize}
                  onChange={(e) => setNewTileSize(e.target.value)}
                  placeholder="e.g. 600 × 1200 mm"
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Finish / category
                </span>
                <input
                  type="text"
                  value={newTileDesc}
                  onChange={(e) => setNewTileDesc(e.target.value)}
                  placeholder="e.g. Glossy Vitrified"
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors cursor-pointer"
              >
                <span className="font-label text-label-lg">Save tile size</span>
              </button>
            </form>
          </section>
        )}
      </main>

      {/* Edit Master Record Modal */}
      {editModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-light-scrim/50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-master-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditModal(null);
          }}
        >
          <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant w-full max-w-lg p-6 flex flex-col gap-5">
            <header className="flex items-center justify-between gap-4 border-b border-light-outline-variant pb-4">
              <h2
                id="edit-master-modal-title"
                className="font-headline text-title-lg text-light-on-surface"
              >
                {editModal.type === 'company'
                  ? 'Edit purchase company'
                  : editModal.type === 'plant'
                  ? 'Edit loading plant'
                  : 'Edit tile size master'}
              </h2>
              <button
                type="button"
                onClick={() => setEditModal(null)}
                aria-label="Close edit dialog"
                className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
              {editModal.type === 'company' && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Legal entity name
                  </span>
                  <input
                    type="text"
                    value={editModal.name}
                    onChange={(e) =>
                      setEditModal({ ...editModal, name: e.target.value })
                    }
                    required
                    className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              )}

              {editModal.type === 'plant' && (
                <label className="flex flex-col gap-1.5">
                  <span className="font-label text-label-md text-light-on-surface">
                    Plant name
                  </span>
                  <input
                    type="text"
                    value={editModal.name}
                    onChange={(e) =>
                      setEditModal({ ...editModal, name: e.target.value })
                    }
                    required
                    className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                </label>
              )}

              {editModal.type === 'tile' && (
                <>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Dimensions
                    </span>
                    <input
                      type="text"
                      value={editModal.size}
                      onChange={(e) =>
                        setEditModal({ ...editModal, size: e.target.value })
                      }
                      required
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Finish / category
                    </span>
                    <input
                      type="text"
                      value={editModal.desc}
                      onChange={(e) =>
                        setEditModal({ ...editModal, desc: e.target.value })
                      }
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        SKU code
                      </span>
                      <input
                        type="text"
                        value={editModal.sku}
                        onChange={(e) =>
                          setEditModal({ ...editModal, sku: e.target.value })
                        }
                        required
                        className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-light-on-surface">
                        Rate / box (₹)
                      </span>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={editModal.price}
                        onChange={(e) =>
                          setEditModal({ ...editModal, price: e.target.value })
                        }
                        required
                        className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                      />
                    </label>
                  </div>
                </>
              )}

              <footer className="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant">
                <button
                  type="button"
                  onClick={() => setEditModal(null)}
                  className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
                >
                  Save changes
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
