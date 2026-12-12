import { useEffect, useMemo, useState } from 'react';
import { formatCurrency, useOrders } from '../context/OrdersContext';
import { PartyAccount } from '../types/orders';

const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
] as const;

function formatPhoneInput(raw: string): string {
  return raw.replace(/[^\d+\-\s()]/g, '').slice(0, 18);
}

function formatPartyLocation(party: PartyAccount): string {
  return party.state ? `${party.city}, ${party.state}` : party.city;
}

export function AccountsPage() {
  const {
    accounts,
    orders,
    addParty,
    updateParty,
    deleteParty,
    navigate,
    setGlobalSearch,
    globalSearch,
  } = useOrders();

  const [showAddForm, setShowAddForm] = useState(false);
  const [selectedPartyId, setSelectedPartyId] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  // Add party form state
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [gst, setGst] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Edit party form state inside modal
  const [editName, setEditName] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editState, setEditState] = useState('');
  const [editGst, setEditGst] = useState('');
  const [editSegment, setEditSegment] = useState<PartyAccount['segment']>('Ceramic Wholesale');
  const [editTerms, setEditTerms] = useState('Net-30');
  const [editStatus, setEditStatus] = useState<PartyAccount['status']>('Active');
  const [editCreditLimit, setEditCreditLimit] = useState('0');
  const [editCreditUsed, setEditCreditUsed] = useState('0');
  const [editContact, setEditContact] = useState('');
  const [editPhone, setEditPhone] = useState('');

  const selectedParty = useMemo(
    () => accounts.find((a) => a.id === selectedPartyId) || null,
    [accounts, selectedPartyId]
  );

  const filteredAccounts = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (acc) =>
        acc.name.toLowerCase().includes(q) ||
        acc.city.toLowerCase().includes(q) ||
        (acc.state || '').toLowerCase().includes(q) ||
        (acc.gst || '').toLowerCase().includes(q) ||
        acc.primaryContact.toLowerCase().includes(q) ||
        acc.phone.toLowerCase().includes(q)
    );
  }, [accounts, globalSearch]);

  const partyOrderStats = useMemo(() => {
    const map = new Map<string, { totalQuantity: number; orderCount: number }>();
    for (const po of orders) {
      const key = po.accountName.trim().toLowerCase();
      const poQty =
        po.lineItems.length > 0
          ? po.lineItems.reduce((sum, li) => sum + li.requestedQty, 0)
          : po.cases;
      const existing = map.get(key) || { totalQuantity: 0, orderCount: 0 };
      existing.totalQuantity += poQty;
      existing.orderCount += 1;
      map.set(key, existing);
    }
    return map;
  }, [orders]);

  const getPartyStats = (party: PartyAccount) =>
    partyOrderStats.get(party.name.trim().toLowerCase()) || {
      totalQuantity: 0,
      orderCount: 0,
    };

  const holdCount = accounts.filter((a) => a.status === 'Credit hold').length;

  useEffect(() => {
    if (!selectedPartyId) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedPartyId(null);
        setIsEditing(false);
        setConfirmingDelete(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedPartyId]);

  const openPartyModal = (party: PartyAccount) => {
    setSelectedPartyId(party.id);
    setIsEditing(false);
    setConfirmingDelete(false);
  };

  const closePartyModal = () => {
    setSelectedPartyId(null);
    setIsEditing(false);
    setConfirmingDelete(false);
  };

  const startEditing = (party: PartyAccount) => {
    setEditName(party.name);
    setEditCity(party.city);
    setEditState(party.state || '');
    setEditGst(party.gst || '');
    setEditSegment(party.segment);
    setEditTerms(party.terms);
    setEditStatus(party.status);
    setEditCreditLimit(String(party.creditLimit));
    setEditCreditUsed(String(party.creditUsed));
    setEditContact(party.primaryContact);
    setEditPhone(party.phone);
    setConfirmingDelete(false);
    setIsEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedParty || !editName.trim()) return;
    updateParty(selectedParty.id, {
      name: editName.trim(),
      city: editCity.trim() || selectedParty.city,
      state: editState.trim() || undefined,
      gst: editGst.trim().toUpperCase() || undefined,
      segment: editSegment,
      terms: editTerms,
      status: editStatus,
      currency: 'INR',
      creditLimit: Math.max(0, parseFloat(editCreditLimit) || 0),
      creditUsed: Math.max(0, parseFloat(editCreditUsed) || 0),
      primaryContact: editContact.trim() || selectedParty.primaryContact,
      phone: editPhone.trim() || selectedParty.phone,
    });
    setIsEditing(false);
    setNotice(`Updated party "${editName.trim()}".`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleConfirmDelete = () => {
    if (!selectedParty) return;
    const deletedName = selectedParty.name;
    deleteParty(selectedParty.id);
    closePartyModal();
    setNotice(`Deleted party "${deletedName}".`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleAddParty = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !city.trim() || !state || !contactPerson.trim() || !phone.trim()) {
      return;
    }
    addParty({
      name: name.trim(),
      city: city.trim(),
      state,
      gst: gst.trim().toUpperCase() || undefined,
      segment: 'Ceramic Wholesale',
      terms: 'Net-30',
      creditLimit: 0,
      currency: 'INR',
      primaryContact: contactPerson.trim(),
      phone: phone.trim(),
    });
    setNotice(`Added party "${name.trim()}".`);
    setName('');
    setCity('');
    setState('');
    setGst('');
    setContactPerson('');
    setPhone('');
    setShowAddForm(false);
    setTimeout(() => setNotice(null), 3500);
  };

  return (
    <>
      <main className="max-w-[1440px] w-full mx-auto px-4 md:px-page-margin py-gutter-xl flex-1 flex flex-col gap-gutter-xl">
        <section className="flex flex-wrap items-end justify-between gap-gutter-lg">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg text-light-on-surface text-balance">
              Party
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant tabular-nums">
              {accounts.length} total parties · {holdCount} credit hold · Click any party to view, edit, or delete
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container transition-colors duration-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {showAddForm ? 'close' : 'person_add'}
            </span>
            <span className="font-label text-label-lg">
              {showAddForm ? 'Cancel' : 'Add party'}
            </span>
          </button>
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

        {showAddForm && (
          <form
            onSubmit={handleAddParty}
            className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant p-6 flex flex-col gap-5"
          >
            <h2 className="font-headline text-title-lg text-light-on-surface">
              Add new party
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Party name
                </span>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Royal Ceramic House"
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  City
                </span>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Rajkot"
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  State
                </span>
                <select
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                >
                  <option value="" disabled>
                    Select state
                  </option>
                  {INDIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  GST{' '}
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    (optional)
                  </span>
                </span>
                <input
                  type="text"
                  value={gst}
                  onChange={(e) => setGst(e.target.value.toUpperCase())}
                  placeholder="e.g. 24ABCDE1234F1Z5"
                  maxLength={15}
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-mono text-body-md text-light-on-surface uppercase focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Contact person
                </span>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="e.g. Rajesh Patel"
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-light-on-surface">
                  Phone number
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                  placeholder="+91 98250 12345"
                  pattern="^\+?[0-9\s\-()]{10,18}$"
                  title="Enter a valid phone number (at least 10 digits, e.g. +91 98250 12345)"
                  required
                  className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface font-label text-label-lg hover:bg-light-surface-container-low cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary font-label text-label-lg hover:bg-light-primary-container cursor-pointer"
              >
                Save party
              </button>
            </div>
          </form>
        )}

        {/* All Parties Table */}
        <section className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead className="bg-light-surface-container-low border-b border-light-outline-variant">
              <tr>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                  Party name
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md">
                  Primary contact
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right">
                  Total quantity
                </th>
                <th scope="col" className="px-4 py-3 text-light-on-surface-variant font-label text-label-md text-right">
                  Orders
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-light-outline-variant">
              {filteredAccounts.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="px-6 py-10 text-center font-body text-body-md text-light-on-surface-variant"
                  >
                    No parties found.
                  </td>
                </tr>
              ) : (
                filteredAccounts.map((acc) => {
                  const stats = getPartyStats(acc);
                  return (
                    <tr
                      key={acc.id}
                      onClick={() => openPartyModal(acc)}
                      className="hover:bg-light-surface-container-low transition-colors duration-100 cursor-pointer"
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-primary hover:underline">
                            {acc.name}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {formatPartyLocation(acc)}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col">
                          <span className="font-body text-body-md text-light-on-surface">
                            {acc.primaryContact}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant tabular-nums">
                            {acc.phone}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-body text-body-md text-light-on-surface tabular-nums">
                        {stats.totalQuantity.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setGlobalSearch(acc.name);
                            navigate('orders', { stageFilter: 'all' });
                          }}
                          className="font-label text-label-md text-light-primary hover:underline cursor-pointer whitespace-nowrap"
                        >
                          View POs ({stats.orderCount})
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      </main>

      {/* Party Details / Edit / Delete Popup Modal */}
      {selectedParty && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 md:p-6 bg-light-scrim/50 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="party-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePartyModal();
          }}
        >
          <div className="bg-light-surface-container-lowest rounded-md border border-light-outline-variant w-full max-w-2xl p-6 flex flex-col gap-5">
            <header className="flex items-start justify-between gap-4 border-b border-light-outline-variant pb-4">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2
                    id="party-modal-title"
                    className="font-headline text-title-lg text-light-on-surface"
                  >
                    {isEditing ? `Edit ${selectedParty.name}` : selectedParty.name}
                  </h2>
                  {!isEditing && (
                    <span
                      role="status"
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-full ${
                        selectedParty.status === 'Active'
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-error-container text-light-on-error-container'
                      }`}
                    >
                      <span className="font-label text-label-md">
                        {selectedParty.status}
                      </span>
                    </span>
                  )}
                </div>
                <p className="font-body text-body-sm text-light-on-surface-variant">
                  {formatPartyLocation(selectedParty)} · {selectedParty.segment}
                </p>
              </div>
              <button
                type="button"
                onClick={closePartyModal}
                aria-label="Close party details"
                className="inline-flex items-center justify-center w-8 h-8 rounded-DEFAULT text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            {isEditing ? (
              <form onSubmit={handleSaveEdit} className="flex flex-col gap-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Party name
                    </span>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      required
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      City
                    </span>
                    <input
                      type="text"
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      required
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      State
                    </span>
                    <select
                      value={editState}
                      onChange={(e) => setEditState(e.target.value)}
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    >
                      <option value="">Select state</option>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      GST (optional)
                    </span>
                    <input
                      type="text"
                      value={editGst}
                      onChange={(e) => setEditGst(e.target.value.toUpperCase())}
                      placeholder="e.g. 24ABCDE1234F1Z5"
                      maxLength={15}
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 font-mono text-body-md text-light-on-surface uppercase focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Category
                    </span>
                    <select
                      value={editSegment}
                      onChange={(e) =>
                        setEditSegment(e.target.value as PartyAccount['segment'])
                      }
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    >
                      <option value="Ceramic Wholesale">Ceramic Wholesale</option>
                      <option value="Export Partner">Export Partner</option>
                      <option value="Clinical & Cold-Chain">Clinical &amp; Cold-Chain</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Account status
                    </span>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as PartyAccount['status'])
                      }
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    >
                      <option value="Active">Active</option>
                      <option value="Credit hold">Credit hold</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Payment terms
                    </span>
                    <select
                      value={editTerms}
                      onChange={(e) => setEditTerms(e.target.value)}
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    >
                      <option value="Net-15">Net-15</option>
                      <option value="Net-30">Net-30</option>
                      <option value="Net-45">Net-45</option>
                      <option value="Net-60">Net-60</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Credit limit (₹)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={editCreditLimit}
                      onChange={(e) => setEditCreditLimit(e.target.value)}
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Credit used (₹)
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={editCreditUsed}
                      onChange={(e) => setEditCreditUsed(e.target.value)}
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Contact person
                    </span>
                    <input
                      type="text"
                      value={editContact}
                      onChange={(e) => setEditContact(e.target.value)}
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5">
                    <span className="font-label text-label-md text-light-on-surface">
                      Phone number
                    </span>
                    <input
                      type="tel"
                      inputMode="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(formatPhoneInput(e.target.value))}
                      pattern="^\+?[0-9\s\-()]{10,18}$"
                      className="w-full rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest px-3 py-2 text-body-md text-light-on-surface tabular-nums focus:border-light-primary focus:outline-none focus:ring-1 focus:ring-light-primary"
                    />
                  </label>
                </div>

                <footer className="flex items-center justify-end gap-3 pt-3 border-t border-light-outline-variant">
                  <button
                    type="button"
                    onClick={() => setIsEditing(false)}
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
            ) : (
              <>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-light-surface-container-low rounded-DEFAULT border border-light-outline-variant p-4">
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Party name
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {selectedParty.name}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      City &amp; State
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {formatPartyLocation(selectedParty)}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      GST
                    </dt>
                    <dd className="font-mono text-body-md text-light-on-surface">
                      {selectedParty.gst || '—'}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Category
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {selectedParty.segment}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Payment terms
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {selectedParty.terms}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Primary contact
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface">
                      {selectedParty.primaryContact}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Phone
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                      {selectedParty.phone}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Credit used / limit
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                      {formatCurrency(selectedParty.creditUsed, selectedParty.currency)} /{' '}
                      {formatCurrency(selectedParty.creditLimit, selectedParty.currency)} (
                      {Math.min(
                        100,
                        Math.round(
                          (selectedParty.creditUsed /
                            Math.max(1, selectedParty.creditLimit)) *
                            100
                        )
                      )}
                      %)
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Total quantity
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                      {getPartyStats(selectedParty).totalQuantity.toLocaleString('en-IN')}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-0.5">
                    <dt className="font-label text-label-md text-light-on-surface-variant">
                      Orders
                    </dt>
                    <dd className="font-body text-body-md text-light-on-surface tabular-nums">
                      {getPartyStats(selectedParty).orderCount}
                    </dd>
                  </div>
                </dl>

                {confirmingDelete && (
                  <div
                    role="alert"
                    className="rounded-DEFAULT bg-light-error-container text-light-on-error-container p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <span className="font-label text-label-md">
                      Delete &ldquo;{selectedParty.name}&rdquo;? This cannot be undone.
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmingDelete(false)}
                        className="px-3 py-1.5 rounded-DEFAULT bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-label-md hover:bg-light-surface-container-low cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDelete}
                        className="px-3 py-1.5 rounded-DEFAULT bg-light-error text-light-on-error font-label text-label-md hover:opacity-90 cursor-pointer"
                      >
                        Confirm delete
                      </button>
                    </div>
                  </div>
                )}

                <footer className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-light-outline-variant">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => startEditing(selectedParty)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        edit
                      </span>
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingDelete(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-DEFAULT border border-light-error text-light-error bg-light-surface-container-lowest hover:bg-light-error-container/40 font-label text-label-lg transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        delete
                      </span>
                      <span>Delete</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setGlobalSearch(selectedParty.name);
                        closePartyModal();
                        navigate('orders', { stageFilter: 'all' });
                      }}
                      className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-primary hover:bg-light-surface-container-low font-label text-label-lg transition-colors cursor-pointer"
                    >
                      View POs ({getPartyStats(selectedParty).orderCount})
                    </button>
                    <button
                      type="button"
                      onClick={closePartyModal}
                      className="px-4 py-2 rounded-DEFAULT border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low font-label text-label-lg transition-colors cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                </footer>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
