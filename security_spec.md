# Storm Ön Muhasebe - Firestore Security Specification (Phase 0)

## 1. Data Invariants

1. **Tenant Isolation (`/users/{tenantId}/...`)**: No authenticated or unauthenticated user may read or write any document under `/users/{tenantId}/...` unless `request.auth.token.email == (tenantId + '@storm.com')` and the firm is active (`tenantActive(tenantId)`), or the caller is the founder (`isFounder()`).
2. **Public Statement Isolation (`/publicStatements/{token}`)**:
   - Customers access their live statement without a PIN via a 256-bit cryptographically random capability token (`^[a-f0-9]{64}$`).
   - `list` queries on `/publicStatements` are **strictly forbidden** (`allow list: if false;`) to prevent token enumeration or scraping.
   - Only sanitized public fields (`token`, `tenantId`, `cariId`, `customerName`, `currency`, `balance`, `rows`, `updatedAt`) are stored; customer PII (`phone`, `email`, `address`, `notes`) and internal firm records (`/users/{tenantId}/cariler`, `/users/{tenantId}/islemler`) are never exposed publicly.
   - Only the owning active tenant (or founder) may create, update, or delete `/publicStatements/{token}`, and `tenantId` and `cariId` are immutable once created.
   - Deleting `/publicStatements/{token}` (or freezing the tenant in `/firmalar/{tenantId}`) revokes access immediately.
3. **Private Share Index (`/users/{tenantId}/statementShares/{cariId}`)**:
   - Maps `cariId -> token` solely inside the tenant's private namespace, readable and writable only by that active tenant (or founder).
4. **Firm Registry (`/firmalar/{tenantId}`)**:
   - A tenant may read its own record and create/update it only without altering `status` from `'active'` or escalating privileges.

## 2. "Dirty Dozen" Adversarial Payloads (Must Return `PERMISSION_DENIED`)

1. **Public Collection Scrape (`list`)**: Unauthenticated `getDocs(collection(db, 'publicStatements'))` -> denied (`allow list: if false`).
2. **Short/Malformed Token `get`**: `getDoc(doc(db, 'publicStatements', 'short-token'))` -> denied (`isValidShareToken` fails).
3. **Direct Tenant Ledger Read (`cariler`)**: Unauthenticated `getDoc(doc(db, 'users/firma1/cariler/c1'))` -> denied (`isTenant` fails).
4. **Direct Tenant Transactions Read (`islemler`)**: Unauthenticated `getDocs(collection(db, 'users/firma1/islemler'))` -> denied (`isTenant` fails).
5. **Cross-Tenant Public Statement Create**: Tenant `firma2@storm.com` attempts `setDoc(doc(db, 'publicStatements', validToken), { tenantId: 'firma1', ... })` -> denied (`isTenant(incoming().tenantId)` fails).
6. **Shadow Field Injection on Public Statement**: Tenant `firma1` creates `/publicStatements/{token}` with an extra ghost field `{ ..., isAdmin: true }` or `{ ..., phone: '0555' }` -> denied (`keys().hasOnly(...)` fails).
7. **Token Mismatch Poisoning**: Tenant `firma1` creates `/publicStatements/{tokenA}` with `{ token: tokenB, ... }` -> denied (`data.token == token` fails).
8. **Cross-Tenant Statement Hijack (`update`)**: Tenant `firma2` attempts to update `/publicStatements/{tokenOwnedByFirma1}` -> denied (`isTenant(existing().tenantId)` fails).
9. **Immutable `cariId`/`tenantId` Swap on `update`**: Tenant `firma1` attempts to update `/publicStatements/{token}` changing `cariId` or `tenantId` -> denied.
10. **Unbounded Array / Payload Exhaustion**: Tenant `firma1` writes `rows` with `> 1000` items or a `customerName` > 200 chars -> denied (`rows.size() <= 1000`, `customerName.size() <= 200`).
11. **Frozen Firm Access**: Tenant `firma1` with `/firmalar/firma1.status == 'frozen'` attempts to create/update `/publicStatements/{token}` or customer attempts `get` on its statement -> denied (`tenantActive` fails).
12. **Cross-Tenant Statement Revoke (`delete`)**: Tenant `firma2` attempts to delete `/publicStatements/{tokenOwnedByFirma1}` -> denied (`isTenant(existing().tenantId)` fails).
