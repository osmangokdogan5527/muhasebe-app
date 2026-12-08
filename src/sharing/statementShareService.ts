import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  where,
  writeBatch,
  Firestore,
} from 'firebase/firestore';
import { compareTransactions, transactionBalanceEffect, transactionTypeLabel } from '../utils/cariLedger';
import { roundMoney } from '../utils/invoiceMath';
import { statementYear } from '../utils/dateUtils';
import type { Cari, Transaction } from '../types';
import { logError } from '../utils/errorLogger';

export interface PublicStatementRow {
  date: string;
  document: string;
  type: string;
  amount: number;
  collection: boolean;
  description?: string;
  debit?: number;
  credit?: number;
  balanceAfter?: number;
}

export interface PublicStatementData {
  token: string;
  tenantId: string;
  cariId: string;
  customerName: string;
  currency: string;
  balance: number;
  rows: PublicStatementRow[];
  updatedAt: string;
}

export const PUBLIC_STATEMENTS_COLL = 'publicStatements';
export const STATEMENT_SHARES_COLL = 'statementShares';
const MAX_PUBLIC_STATEMENT_ROWS = 1000;

const TX_LABELS: Record<string, string> = {
  sale: 'Satış',
  purchase: 'Alış',
  collection: 'Tahsilat',
  payment: 'Ödeme',
  sale_return: 'Satış iadesi',
  purchase_return: 'Alış iadesi',
};

export function isValidShareToken(token: unknown): token is string {
  return typeof token === 'string' && /^[a-f0-9]{64}$/.test(token);
}

export function generateShareToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildPublicStatementRows(transactions: Transaction[], currentBalance: number): PublicStatementRow[] {
  const rows: PublicStatementRow[] = [];
  const { start, end } = statementYear();
  const ordered = transactions.filter(t => t && t.date >= start && Object.hasOwn(TX_LABELS, t.type))
    .sort(compareTransactions).reverse();
  let balance = roundMoney(currentBalance);
  for (const t of ordered) {
    const effect = roundMoney(transactionBalanceEffect(t));
    const after = balance;
    balance = roundMoney(balance - effect);
    if (t.date > end) continue;
    const label = transactionTypeLabel(t);
    rows.push({
      date: t.date, document: (t.invoiceNo || '').slice(0, 100), type: label,
      amount: Math.abs(effect), collection: label.endsWith('Tahsilat'),
      description: (t.description || t.items?.map(item => item.stockName).filter(Boolean).join(', ') || '').slice(0, 160),
      debit: Math.max(0, effect), credit: Math.max(0, -effect), balanceAfter: after,
    });
    if (rows.length === MAX_PUBLIC_STATEMENT_ROWS) break;
  }
  return rows;
}

export function buildPublicStatementPayload(
  token: string,
  tenantId: string,
  cari: Cari,
  transactions: Transaction[],
): PublicStatementData {
  const customerName = (String(cari.name || '').trim() || 'Müşteri').slice(0, 200);
  const currency = (String(cari.currency || 'TRY').trim() || 'TRY').slice(0, 10);
  const rawBalance = Number(cari.balance);
  return {
    token,
    tenantId,
    cariId: String(cari.id),
    customerName,
    currency,
    balance: Number.isFinite(rawBalance) ? rawBalance : 0,
    rows: buildPublicStatementRows(transactions, Number.isFinite(rawBalance) ? rawBalance : 0),
    updatedAt: new Date().toISOString().slice(0, 64),
  };
}

function shareMappingRef(db: Firestore, tenantId: string, cariId: string) {
  return doc(db, 'users', tenantId, STATEMENT_SHARES_COLL, cariId);
}

function publicStatementRef(db: Firestore, token: string) {
  return doc(db, PUBLIC_STATEMENTS_COLL, token);
}

async function fetchCariAndTransactions(db: Firestore, tenantId: string, cariId: string): Promise<{ cari: Cari | null; transactions: Transaction[] }> {
  const cariSnap = await getDoc(doc(db, 'users', tenantId, 'cariler', cariId));
  if (!cariSnap.exists()) {
    return { cari: null, transactions: [] };
  }
  const cari = { id: cariSnap.id, ...cariSnap.data() } as Cari;
  const customerQuery = query(collection(db, 'users', tenantId, 'islemler'), where('cariId', '==', cariId));
  const { start } = statementYear();
  let txSnap;
  try {
    txSnap = await getDocs(query(customerQuery, where('date', '>=', start)));
  } catch (error) {
    // Eski kurulumlarda birleşik indeks henüz hazır olmayabilir.
    if ((error as { code?: string }).code !== 'failed-precondition') throw error;
    txSnap = await getDocs(customerQuery);
  }
  const transactions = txSnap.docs.map((d) => ({ id: d.id, ...d.data() } as Transaction));
  return { cari, transactions };
}

export async function getStatementShareToken(db: Firestore, tenantId: string, cariId: string): Promise<string | null> {
  try {
    const snap = await getDoc(shareMappingRef(db, tenantId, cariId));
    const token = snap.exists() ? snap.data()?.token : null;
    return isValidShareToken(token) ? token : null;
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.getStatementShareToken');
    throw err;
  }
}

