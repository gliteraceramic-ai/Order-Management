# Glitera Ceramic Firestore Security Specification

## 1. Data Invariants
1. **Exclusive Verified Operator**: Only an authenticated user with verified email `gliteraceramic@gmail.com` (`request.auth.token.email == 'gliteraceramic@gmail.com' && request.auth.token.email_verified == true`) may read or write any document.
2. **Strict Ownership**: Every document in `purchaseOrders`, `parties`, `purchaseCompanies`, `loadingPlants`, `tileSizes`, and `workspaceMeta` MUST carry `ownerId == request.auth.uid`, which is immutable on update.
3. **Subcollection Master Gate**: Every `lineItems` and `timeline` document under `purchaseOrders/{orderId}` MUST verify parent existence and parent `ownerId == request.auth.uid` (and `existsAfter`/`getAfter` on atomic batch creation).
4. **PII Isolation**: Party contact names and phone numbers in `/parties/{partyId}` are strictly restricted on `get` and `list` to the verified owner (`isAuthorizedOperator() && ownerId == request.auth.uid`).
5. **Terminal State Lock**: Once a `PurchaseOrder` reaches `stage == 'Dispatched'`, no further updates to that purchase order are permitted.
6. **Temporal Integrity**: `createdAt == request.time` on create; `createdAt == existing().createdAt` and `updatedAt == request.time` on update.
7. **Strict Schema & Bounds**: Every collection uses a dedicated `isValid[Entity]` helper with exact `hasAll` + `hasOnly` key lists, `.size()` checks on every string, non-negative bounds on numbers, and `isValidId()` on all document ID path variables.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Email Spoof (Unverified)**: `email: 'gliteraceramic@gmail.com', email_verified: false` reading `/parties/{partyId}`.
2. **Unauthorized User**: Verified `other@example.com` attempting `list` on `/purchaseOrders` or `/parties`.
3. **Shadow Field Injection (Party)**: Creating `/parties/acc-1` with extra ghost key `isAdmin: true`.
4. **Shadow Field Injection (Master)**: Creating `/loadingPlants/plt-1` with extra ghost key `bypass: true`.
5. **Identity Spoofing**: Creating `/purchaseCompanies/cmp-1` with `ownerId: 'other-uid'`.
6. **Owner Tampering on Update**: Updating `/parties/acc-1` to mutate `ownerId`.
7. **Timestamp Forgery on Create**: Creating `/tileSizes/tile-1` with client `createdAt` instead of `request.time`.
8. **CreatedAt Tampering on Update**: Updating `/loadingPlants/plt-1` with modified `createdAt`.
9. **ID Poisoning**: Creating `/purchaseCompanies/invalid$id..` or >128 char doc ID.
10. **Value Poisoning / Oversized String**: Updating `/purchaseCompanies/cmp-1` with 200-char `name` (exceeds `maxLength: 140`).
11. **Negative Price Injection**: Creating `/tileSizes/tile-1` with `defaultPrice: -100`.
12. **Terminal State Violation**: Updating a `Dispatched` purchase order's `stage` back to `Ready to pick`.
