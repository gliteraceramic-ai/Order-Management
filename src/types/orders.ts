export type AppView =
  | 'dashboard'
  | 'orders'
  | 'fulfillment'
  | 'create-po'
  | 'party'
  | 'masters';

export type OrderStage =
  | 'Pending approval'
  | 'Order received'
  | 'Order placed'
  | 'In production'
  | 'Ready to pick'
  | 'In picking wave'
  | 'Packing'
  | 'Credit hold'
  | 'Lot short-ship'
  | 'Dispatched';

export type StageFilterKey =
  | 'all'
  | 'order-received'
  | 'order-placed'
  | 'in-production'
  | 'ready'
  | 'packing'
  | 'exception'
  | 'dispatched';

export type TempClass = '2–8°C Cold' | 'Ambient' | 'Ceramic Pallet';

export type CurrencyCode = 'USD' | 'INR';

export interface OrderLineItem {
  id: string;
  name: string;
  sku: string;
  lot: string;
  expiryOrBatch: string;
  allocatedQty: number;
  requestedQty: number;
  unitPrice: number;
  status: 'Allocated' | 'Short-ship' | 'Pending';
  subtotal: number;
}

export interface FulfillmentEvent {
  id: string;
  title: string;
  detail: string;
  status: 'completed' | 'active' | 'warning';
}

export interface ShipToInfo {
  facility: string;
  address: string;
  contact: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  purchaseCompany: string;
  accountName: string;
  location: string;
  terms: string;
  creditStatus: string;
  tempClass: TempClass;
  tempSpecTitle: string;
  tempSpecDetail: string;
  cases: number;
  unitLabel: 'cases' | 'boxes';
  stage: OrderStage;
  carrierWindow: string;
  cutoffDisplay: string;
  cutoffUrgent?: boolean;
  carrierName: string;
  dockInfo: string;
  currency: CurrencyCode;
  totalAmount: number;
  orderDate: string;
  estimatedDispatchDate: string;
  vaultSource: string;
  shipTo: ShipToInfo;
  lineItems: OrderLineItem[];
  timeline: FulfillmentEvent[];
  exceptionSummary?: string;
  waveCode?: string;
  lastModifiedAt?: number;
}

export interface PartyAccount {
  id: string;
  name: string;
  city: string;
  state?: string;
  gst?: string;
  segment: 'Ceramic Wholesale' | 'Clinical & Cold-Chain' | 'Export Partner';
  terms: string;
  creditLimit: number;
  creditUsed: number;
  currency: CurrencyCode;
  status: 'Active' | 'Credit hold';
  primaryContact: string;
  phone: string;
  activeOrdersCount: number;
}

export interface TileCatalogOption {
  size: string;
  label: string;
  sku: string;
  defaultPrice: number;
}

export interface UserSession {
  email: string;
  name: string;
  initials: string;
  role: string;
  rememberDevice: boolean;
}