async function writeCompatibleStatement(
  payload: PublicStatementData,
  write: (data: PublicStatementData) => Promise<void>,
): Promise<void> {
  try {
    await write(payload);
  } catch (error) {
    if ((error as { code?: string }).code !== 'permission-denied' || !payload.rows.length) throw error;
    // Eski firma kuralları yalnızca 2.2.0 satır alanlarına izin verir.
    const rows = payload.rows.map(({ date, document, type, amount, collection }) => ({
      date, document, type, amount, collection,
    }));
    await write({ ...payload, rows });
  }
}

export async function issueStatementShare(db: Firestore, tenantId: string, cariId: string): Promise<string> {
  try {
    const ledger = await fetchCariAndTransactions(db, tenantId, cariId);
    if (!ledger.cari) throw new Error('Cari hesap bulunamadı.');
    const newToken = generateShareToken();
    const payload = buildPublicStatementPayload(newToken, tenantId, ledger.cari, ledger.transactions);
    const mapping = shareMappingRef(db, tenantId, cariId);
    await writeCompatibleStatement(payload, data => runTransaction(db, async tx => {
      const current = await tx.get(mapping);
      const previous = current.data()?.token;
      if (isValidShareToken(previous)) tx.delete(publicStatementRef(db, previous));
      tx.set(publicStatementRef(db, newToken), data);
      tx.set(mapping, { cariId, token: newToken, updatedAt: payload.updatedAt });
    }));
    return newToken;
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.issueStatementShare');
    throw err;
  }
}

export async function revokeStatementShare(db: Firestore, tenantId: string, cariId: string): Promise<void> {
  try {
    const mappingRef = shareMappingRef(db, tenantId, cariId);
    await runTransaction(db, async tx => {
      const snapshot = await tx.get(mappingRef);
      const token = snapshot.data()?.token;
      if (isValidShareToken(token)) tx.delete(publicStatementRef(db, token));
      if (snapshot.exists()) tx.delete(mappingRef);
    });
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.revokeStatementShare');
    throw err;
  }
}

export async function syncSharedStatementIfActive(db: Firestore, tenantId: string | null, cariId: string | undefined): Promise<void> {
  if (!tenantId || !cariId || !cariId.trim()) return;
  const trimmedCariId = cariId.trim();
  try {
    const mappingRef = shareMappingRef(db, tenantId, trimmedCariId);
    const shareSnap = await getDoc(mappingRef);
    if (!shareSnap.exists()) return;
    const token = shareSnap.data()?.token;
    if (!isValidShareToken(token)) return;

    const { cari, transactions } = await fetchCariAndTransactions(db, tenantId, trimmedCariId);
    const update = (data: PublicStatementData | null) => runTransaction(db, async tx => {
      const active = await tx.get(mappingRef);
      if (active.data()?.token !== token) return;
      if (data) {
        tx.set(publicStatementRef(db, token), data);
      } else {
        tx.delete(publicStatementRef(db, token));
        tx.delete(mappingRef);
      }
    });
    if (cari) await writeCompatibleStatement(buildPublicStatementPayload(token, tenantId, cari, transactions), update);
    else await update(null);
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.syncSharedStatementIfActive');
  }
}

export async function revokeAllSharedStatements(db: Firestore, tenantId: string | null): Promise<void> {
  if (!tenantId) return;
  try {
    const snap = await getDocs(collection(db, 'users', tenantId, STATEMENT_SHARES_COLL));
    if (snap.empty) return;
    let batch = writeBatch(db);
    let count = 0;
    for (const shareDoc of snap.docs) {
      const token = shareDoc.data()?.token;
      if (isValidShareToken(token)) {
        batch.delete(publicStatementRef(db, token));
        count++;
      }
      batch.delete(shareDoc.ref);
      count++;
      if (count >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        count = 0;
      }
    }
    if (count > 0) {
      await batch.commit();
    }
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.revokeAllSharedStatements');
  }
}

export async function resyncAllSharedStatements(db: Firestore, tenantId: string | null): Promise<void> {
  if (!tenantId) return;
  try {
    const snap = await getDocs(collection(db, 'users', tenantId, STATEMENT_SHARES_COLL));
    for (const shareDoc of snap.docs) {
      await syncSharedStatementIfActive(db, tenantId, shareDoc.id);
    }
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.resyncAllSharedStatements');
  }
}

export function subscribePublicStatement(
  db: Firestore,
  token: string,
  onData: (data: PublicStatementData | null) => void,
  onError: (err: unknown) => void,
): () => void {
  if (!isValidShareToken(token)) {
    onData(null);
    return () => {};
  }
  let confirmedFromServer = false;
  return onSnapshot(
    publicStatementRef(db, token),
    { includeMetadataChanges: true },
    (snap) => {
      const fromCache = snap.metadata.fromCache;
      if (!fromCache) {
        confirmedFromServer = true;
      }
      if (!snap.exists()) {
        if (!fromCache || confirmedFromServer) {
          onData(null);
        }
        return;
      }
      if (fromCache && !confirmedFromServer) {
        return;
      }
      onData(snap.data() as PublicStatementData);
    },
    (err) => {
      logError(err instanceof Error ? err : new Error(String(err)), 'statementShareService.subscribePublicStatement');
      onError(err);
    },
  );
}
