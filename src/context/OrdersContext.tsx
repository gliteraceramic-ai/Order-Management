import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  INITIAL_ACCOUNTS,
  INITIAL_ORDERS,
  LOADING_PLANTS,
  PURCHASE_COMPANIES,
  TILE_CATALOG,
} from '../data/seedData';
import {
  auth,
  AUTHORIZED_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import {
  AppView,
  CurrencyCode,
  OrderLineItem,
  OrderStage,
  PartyAccount,
  PurchaseOrder,
  StageFilterKey,
  TileCatalogOption,
  UserSession,
} from '../types/orders';

const STORAGE_KEY_ORDERS = 'glitera_oms_orders_v1';
const STORAGE_KEY_NEXT_PO = 'glitera_oms_next_po_v1';
const STORAGE_KEY_PARTIES = 'glitera_oms_parties_v1';
const STORAGE_KEY_COMPANIES = 'glitera_oms_purchase_companies_v1';
const STORAGE_KEY_LOADING_PLANTS = 'glitera_oms_loading_plants_v1';
const STORAGE_KEY_TILE_CATALOG = 'glitera_oms_tile_catalog_v1';

export interface CreatePurchaseOrderPayload {
  purchaseCompany: string;
  partyName: string;
  loadingPlant: string;
  status: OrderStage;
  orderDate: string;
  estimatedDispatchDate: string;
  items: Array<{
    size: string;
    designName: string;
    quantity: number;
    grade: string;
    pricePerBox: number;
  }>;
}

export interface UpdateOrderLineItemInput {
  id?: string;
  size: string;
  designName: string;
  quantity: number;
  grade: string;
  pricePerBox: number;
}

interface AuthResult {
  ok: boolean;
  error?: string;
}

interface OrdersContextValue {
  authReady: boolean;
  session: UserSession | null;
  emailVerified: boolean;
  authError: string | null;
  signIn: (
    email: string,
    password: string,
    rememberDevice: boolean
  ) => Promise<AuthResult>;
  sendPasswordReset: (email: string) => Promise<AuthResult>;
  sendVerification: () => Promise<AuthResult>;
  refreshVerificationStatus: () => Promise<boolean>;
  signOut: () => Promise<void>;
  activeView: AppView;
  navigate: (
    view: AppView,
    options?: { orderId?: string; stageFilter?: StageFilterKey }
  ) => void;
  orders: PurchaseOrder[];
  accounts: PartyAccount[];
  addParty: (party: Omit<PartyAccount, 'id' | 'creditUsed' | 'status' | 'activeOrdersCount'>) => void;
  updateParty: (id: string, updates: Partial<Omit<PartyAccount, 'id'>>) => void;
  deleteParty: (id: string) => void;
  purchaseCompanies: string[];
  addPurchaseCompany: (name: string) => void;
  updatePurchaseCompany: (oldName: string, newName: string) => void;
  deletePurchaseCompany: (name: string) => void;
  loadingPlants: string[];
  addLoadingPlant: (name: string) => void;
  updateLoadingPlant: (oldName: string, newName: string) => void;
  deleteLoadingPlant: (name: string) => void;
  tileCatalog: TileCatalogOption[];
  addTileSize: (item: TileCatalogOption) => void;
  updateTileSize: (originalSku: string, updated: TileCatalogOption) => void;
  deleteTileSize: (sku: string) => void;
  selectedOrderId: string;
  selectOrder: (orderId: string) => void;
  selectedOrder: PurchaseOrder;
  queueStageFilter: StageFilterKey;
  setQueueStageFilter: (filter: StageFilterKey) => void;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  nextPoNumber: string;
  createPurchaseOrder: (payload: CreatePurchaseOrderPayload) => PurchaseOrder;
  updateOrderItems: (orderId: string, items: UpdateOrderLineItemInput[]) => void;
  releaseToPickingWave: (orderIds: string[]) => string;
  advanceOrderStage: (orderId: string, nextStage: OrderStage) => void;
  resetDemoData: () => void;
  stageCounts: {
    all: number;
    orderReceived: number;
    orderPlaced: number;
    inProduction: number;
    ready: number;
    packing: number;
    exception: number;
    dispatched: number;
    pending: number;
    stagedAtDock: number;
  };
  printDocRequest: {
    title: string;
    orders: PurchaseOrder[];
    docType: 'packing-slip' | 'bol';
  } | null;
  openPrintDoc: (orders: PurchaseOrder[], docType: 'packing-slip' | 'bol') => void;
  closePrintDoc: () => void;
}

const OrdersContext = createContext<OrdersContextValue | null>(null);

function clampStr(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

function buildPartyFirestorePayload(
  party: PartyAccount,
  uid: string,
  isCreate: boolean
) {
  const base = {
    name: clampStr(party.name, 120) || 'Unnamed Party',
    city: clampStr(party.city, 100),
    state: clampStr(party.state || '', 80),
    gst: clampStr(party.gst || '', 20),
    segment: party.segment,
    terms: clampStr(party.terms, 32),
    creditLimit: Math.max(0, Number(party.creditLimit) || 0),
    creditUsed: Math.max(0, Number(party.creditUsed) || 0),
    currency: 'INR' as const,
    status: party.status,
    primaryContact: clampStr(party.primaryContact, 120),
    phone: clampStr(party.phone, 32),
    activeOrdersCount: Math.max(0, Number(party.activeOrdersCount) || 0),
    updatedAt: serverTimestamp(),
  };
  if (isCreate) {
    return {
      ...base,
      ownerId: uid,
      createdAt: serverTimestamp(),
    };
  }
  return base;
}

export function formatCurrency(amount: number, _currency: CurrencyCode = 'INR'): string {
  return (
    '₹' +
    amount.toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

export function getStageCategory(stage: OrderStage): StageFilterKey | 'pending' {
  switch (stage) {
    case 'Order received':
      return 'order-received';
    case 'Order placed':
      return 'order-placed';
    case 'In production':
      return 'in-production';
    case 'Ready to pick':
      return 'ready';
    case 'In picking wave':
    case 'Packing':
      return 'packing';
    case 'Credit hold':
    case 'Lot short-ship':
      return 'exception';
    case 'Dispatched':
      return 'dispatched';
    case 'Pending approval':
      return 'pending';
  }
}

function normalizeOrderCurrency(order: PurchaseOrder): PurchaseOrder {
  return {
    ...order,
    currency: 'INR',
    creditStatus: order.creditStatus.replace(/\$/g, '₹'),
    exceptionSummary: order.exceptionSummary?.replace(/\$/g, '₹'),
    timeline: order.timeline.map((ev) => ({
      ...ev,
      detail: ev.detail.replace(/\$/g, '₹'),
    })),
  };
}

function loadStoredOrders(): PurchaseOrder[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ORDERS);
    if (raw) {
      const parsed = JSON.parse(raw) as PurchaseOrder[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        const now = new Date();
        const currentYm = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const seedMap = new Map(INITIAL_ORDERS.map((o) => [o.id, o]));
        return parsed.map((rawOrder) => {
          const o = normalizeOrderCurrency(rawOrder);
          if (currentYm !== '2026-12') {
            const seed = seedMap.get(o.id);
            if (seed && o.orderDate.startsWith('2026-12-')) {
              return {
                ...o,
                orderDate: seed.orderDate,
                estimatedDispatchDate: seed.estimatedDispatchDate,
              };
            }
          }
          return o;
        });
      }
    }
  } catch {
    // Fallback to seed data
  }
  return INITIAL_ORDERS;
}

function loadStoredNextPo(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_NEXT_PO);
    if (raw) {
      const num = parseInt(raw, 10);
      if (!Number.isNaN(num) && num >= 84921) return num;
    }
  } catch {
    // Fallback
  }
  return 84921;
}

