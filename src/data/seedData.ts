import gliteraLogoUrl from '../assets/glitera-logo.png';
import {
  PartyAccount,
  PurchaseOrder,
  TileCatalogOption,
} from '../types/orders';

export function getLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getOffsetLocalIsoDate(dayOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  return getLocalIsoDate(d);
}

export const GLITERA_LOGO_URL = gliteraLogoUrl;

export const PURCHASE_COMPANIES: string[] = [];

export const LOADING_PLANTS: string[] = [];

export const PARTY_NAMES: string[] = [];

export const TILE_CATALOG: TileCatalogOption[] = [];

export const INITIAL_ORDERS: PurchaseOrder[] = [];

export const INITIAL_ACCOUNTS: PartyAccount[] = [];
