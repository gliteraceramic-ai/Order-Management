/**
 * Security Rules Specification Verification Suite for Glitera Ceramic OMS.
 * Verifies the 12 adversarial "Dirty Dozen" payloads against firestore.rules
 * when executed with @firebase/rules-unit-testing against the Firestore emulator.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of purchase order',
    operation: 'get',
    path: '/purchaseOrders/PO-84920',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unauthorized email attempting read',
    operation: 'get',
    path: '/purchaseOrders/PO-84920',
    auth: { uid: 'other-1', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Email spoofing with email_verified = false',
    operation: 'create',
    path: '/purchaseOrders/PO-84999',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: false },
    payload: { poNumber: 'PO-84999', ownerId: 'op-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing with mismatched ownerId',
    operation: 'create',
    path: '/purchaseOrders/PO-84999',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { poNumber: 'PO-84999', ownerId: 'someone-else' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection on create',
    operation: 'create',
    path: '/purchaseOrders/PO-84999',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { poNumber: 'PO-84999', ownerId: 'op-1', isVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path variable ID poisoning',
    operation: 'create',
    path: `/purchaseOrders/${'A'.repeat(150)}`,
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { poNumber: 'PO-84999', ownerId: 'op-1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized accountName string exceeding 120 chars',
    operation: 'create',
    path: '/purchaseOrders/PO-84999',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { poNumber: 'PO-84999', ownerId: 'op-1', accountName: 'X'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Value poisoning with invalid stage enum',
    operation: 'update',
    path: '/purchaseOrders/PO-84920',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { stage: 'InvalidStage' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Immutable poNumber and ownerId modification on update',
    operation: 'update',
    path: '/purchaseOrders/PO-84920',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { poNumber: 'PO-00001', ownerId: 'op-2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Forged client timestamp instead of serverTimestamp',
    operation: 'create',
    path: '/purchaseOrders/PO-84999',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { poNumber: 'PO-84999', ownerId: 'op-1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state violation modifying Dispatched order',
    operation: 'update',
    path: '/purchaseOrders/PO-84916',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { stage: 'Ready to pick' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned line item write under non-existent order',
    operation: 'create',
    path: '/purchaseOrders/PO-99999/lineItems/li-orphan',
    auth: { uid: 'op-1', email: 'gliteraceramic@gmail.com', email_verified: true },
    payload: { orderId: 'PO-99999', ownerId: 'op-1' },
    expected: 'PERMISSION_DENIED',
  },
];