function buildUserSession(user: User): UserSession {
  const email = user.email || AUTHORIZED_EMAIL;
  const displayName = user.displayName || 'Glitera Ceramic';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

  return {
    email,
    name: displayName,
    initials: initials || 'GC',
    role: 'Ops Lead',
    rememberDevice: true,
  };
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid credentials. Verify the password for gliteraceramic@gmail.com in Firebase Authentication.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console. Enable Email/Password under Authentication → Sign-in method and add gliteraceramic@gmail.com.';
    case 'auth/too-many-requests':
      return 'Too many failed sign-in attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Authentication. Check your connection and try again.';
    default:
      return 'Unable to sign in. Check your credentials and Firebase Authentication setup.';
  }
}

export function OrdersProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [session, setSession] = useState<UserSession | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [orders, setOrders] = useState<PurchaseOrder[]>(() => loadStoredOrders());
  const [accounts, setAccounts] = useState<PartyAccount[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_PARTIES);
      if (raw) {
        const parsed = JSON.parse(raw) as PartyAccount[];
        if (Array.isArray(parsed)) {
          return parsed.map((acc) => ({ ...acc, currency: 'INR' }));
        }
      }
    } catch {
      // Fallback
    }
    return INITIAL_ACCOUNTS;
  });
  const [purchaseCompanies, setPurchaseCompanies] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_COMPANIES);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return PURCHASE_COMPANIES;
  });
  const [loadingPlants, setLoadingPlants] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_LOADING_PLANTS);
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return LOADING_PLANTS;
  });
  const [tileCatalog, setTileCatalog] = useState<TileCatalogOption[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_TILE_CATALOG);
      if (raw) {
        const parsed = JSON.parse(raw) as TileCatalogOption[];
        if (Array.isArray(parsed)) {
          return parsed;
        }
      }
    } catch {
      // Fallback
    }
    return TILE_CATALOG;
  });
  const [nextPoCounter, setNextPoCounter] = useState<number>(() =>
    loadStoredNextPo()
  );
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [selectedOrderId, setSelectedOrderId] = useState<string>('PO-84920');
  const [queueStageFilter, setQueueStageFilter] = useState<StageFilterKey>('all');
  const [globalSearch, setGlobalSearch] = useState<string>('');
  const [printDocRequest, setPrintDocRequest] =
    useState<OrdersContextValue['printDocRequest']>(null);

  const companyDocIdsRef = useRef<Map<string, string>>(new Map());
  const plantDocIdsRef = useRef<Map<string, string>>(new Map());
  const tileDocIdsRef = useRef<Map<string, string>>(new Map());
  const accountsRef = useRef<PartyAccount[]>(accounts);
  const ordersRef = useRef<PurchaseOrder[]>(orders);

  useEffect(() => {
    accountsRef.current = accounts;
    try {
      localStorage.setItem(STORAGE_KEY_PARTIES, JSON.stringify(accounts));
    } catch {
      // Ignore storage quota errors
    }
  }, [accounts]);

  const addParty = useCallback(
    (party: Omit<PartyAccount, 'id' | 'creditUsed' | 'status' | 'activeOrdersCount'>) => {
      const newParty: PartyAccount = {
        ...party,
        id: `acc-${Date.now()}`,
        creditUsed: 0,
        status: 'Active',
        activeOrdersCount: 0,
      };
      setAccounts((prev) => [newParty, ...prev]);

      const uid = auth.currentUser?.uid;
      if (uid && auth.currentUser?.emailVerified) {
        const ref = doc(db, 'parties', newParty.id);
        void (async () => {
          try {
            await setDoc(ref, buildPartyFirestorePayload(newParty, uid, true));
          } catch (error) {
            handleFirestoreError(error, OperationType.CREATE, `parties/${newParty.id}`);
          }
        })();
      }
    },
    []
  );

  const updateParty = useCallback(
    (id: string, updates: Partial<Omit<PartyAccount, 'id'>>) => {
      const existingParty = accountsRef.current.find((acc) => acc.id === id);
      const mergedParty = existingParty ? { ...existingParty, ...updates } : null;

      setAccounts((prev) =>
        prev.map((acc) => (acc.id === id ? { ...acc, ...updates } : acc))
      );

      const uid = auth.currentUser?.uid;
      if (uid && auth.currentUser?.emailVerified && mergedParty) {
        const ref = doc(db, 'parties', id);
        void (async () => {
          try {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              await updateDoc(ref, buildPartyFirestorePayload(mergedParty, uid, false));
            } else {
              await setDoc(ref, buildPartyFirestorePayload(mergedParty, uid, true));
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, `parties/${id}`);
          }
        })();
      }
    },
    []
  );

  const deleteParty = useCallback((id: string) => {
    setAccounts((prev) => prev.filter((acc) => acc.id !== id));

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const ref = doc(db, 'parties', id);
      void (async () => {
        try {
          const snap = await getDoc(ref);
          if (snap.exists()) {
            await deleteDoc(ref);
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.DELETE, `parties/${id}`);
        }
      })();
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_COMPANIES, JSON.stringify(purchaseCompanies));
    } catch {
      // Ignore storage quota errors
    }
  }, [purchaseCompanies]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_LOADING_PLANTS, JSON.stringify(loadingPlants));
    } catch {
      // Ignore storage quota errors
    }
  }, [loadingPlants]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TILE_CATALOG, JSON.stringify(tileCatalog));
    } catch {
      // Ignore storage quota errors
    }
  }, [tileCatalog]);

  const addPurchaseCompany = useCallback((rawName: string) => {
    const name = clampStr(rawName, 140);
    if (!name) return;
    setPurchaseCompanies((prev) =>
      prev.includes(name) ? prev : [...prev, name]
    );

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const docId = `cmp-${Date.now()}`;
      companyDocIdsRef.current.set(name, docId);
      const ref = doc(db, 'purchaseCompanies', docId);
      void (async () => {
        try {
          await setDoc(ref, {
            name,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `purchaseCompanies/${docId}`);
        }
      })();
    }
  }, []);

  const updatePurchaseCompany = useCallback((oldName: string, rawNewName: string) => {
    const newName = clampStr(rawNewName, 140);
    if (!newName) return;
    setPurchaseCompanies((prev) =>
      prev.map((c) => (c === oldName ? newName : c))
    );

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const existingDocId = companyDocIdsRef.current.get(oldName);
      if (existingDocId) {
        companyDocIdsRef.current.delete(oldName);
        companyDocIdsRef.current.set(newName, existingDocId);
        const ref = doc(db, 'purchaseCompanies', existingDocId);
        void (async () => {
          try {
            await updateDoc(ref, {
              name: newName,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.UPDATE,
              `purchaseCompanies/${existingDocId}`
            );
          }
        })();
      } else {
        const docId = `cmp-${Date.now()}`;
        companyDocIdsRef.current.set(newName, docId);
        const ref = doc(db, 'purchaseCompanies', docId);
        void (async () => {
          try {
            await setDoc(ref, {
              name: newName,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.CREATE,
              `purchaseCompanies/${docId}`
            );
          }
        })();
      }
    }
  }, []);

  const deletePurchaseCompany = useCallback((name: string) => {
    setPurchaseCompanies((prev) => prev.filter((c) => c !== name));

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const existingDocId = companyDocIdsRef.current.get(name);
      if (existingDocId) {
        companyDocIdsRef.current.delete(name);
        const ref = doc(db, 'purchaseCompanies', existingDocId);
        void (async () => {
          try {
            await deleteDoc(ref);
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.DELETE,
              `purchaseCompanies/${existingDocId}`
            );
          }
        })();
      }
    }
  }, []);

  const addLoadingPlant = useCallback((rawName: string) => {
    const name = clampStr(rawName, 140);
    if (!name) return;
    setLoadingPlants((prev) =>
      prev.includes(name) ? prev : [...prev, name]
    );

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const docId = `plt-${Date.now()}`;
      plantDocIdsRef.current.set(name, docId);
      const ref = doc(db, 'loadingPlants', docId);
      void (async () => {
        try {
          await setDoc(ref, {
            name,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `loadingPlants/${docId}`);
        }
      })();
    }
  }, []);

  const updateLoadingPlant = useCallback((oldName: string, rawNewName: string) => {
    const newName = clampStr(rawNewName, 140);
    if (!newName) return;
    setLoadingPlants((prev) =>
      prev.map((p) => (p === oldName ? newName : p))
    );

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const existingDocId = plantDocIdsRef.current.get(oldName);
      if (existingDocId) {
        plantDocIdsRef.current.delete(oldName);
        plantDocIdsRef.current.set(newName, existingDocId);
        const ref = doc(db, 'loadingPlants', existingDocId);
        void (async () => {
          try {
            await updateDoc(ref, {
              name: newName,
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.UPDATE,
              `loadingPlants/${existingDocId}`
            );
          }
        })();
      } else {
        const docId = `plt-${Date.now()}`;
        plantDocIdsRef.current.set(newName, docId);
        const ref = doc(db, 'loadingPlants', docId);
        void (async () => {
          try {
            await setDoc(ref, {
              name: newName,
              ownerId: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.CREATE,
              `loadingPlants/${docId}`
            );
          }
        })();
      }
    }
  }, []);

  const deleteLoadingPlant = useCallback((name: string) => {
    setLoadingPlants((prev) => prev.filter((p) => p !== name));

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const existingDocId = plantDocIdsRef.current.get(name);
      if (existingDocId) {
        plantDocIdsRef.current.delete(name);
        const ref = doc(db, 'loadingPlants', existingDocId);
        void (async () => {
          try {
            await deleteDoc(ref);
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.DELETE,
              `loadingPlants/${existingDocId}`
            );
          }
        })();
      }
    }
  }, []);

  const addTileSize = useCallback((item: TileCatalogOption) => {
    const sanitized: TileCatalogOption = {
      size: clampStr(item.size, 60) || 'Tile',
      label: clampStr(item.label, 160) || clampStr(item.size, 60) || 'Tile',
      sku: clampStr(item.sku, 40) || `GC-TIL-${Date.now().toString().slice(-4)}`,
      defaultPrice: Math.max(0, Number(item.defaultPrice) || 0),
    };
    setTileCatalog((prev) => [...prev, sanitized]);

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const docId = `tile-${Date.now()}`;
      tileDocIdsRef.current.set(sanitized.sku, docId);
      const ref = doc(db, 'tileSizes', docId);
      void (async () => {
        try {
          await setDoc(ref, {
            size: sanitized.size,
            label: sanitized.label,
            sku: sanitized.sku,
            defaultPrice: sanitized.defaultPrice,
            ownerId: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          handleFirestoreError(error, OperationType.CREATE, `tileSizes/${docId}`);
        }
      })();
    }
  }, []);

  const updateTileSize = useCallback(
    (originalSku: string, updated: TileCatalogOption) => {
      const sanitized: TileCatalogOption = {
        size: clampStr(updated.size, 60) || 'Tile',
        label: clampStr(updated.label, 160) || clampStr(updated.size, 60) || 'Tile',
        sku: clampStr(updated.sku, 40) || clampStr(originalSku, 40),
        defaultPrice: Math.max(0, Number(updated.defaultPrice) || 0),
      };
      setTileCatalog((prev) =>
        prev.map((t) => (t.sku === originalSku ? sanitized : t))
      );

      const uid = auth.currentUser?.uid;
      if (uid && auth.currentUser?.emailVerified) {
        const existingDocId = tileDocIdsRef.current.get(originalSku);
        if (existingDocId) {
          tileDocIdsRef.current.delete(originalSku);
          tileDocIdsRef.current.set(sanitized.sku, existingDocId);
          const ref = doc(db, 'tileSizes', existingDocId);
          void (async () => {
            try {
              await updateDoc(ref, {
                size: sanitized.size,
                label: sanitized.label,
                sku: sanitized.sku,
                defaultPrice: sanitized.defaultPrice,
                updatedAt: serverTimestamp(),
              });
            } catch (error) {
              handleFirestoreError(
                error,
                OperationType.UPDATE,
                `tileSizes/${existingDocId}`
              );
            }
          })();
        } else {
          const docId = `tile-${Date.now()}`;
          tileDocIdsRef.current.set(sanitized.sku, docId);
          const ref = doc(db, 'tileSizes', docId);
          void (async () => {
            try {
              await setDoc(ref, {
                size: sanitized.size,
                label: sanitized.label,
                sku: sanitized.sku,
                defaultPrice: sanitized.defaultPrice,
                ownerId: uid,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (error) {
              handleFirestoreError(
                error,
                OperationType.CREATE,
                `tileSizes/${docId}`
              );
            }
          })();
        }
      }
    },
    []
  );

  const deleteTileSize = useCallback((sku: string) => {
    setTileCatalog((prev) => prev.filter((t) => t.sku !== sku));

    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      const existingDocId = tileDocIdsRef.current.get(sku);
      if (existingDocId) {
        tileDocIdsRef.current.delete(sku);
        const ref = doc(db, 'tileSizes', existingDocId);
        void (async () => {
          try {
            await deleteDoc(ref);
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.DELETE,
              `tileSizes/${existingDocId}`
            );
          }
        })();
      }
    }
  }, []);

  // Subscribe to Firebase Auth state and strictly enforce exclusive operator email
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      if (!user) {
        setFirebaseUser(null);
        setSession(null);
        setEmailVerified(false);
        setAuthReady(true);
        return;
      }

      const normalized = (user.email || '').trim().toLowerCase();
      if (normalized !== AUTHORIZED_EMAIL) {
        void firebaseSignOut(auth);
        setFirebaseUser(null);
        setSession(null);
        setEmailVerified(false);
        setAuthError(
          `Access denied. Only ${AUTHORIZED_EMAIL} is authorized to sign in.`
        );
        setAuthReady(true);
        return;
      }

      setAuthError(null);
      setFirebaseUser(user);
      setEmailVerified(Boolean(user.emailVerified));
      setSession(buildUserSession(user));
      setAuthReady(true);
    });

    return unsubscribe;
  }, []);

  // Load persisted orders from Firestore once the exclusive operator is verified
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!authReady || !uid || !emailVerified) return;

    let cancelled = false;

    async function loadFromFirestore(ownerUid: string) {
      try {
        const metaRef = doc(db, 'workspaceMeta', ownerUid);
        const metaSnap = await getDoc(metaRef);
        if (!cancelled && metaSnap.exists()) {
          const metaData = metaSnap.data() as { nextPoCounter?: number };
          if (typeof metaData.nextPoCounter === 'number' && metaData.nextPoCounter >= 84921) {
            setNextPoCounter(metaData.nextPoCounter);
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `workspaceMeta/${ownerUid}`);
      }

      try {
        const ordersQuery = query(
          collection(db, 'purchaseOrders'),
          where('ownerId', '==', ownerUid),
          limit(50)
        );
        const snap = await getDocs(ordersQuery);
        if (cancelled || snap.empty) return;

        const loaded: PurchaseOrder[] = await Promise.all(
          snap.docs.map(async (orderDoc) => {
            const d = orderDoc.data() as Record<string, unknown>;
            const orderId = orderDoc.id;

            const liSnap = await getDocs(
              query(
                collection(db, 'purchaseOrders', orderId, 'lineItems'),
                where('ownerId', '==', ownerUid),
                limit(50)
              )
            );
            const tlSnap = await getDocs(
              query(
                collection(db, 'purchaseOrders', orderId, 'timeline'),
                where('ownerId', '==', ownerUid),
                limit(30)
              )
            );

            const lineItems: OrderLineItem[] = liSnap.docs.map((itemDoc) => {
              const li = itemDoc.data() as Record<string, unknown>;
              return {
                id: itemDoc.id,
                name: String(li.name || ''),
                sku: String(li.sku || ''),
                lot: String(li.lot || ''),
                expiryOrBatch: String(li.expiryOrBatch || ''),
                allocatedQty: Number(li.allocatedQty || 0),
                requestedQty: Number(li.requestedQty || 0),
                unitPrice: Number(li.unitPrice || 0),
                status: (li.status as OrderLineItem['status']) || 'Allocated',
                subtotal: Number(li.subtotal || 0),
              };
            });

            const timeline = tlSnap.docs.map((evDoc) => {
              const ev = evDoc.data() as Record<string, unknown>;
              return {
                id: evDoc.id,
                title: String(ev.title || ''),
                detail: String(ev.detail || ''),
                status: (ev.status as 'completed' | 'active' | 'warning') || 'completed',
              };
            });

            const toTimestampMs = (val: unknown): number | undefined => {
              if (!val) return undefined;
              if (typeof val === 'number') return val;
              if (
                typeof val === 'object' &&
                'toMillis' in val &&
                typeof (val as { toMillis: unknown }).toMillis === 'function'
              ) {
                return (val as { toMillis: () => number }).toMillis();
              }
              if (val instanceof Date) return val.getTime();
              if (typeof val === 'string') {
                const parsed = Date.parse(val);
                return Number.isNaN(parsed) ? undefined : parsed;
              }
              return undefined;
            };

            return {
              id: orderId,
              poNumber: String(d.poNumber || orderId),
              purchaseCompany: String(d.purchaseCompany || ''),
              accountName: String(d.accountName || ''),
              location: String(d.location || ''),
              terms: String(d.terms || 'Net-30'),
              creditStatus: String(d.creditStatus || 'Credit cleared'),
              tempClass: (d.tempClass as PurchaseOrder['tempClass']) || 'Ceramic Pallet',
              tempSpecTitle: String(d.tempSpecTitle || ''),
              tempSpecDetail: String(d.tempSpecDetail || ''),
              cases: Number(d.cases || 0),
              unitLabel: (d.unitLabel as 'cases' | 'boxes') || 'boxes',
              stage: (d.stage as OrderStage) || 'Ready to pick',
              carrierWindow: String(d.carrierWindow || ''),
              cutoffDisplay: String(d.cutoffDisplay || ''),
              cutoffUrgent: Boolean(d.cutoffUrgent),
              carrierName: String(d.carrierName || ''),
              dockInfo: String(d.dockInfo || ''),
              currency: 'INR',
              totalAmount: Number(d.totalAmount || 0),
              orderDate: String(d.orderDate || ''),
              estimatedDispatchDate: String(d.estimatedDispatchDate || ''),
              vaultSource: String(d.vaultSource || ''),
              shipTo: {
                facility: String(d.shipToFacility || ''),
                address: String(d.shipToAddress || ''),
                contact: String(d.shipToContact || ''),
              },
              exceptionSummary: String(d.exceptionSummary || '') || undefined,
              waveCode: String(d.waveCode || '') || undefined,
              lastModifiedAt: toTimestampMs(d.updatedAt) ?? toTimestampMs(d.createdAt),
              lineItems,
              timeline,
            };
          })
        );

        if (!cancelled && loaded.length > 0) {
          // Merge cloud orders ahead of local seed orders without duplicates
          setOrders((prev) => {
            const cloudIds = new Set(loaded.map((o) => o.id));
            return [...loaded, ...prev.filter((o) => !cloudIds.has(o.id))];
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'purchaseOrders');
      }

      // Load Parties from Firestore
      try {
        const partiesSnap = await getDocs(
          query(
            collection(db, 'parties'),
            where('ownerId', '==', ownerUid),
            limit(200)
          )
        );
        if (!cancelled && !partiesSnap.empty) {
          const cloudParties: PartyAccount[] = partiesSnap.docs.map((partyDoc) => {
            const d = partyDoc.data() as Record<string, unknown>;
            return {
              id: partyDoc.id,
              name: String(d.name || ''),
              city: String(d.city || ''),
              state: String(d.state || '') || undefined,
              gst: String(d.gst || '') || undefined,
              segment:
                (d.segment as PartyAccount['segment']) || 'Ceramic Wholesale',
              terms: String(d.terms || 'Net-30'),
              creditLimit: Number(d.creditLimit || 0),
              creditUsed: Number(d.creditUsed || 0),
              currency: 'INR',
              status: (d.status as PartyAccount['status']) || 'Active',
              primaryContact: String(d.primaryContact || ''),
              phone: String(d.phone || ''),
              activeOrdersCount: Number(d.activeOrdersCount || 0),
            };
          });
          setAccounts((prev) => {
            const cloudIds = new Set(cloudParties.map((p) => p.id));
            return [...cloudParties, ...prev.filter((p) => !cloudIds.has(p.id))];
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'parties');
      }

      // Load Purchase Companies master from Firestore
      try {
        const companiesSnap = await getDocs(
          query(
            collection(db, 'purchaseCompanies'),
            where('ownerId', '==', ownerUid),
            limit(200)
          )
        );
        if (!cancelled && !companiesSnap.empty) {
          const cloudCompanies: string[] = [];
          companiesSnap.docs.forEach((companyDoc) => {
            const d = companyDoc.data() as Record<string, unknown>;
            const name = String(d.name || '').trim();
            if (name) {
              companyDocIdsRef.current.set(name, companyDoc.id);
              cloudCompanies.push(name);
            }
          });
          if (cloudCompanies.length > 0) {
            setPurchaseCompanies((prev) => {
              const merged = [...prev];
              cloudCompanies.forEach((c) => {
                if (!merged.includes(c)) merged.push(c);
              });
              return merged;
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'purchaseCompanies');
      }

      // Load Loading Plants master from Firestore
      try {
        const plantsSnap = await getDocs(
          query(
            collection(db, 'loadingPlants'),
            where('ownerId', '==', ownerUid),
            limit(200)
          )
        );
        if (!cancelled && !plantsSnap.empty) {
          const cloudPlants: string[] = [];
          plantsSnap.docs.forEach((plantDoc) => {
            const d = plantDoc.data() as Record<string, unknown>;
            const name = String(d.name || '').trim();
            if (name) {
              plantDocIdsRef.current.set(name, plantDoc.id);
              cloudPlants.push(name);
            }
          });
          if (cloudPlants.length > 0) {
            setLoadingPlants((prev) => {
              const merged = [...prev];
              cloudPlants.forEach((p) => {
                if (!merged.includes(p)) merged.push(p);
              });
              return merged;
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'loadingPlants');
      }

      // Load Tile Sizes & Rates master from Firestore
      try {
        const tilesSnap = await getDocs(
          query(
            collection(db, 'tileSizes'),
            where('ownerId', '==', ownerUid),
            limit(200)
          )
        );
        if (!cancelled && !tilesSnap.empty) {
          const cloudTiles: TileCatalogOption[] = [];
          tilesSnap.docs.forEach((tileDoc) => {
            const d = tileDoc.data() as Record<string, unknown>;
            const sku = String(d.sku || '').trim();
            const size = String(d.size || '').trim();
            if (sku && size) {
              tileDocIdsRef.current.set(sku, tileDoc.id);
              cloudTiles.push({
                size,
                label: String(d.label || size),
                sku,
                defaultPrice: Number(d.defaultPrice || 0),
              });
            }
          });
          if (cloudTiles.length > 0) {
            setTileCatalog((prev) => {
              const cloudSkus = new Set(cloudTiles.map((t) => t.sku));
              return [...prev.filter((t) => !cloudSkus.has(t.sku)), ...cloudTiles];
            });
          }
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.LIST, 'tileSizes');
      }
    }

    void loadFromFirestore(uid);

    return () => {
      cancelled = true;
    };
  }, [authReady, firebaseUser?.uid, emailVerified]);

  useEffect(() => {
    ordersRef.current = orders;
    try {
      localStorage.setItem(STORAGE_KEY_ORDERS, JSON.stringify(orders));
    } catch {
      // Ignore storage quota errors
    }
  }, [orders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_NEXT_PO, String(nextPoCounter));
    } catch {
      // Ignore storage quota errors
    }
  }, [nextPoCounter]);

  const signIn = useCallback(
    async (
      email: string,
      password: string,
      rememberDevice: boolean
    ): Promise<AuthResult> => {
      const normalized = email.trim().toLowerCase();
      if (normalized !== AUTHORIZED_EMAIL) {
        const msg = `Access denied. Only ${AUTHORIZED_EMAIL} is authorized to sign in.`;
        setAuthError(msg);
        return { ok: false, error: msg };
      }

      if (!password) {
        return { ok: false, error: 'Please enter your password.' };
      }

      try {
        await setPersistence(
          auth,
          rememberDevice ? browserLocalPersistence : browserSessionPersistence
        );
        const credential = await signInWithEmailAndPassword(
          auth,
          AUTHORIZED_EMAIL,
          password
        );
        if ((credential.user.email || '').toLowerCase() !== AUTHORIZED_EMAIL) {
          await firebaseSignOut(auth);
          const msg = `Access denied. Only ${AUTHORIZED_EMAIL} is authorized to sign in.`;
          setAuthError(msg);
          return { ok: false, error: msg };
        }
        setAuthError(null);
        setActiveView('dashboard');
        return { ok: true };
      } catch (err) {
        const msg = mapFirebaseAuthError(err);
        setAuthError(msg);
        return { ok: false, error: msg };
      }
    },
    []
  );

  const sendPasswordReset = useCallback(
    async (email: string): Promise<AuthResult> => {
      const normalized = email.trim().toLowerCase();
      if (normalized !== AUTHORIZED_EMAIL) {
        return {
          ok: false,
          error: `Password reset is only available for ${AUTHORIZED_EMAIL}.`,
        };
      }
      try {
        await sendPasswordResetEmail(auth, AUTHORIZED_EMAIL);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: mapFirebaseAuthError(err) };
      }
    },
    []
  );

  const sendVerification = useCallback(async (): Promise<AuthResult> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'Not signed in.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      return { ok: true };
    } catch {
      return {
        ok: false,
        error: 'Could not send verification email right now. Please try again shortly.',
      };
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const verified = Boolean(auth.currentUser.emailVerified);
    setEmailVerified(verified);
    return verified;
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
    setSession(null);
    setFirebaseUser(null);
    setEmailVerified(false);
  }, []);

  const navigate = useCallback(
    (
      view: AppView,
      options?: { orderId?: string; stageFilter?: StageFilterKey }
    ) => {
      if (options?.orderId) {
        setSelectedOrderId(options.orderId);
      }
      if (options?.stageFilter) {
        setQueueStageFilter(options.stageFilter);
      }
      setActiveView(view);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  const selectOrder = useCallback((orderId: string) => {
    setSelectedOrderId(orderId);
    setActiveView('fulfillment');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const selectedOrder = useMemo(() => {
    return (
      orders.find((o) => o.id === selectedOrderId) ||
      orders[0] ||
      INITIAL_ORDERS[0]
    );
  }, [orders, selectedOrderId]);

  const generateNextPoNumber = useCallback(
    (existingOrders: PurchaseOrder[], now: Date = new Date()): string => {
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const day = String(now.getDate()).padStart(2, '0');
      const datePrefix = `PO-${month}${day}`;
      const regex = new RegExp(`^PO-${month}${day}(\\d{3,})$`);

      let maxSeq = 0;
      for (const order of existingOrders) {
        const match = regex.exec(order.poNumber);
        if (match) {
          const seq = Number.parseInt(match[1], 10);
          if (!Number.isNaN(seq) && seq > maxSeq) {
            maxSeq = seq;
          }
        }
      }

      return `${datePrefix}${String(maxSeq + 1).padStart(3, '0')}`;
    },
    []
  );

  const nextPoNumber = useMemo(
    () => generateNextPoNumber(orders),
    [generateNextPoNumber, orders]
  );

  const persistOrderToFirestore = useCallback(
    async (order: PurchaseOrder, nextCounterValue: number) => {
      const uid = auth.currentUser?.uid;
      if (!uid || !auth.currentUser?.emailVerified) return;

      const batch = writeBatch(db);
      const orderRef = doc(db, 'purchaseOrders', order.id);

      batch.set(orderRef, {
        poNumber: clampStr(order.poNumber, 32),
        purchaseCompany: clampStr(order.purchaseCompany, 120),
        accountName: clampStr(order.accountName, 120),
        location: clampStr(order.location, 100),
        terms: clampStr(order.terms, 32),
        creditStatus: clampStr(order.creditStatus, 80),
        tempClass: order.tempClass,
        tempSpecTitle: clampStr(order.tempSpecTitle, 80),
        tempSpecDetail: clampStr(order.tempSpecDetail, 120),
        cases: order.cases,
        unitLabel: order.unitLabel,
        stage: order.stage,
        carrierWindow: clampStr(order.carrierWindow, 60),
        cutoffDisplay: clampStr(order.cutoffDisplay, 60),
        cutoffUrgent: Boolean(order.cutoffUrgent),
        carrierName: clampStr(order.carrierName, 80),
        dockInfo: clampStr(order.dockInfo, 80),
        currency: order.currency,
        totalAmount: order.totalAmount,
        orderDate: clampStr(order.orderDate, 16),
        estimatedDispatchDate: clampStr(order.estimatedDispatchDate, 16),
        vaultSource: clampStr(order.vaultSource, 80),
        shipToFacility: clampStr(order.shipTo.facility, 160),
        shipToAddress: clampStr(order.shipTo.address, 200),
        shipToContact: clampStr(order.shipTo.contact, 120),
        exceptionSummary: clampStr(order.exceptionSummary || '', 160),
        waveCode: clampStr(order.waveCode || '', 32),
        ownerId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      order.lineItems.forEach((li) => {
        const liRef = doc(db, 'purchaseOrders', order.id, 'lineItems', li.id);
        batch.set(liRef, {
          orderId: order.id,
          ownerId: uid,
          name: clampStr(li.name, 160),
          sku: clampStr(li.sku, 40),
          lot: clampStr(li.lot, 40),
          expiryOrBatch: clampStr(li.expiryOrBatch, 60),
          allocatedQty: li.allocatedQty,
          requestedQty: li.requestedQty,
          unitPrice: li.unitPrice,
          status: li.status,
          subtotal: li.subtotal,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      });

      order.timeline.forEach((ev) => {
        const evRef = doc(db, 'purchaseOrders', order.id, 'timeline', ev.id);
        batch.set(evRef, {
          orderId: order.id,
          ownerId: uid,
          title: clampStr(ev.title, 160),
          detail: clampStr(ev.detail, 200),
          status: ev.status,
          createdAt: serverTimestamp(),
        });
      });

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `purchaseOrders/${order.id}`);
      }

      const metaRef = doc(db, 'workspaceMeta', uid);
      try {
        const existingMeta = await getDoc(metaRef);
        if (existingMeta.exists()) {
          await updateDoc(metaRef, {
            nextPoCounter: nextCounterValue,
            seeded: true,
            updatedAt: serverTimestamp(),
          });
        } else {
          const metaBatch = writeBatch(db);
          metaBatch.set(metaRef, {
            ownerId: uid,
            nextPoCounter: nextCounterValue,
            seeded: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await metaBatch.commit();
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `workspaceMeta/${uid}`);
      }
    },
    []
  );

  const createPurchaseOrder = useCallback(
    (payload: CreatePurchaseOrderPayload): PurchaseOrder => {
      const poNum = generateNextPoNumber(ordersRef.current);
      const nextCounterValue = nextPoCounter + 1;
      setNextPoCounter(nextCounterValue);

      const lineItems: OrderLineItem[] = payload.items.map((item, idx) => {
        const catalogMatch = tileCatalog.find((c) => c.size === item.size);
        const cleanDesign = item.designName.trim();
        const cleanGrade = item.grade.trim();
        const subtotal = item.quantity * item.pricePerBox;
        return {
          id: `li-${poNum}-${idx + 1}`,
          name: cleanDesign
            ? `${item.size} (${cleanDesign})`
            : catalogMatch
            ? catalogMatch.label
            : item.size,
          sku: cleanDesign
            ? clampStr(cleanDesign, 40)
            : catalogMatch
            ? catalogMatch.sku
            : `GC-TILE-${idx + 101}`,
          lot: `KILN-2612${String.fromCharCode(65 + (idx % 26))}`,
          expiryOrBatch: cleanGrade || 'Premium',
          allocatedQty: item.quantity,
          requestedQty: item.quantity,
          unitPrice: item.pricePerBox,
          status: payload.status === 'Pending approval' ? 'Pending' : 'Allocated',
          subtotal,
        };
      });

      const totalBoxes = payload.items.reduce((acc, i) => acc + i.quantity, 0);
      const totalAmount = lineItems.reduce((acc, i) => acc + i.subtotal, 0);
      const accountMatch = accounts.find(
        (a) => a.name === payload.partyName
      );

      const newOrder: PurchaseOrder = {
        id: poNum,
        poNumber: poNum,
        purchaseCompany: payload.purchaseCompany,
        accountName: payload.partyName,
        location: accountMatch
          ? accountMatch.state
            ? `${accountMatch.city}, ${accountMatch.state}`
            : accountMatch.city
          : 'Morbi, GJ',
        terms: accountMatch?.terms || 'Net-30',
        creditStatus: 'Credit cleared',
        tempClass: 'Ceramic Pallet',
        tempSpecTitle: 'Export Ceramic Crate',
        tempSpecDetail: 'Edge-protected pallet + strap',
        cases: totalBoxes,
        unitLabel: 'boxes',
        stage: payload.status,
        carrierWindow:
          payload.status === 'Dispatched' ? 'TCI Express' : '17:30 LTL Freight',
        cutoffDisplay:
          payload.status === 'Dispatched'
            ? 'Dispatched'
            : payload.estimatedDispatchDate,
        carrierName: 'TCI Freight Express',
        dockInfo: 'Morbi Bay 2 · Wholesale Dispatch',
        currency: 'INR',
        totalAmount,
        orderDate: payload.orderDate,
        estimatedDispatchDate: payload.estimatedDispatchDate,
        vaultSource: payload.loadingPlant || 'Morbi Warehouse B',
        shipTo: {
          facility: `${payload.partyName} — Main Yard`,
          address: accountMatch
            ? `${accountMatch.city} Wholesale Distribution Hub`
            : 'Industrial Estate Phase II, Morbi 363642',
          contact: accountMatch
            ? `${accountMatch.primaryContact} · ${accountMatch.phone}`
            : 'Receiving Desk · +91 98250 40012',
        },
        lineItems,
        timeline: [
          {
            id: `ev-${poNum}-1`,
            title: 'Purchase order created',
            detail: `${payload.orderDate} · ${payload.purchaseCompany}`,
            status: 'completed',
          },
          {
            id: `ev-${poNum}-2`,
            title: `${payload.partyName} credit cleared`,
            detail: `${accountMatch?.terms || 'Net-30'} · Auto-approved`,
            status: 'completed',
          },
          {
            id: `ev-${poNum}-3`,
            title:
              payload.status === 'Dispatched'
                ? 'Dispatched to carrier'
                : `Stage: ${payload.status}`,
            detail: `Est. dispatch: ${payload.estimatedDispatchDate} · ${totalBoxes} boxes`,
            status: payload.status === 'Dispatched' ? 'completed' : 'active',
          },
        ],
        lastModifiedAt: Date.now(),
      };

      ordersRef.current = [newOrder, ...ordersRef.current];
      setOrders((prev) => [newOrder, ...prev]);
      void persistOrderToFirestore(newOrder, nextCounterValue);
      return newOrder;
    },
    [generateNextPoNumber, nextPoCounter, persistOrderToFirestore, tileCatalog, accounts]
  );

  const releaseToPickingWave = useCallback((orderIds: string[]): string => {
    const waveCode = '#W-412';
    setOrders((prev) =>
      prev.map((order) => {
        if (!orderIds.includes(order.id)) return order;
        const updatedTimeline = order.timeline.map((ev) =>
          ev.status === 'active'
            ? {
                ...ev,
                title: `Released to picking wave ${waveCode}`,
                detail: '10 Dec · Assigned by Glitera Ceramic',
                status: 'completed' as const,
              }
            : ev
        );
        if (!updatedTimeline.some((e) => e.title.includes(waveCode))) {
          updatedTimeline.push({
            id: `ev-${order.id}-wave`,
            title: `Released to picking wave ${waveCode}`,
            detail: '10 Dec · Assigned to pick station',
            status: 'completed',
          });
        }
        return {
          ...order,
          stage: 'In picking wave' as OrderStage,
          waveCode,
          lastModifiedAt: Date.now(),
          timeline: updatedTimeline,
        };
      })
    );

    // Sync wave assignment to Firestore for existing cloud documents
    const uid = auth.currentUser?.uid;
    if (uid && auth.currentUser?.emailVerified) {
      orderIds.forEach((orderId) => {
        void (async () => {
          const ref = doc(db, 'purchaseOrders', orderId);
          try {
            const snap = await getDoc(ref);
            if (snap.exists() && snap.data().stage !== 'Dispatched') {
              await updateDoc(ref, {
                stage: 'In picking wave',
                waveCode,
                updatedAt: serverTimestamp(),
              });
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${orderId}`);
          }
        })();
      });
    }

    return waveCode;
  }, []);

  const advanceOrderStage = useCallback(
    (orderId: string, nextStage: OrderStage) => {
      const targetOrder = ordersRef.current.find((o) => o.id === orderId);
      const nextCreditStatus =
        targetOrder && nextStage === 'Ready to pick' && targetOrder.stage === 'Credit hold'
          ? 'Credit override approved'
          : targetOrder?.creditStatus || 'Credit cleared';

      const updatedOrder: PurchaseOrder | null = targetOrder
        ? {
            ...targetOrder,
            stage: nextStage,
            creditStatus: nextCreditStatus,
            lineItems:
              nextStage === 'Ready to pick'
                ? targetOrder.lineItems.map((li) => ({
                    ...li,
                    allocatedQty: li.requestedQty,
                    status: 'Allocated' as const,
                  }))
                : targetOrder.lineItems,
            timeline: [
              ...targetOrder.timeline.map((ev) =>
                ev.status !== 'completed'
                  ? { ...ev, status: 'completed' as const }
                  : ev
              ),
              {
                id: `ev-${targetOrder.id}-${Date.now()}`,
                title: `Moved to ${nextStage}`,
                detail: `${new Date().toISOString().slice(0, 10)} · Updated by Glitera Ceramic`,
                status: nextStage === 'Dispatched' ? 'completed' : 'active',
              },
            ],
            lastModifiedAt: Date.now(),
          }
        : null;

      setOrders((prev) =>
        prev.map((order) => (order.id === orderId && updatedOrder ? updatedOrder : order))
      );

      const uid = auth.currentUser?.uid;
      if (uid && auth.currentUser?.emailVerified) {
        void (async () => {
          const ref = doc(db, 'purchaseOrders', orderId);
          try {
            const snap = await getDoc(ref);
            if (snap.exists()) {
              if (snap.data().stage !== 'Dispatched') {
                await updateDoc(ref, {
                  stage: nextStage,
                  creditStatus: clampStr(nextCreditStatus, 80),
                  updatedAt: serverTimestamp(),
                });
              }
            } else if (updatedOrder) {
              await persistOrderToFirestore(updatedOrder, nextPoCounter);
            }
          } catch (error) {
            handleFirestoreError(error, OperationType.UPDATE, `purchaseOrders/${orderId}`);
          }
        })();
      }
    },
    [nextPoCounter, persistOrderToFirestore]
  );

  const updateOrderItems = useCallback(
    (orderId: string, items: UpdateOrderLineItemInput[]) => {
      const targetOrder = ordersRef.current.find((o) => o.id === orderId);
      if (
        !targetOrder ||
        (targetOrder.stage !== 'Order received' &&
          targetOrder.stage !== 'Order placed') ||
        items.length === 0
      ) {
        return;
      }

      const existingById = new Map(
        targetOrder.lineItems.map((li) => [li.id, li])
      );
      const nowMs = Date.now();

      const nextLineItems: OrderLineItem[] = items
        .map((item, idx) => {
          const cleanSize = clampStr(item.size, 80);
          const cleanDesign = clampStr(item.designName, 80);
          const cleanGrade = clampStr(item.grade, 60);
          if (!cleanSize || !cleanDesign) return null;
          const prevItem = item.id ? existingById.get(item.id) : undefined;
          const catalogMatch = tileCatalog.find((c) => c.size === cleanSize);
          const qty = Math.max(1, Math.round(Number(item.quantity) || 1));
          const price = Math.max(0, Number(item.pricePerBox) || 0);
          const composedName = clampStr(`${cleanSize} (${cleanDesign})`, 160);
          const sku = clampStr(
            cleanDesign ||
              catalogMatch?.sku ||
              prevItem?.sku ||
              `GC-TILE-${idx + 101}`,
            40
          );

          return {
            id:
              prevItem?.id ||
              `li-${targetOrder.poNumber}-${nowMs}-${idx + 1}`,
            name: composedName,
            sku: sku || `GC-TILE-${idx + 101}`,
            lot: prevItem?.lot || `KILN-2612${String.fromCharCode(65 + (idx % 26))}`,
            expiryOrBatch: cleanGrade || prevItem?.expiryOrBatch || 'Premium',
            allocatedQty: qty,
            requestedQty: qty,
            unitPrice: price,
            status: prevItem?.status || ('Allocated' as const),
            subtotal: qty * price,
          };
        })
        .filter((li): li is OrderLineItem => li !== null);

      if (nextLineItems.length === 0) return;

      const nextCases = nextLineItems.reduce(
        (sum, li) => sum + li.requestedQty,
        0
      );
      const nextTotalAmount = nextLineItems.reduce(
        (sum, li) => sum + li.subtotal,
        0
      );

      const updatedOrder: PurchaseOrder = {
        ...targetOrder,
        cases: nextCases,
        totalAmount: nextTotalAmount,
        lineItems: nextLineItems,
        lastModifiedAt: nowMs,
      };

      ordersRef.current = ordersRef.current.map((order) =>
        order.id === orderId ? updatedOrder : order
      );
      setOrders((prev) =>
        prev.map((order) => (order.id === orderId ? updatedOrder : order))
      );

      const uid = auth.currentUser?.uid;
      if (uid && auth.currentUser?.emailVerified) {
        void (async () => {
          const orderRef = doc(db, 'purchaseOrders', orderId);
          try {
            const snap = await getDoc(orderRef);
            if (snap.exists()) {
              const cloudStage = String(snap.data().stage || '');
              if (
                cloudStage !== 'Order received' &&
                cloudStage !== 'Order placed'
              ) {
                return;
              }

              const existingLiSnap = await getDocs(
                query(
                  collection(db, 'purchaseOrders', orderId, 'lineItems'),
                  where('ownerId', '==', uid),
                  limit(100)
                )
              );
              const existingCloudIds = new Set(
                existingLiSnap.docs.map((d) => d.id)
              );
              const nextIds = new Set(nextLineItems.map((li) => li.id));

              const batch = writeBatch(db);
              batch.update(orderRef, {
                cases: nextCases,
                totalAmount: nextTotalAmount,
                updatedAt: serverTimestamp(),
              });

              nextLineItems.forEach((li) => {
                const liRef = doc(
                  db,
                  'purchaseOrders',
                  orderId,
                  'lineItems',
                  li.id
                );
                if (existingCloudIds.has(li.id)) {
                  batch.update(liRef, {
                    name: clampStr(li.name, 160),
                    sku: clampStr(li.sku, 40),
                    expiryOrBatch: clampStr(li.expiryOrBatch, 60),
                    allocatedQty: li.allocatedQty,
                    requestedQty: li.requestedQty,
                    unitPrice: li.unitPrice,
                    subtotal: li.subtotal,
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  batch.set(liRef, {
                    orderId,
                    ownerId: uid,
                    name: clampStr(li.name, 160),
                    sku: clampStr(li.sku, 40),
                    lot: clampStr(li.lot, 40),
                    expiryOrBatch: clampStr(li.expiryOrBatch, 60),
                    allocatedQty: li.allocatedQty,
                    requestedQty: li.requestedQty,
                    unitPrice: li.unitPrice,
                    status: li.status,
                    subtotal: li.subtotal,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                }
              });

              existingLiSnap.docs.forEach((liDoc) => {
                if (!nextIds.has(liDoc.id)) {
                  batch.delete(liDoc.ref);
                }
              });

              await batch.commit();
            } else {
              await persistOrderToFirestore(updatedOrder, nextPoCounter);
            }
          } catch (error) {
            handleFirestoreError(
              error,
              OperationType.UPDATE,
              `purchaseOrders/${orderId}`
            );
          }
        })();
      }
    },
    [nextPoCounter, persistOrderToFirestore, tileCatalog]
  );

  const resetDemoData = useCallback(() => {
    setOrders(INITIAL_ORDERS);
    setNextPoCounter(84921);
    setSelectedOrderId('PO-84920');
    setQueueStageFilter('all');
    setGlobalSearch('');
    try {
      localStorage.setItem(STORAGE_KEY_ORDERS, JSON.stringify(INITIAL_ORDERS));
      localStorage.setItem(STORAGE_KEY_NEXT_PO, '84921');
    } catch {
      // Ignore
    }
  }, []);

  const stageCounts = useMemo(() => {
    const orderReceived = orders.filter((o) => o.stage === 'Order received').length;
    const orderPlaced = orders.filter((o) => o.stage === 'Order placed').length;
    const inProduction = orders.filter((o) => o.stage === 'In production').length;
    const ready = orders.filter((o) => o.stage === 'Ready to pick').length;
    const packing = orders.filter(
      (o) => o.stage === 'Packing' || o.stage === 'In picking wave'
    ).length;
    const exception = orders.filter(
      (o) => o.stage === 'Credit hold' || o.stage === 'Lot short-ship'
    ).length;
    const dispatched = orders.filter((o) => o.stage === 'Dispatched').length;
    const pending = orders.filter((o) => o.stage === 'Pending approval').length;
    const stagedAtDock = orders.filter((o) => o.stage === 'In picking wave').length;

    return {
      all: orders.length,
      orderReceived,
      orderPlaced,
      inProduction,
      ready,
      packing,
      exception,
      dispatched,
      pending,
      stagedAtDock,
    };
  }, [orders]);

  const openPrintDoc = useCallback(
    (targetOrders: PurchaseOrder[], docType: 'packing-slip' | 'bol') => {
      setPrintDocRequest({
        title:
          docType === 'packing-slip'
            ? `Performa Order — ${targetOrders[0]?.poNumber || 'Order'}`
            : `Bill of Lading (${targetOrders.length} ${
                targetOrders.length === 1 ? 'order' : 'orders'
              })`,
        orders: targetOrders,
        docType,
      });
    },
    []
  );

  const closePrintDoc = useCallback(() => {
    setPrintDocRequest(null);
  }, []);

  const value: OrdersContextValue = {
    authReady,
    session,
    emailVerified,
    authError,
    signIn,
    sendPasswordReset,
    sendVerification,
    refreshVerificationStatus,
    signOut,
    activeView,
    navigate,
    orders,
    accounts,
    addParty,
    updateParty,
    deleteParty,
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
    selectedOrderId,
    selectOrder,
    selectedOrder,
    queueStageFilter,
    setQueueStageFilter,
    globalSearch,
    setGlobalSearch,
    nextPoNumber,
    createPurchaseOrder,
    updateOrderItems,
    releaseToPickingWave,
    advanceOrderStage,
    resetDemoData,
    stageCounts,
    printDocRequest,
    openPrintDoc,
    closePrintDoc,
  };

  return (
    <OrdersContext.Provider value={value}>{children}</OrdersContext.Provider>
  );
}

export function useOrders() {
  const ctx = useContext(OrdersContext);
  if (!ctx) {
    throw new Error('useOrders must be used within OrdersProvider');
  }
  return ctx;
}
