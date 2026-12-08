import type { Cari, CollectionPromise, Transaction } from '../types';
import { addDaysISO, formatDateISO, parseDateISO } from './dateUtils';
import { roundMoney } from './invoiceMath';

export type CollectionBucket = 'overdue' | 'today' | 'week';
export type CollectionRow = {
  cari: Cari;
  promise: CollectionPromise;
  remaining: number;
  bucket: CollectionBucket;
  daysOverdue: number;
};

export function collectionPromiseId(promise: CollectionPromise) {
  return promise.trackingId || promise.revision;
}

function validDate(value: string): boolean {
  const date = parseDateISO(value);
  return Number.isFinite(date.getTime()) && formatDateISO(date) === value;
}

function utcDay(iso: string) {
  return new Date(iso + 'T00:00:00Z').getTime() / 86_400_000;
}

/** A receipt only counts for the promise it was explicitly linked to. */
export function collectionRemaining(cari: Cari, transactions: readonly Transaction[]): number {
  const promise = cari.collectionPromise;
  if (!promise || !Number.isFinite(promise.amount) || promise.amount <= 0) return 0;
  const key = collectionPromiseId(promise);
  const seen = new Set<string>();
  let paid = 0;
  for (const tx of transactions) {
    if (tx.cariId !== cari.id || tx.type !== 'collection' || !tx.account || !tx.id || seen.has(tx.id)) continue;
    if (tx.id !== promise.receiptId && tx.collectionPromiseId !== key) continue;
    const originalCurrency = tx.currency || cari.currency || 'TRY';
    const amount = originalCurrency === promise.currency ? tx.amount
      : (cari.currency || 'TRY') === promise.currency ? tx.convertedAmount : undefined;
    if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) continue;
    seen.add(tx.id);
    paid += roundMoney(amount);
  }
  return Math.max(0, roundMoney(promise.amount - paid));
}

export function buildCollectionList(cariler: readonly Cari[], transactions: readonly Transaction[], today: string): Record<CollectionBucket, CollectionRow[]> {
  const lists: Record<CollectionBucket, CollectionRow[]> = { overdue: [], today: [], week: [] };
  if (!validDate(today)) return lists;
  const weekend = addDaysISO((7 - parseDateISO(today).getDay()) % 7, today);
  const linkedByCari = new Map<string, Transaction[]>();
  const active = new Map(cariler.filter(c => c.isActive !== false && c.type !== 'supplier' && c.collectionPromise)
    .map(c => [c.id, c.collectionPromise!] as const));
  for (const tx of transactions) {
    const promise = active.get(tx.cariId);
    if (!promise || tx.type !== 'collection' ||
      (tx.id !== promise.receiptId && tx.collectionPromiseId !== collectionPromiseId(promise))) continue;
    const list = linkedByCari.get(tx.cariId);
    if (list) list.push(tx);
    else linkedByCari.set(tx.cariId, [tx]);
  }
  for (const cari of cariler) {
    const promise = active.get(cari.id);
    if (!promise || !validDate(promise.date) || promise.date > weekend) continue;
    const remaining = collectionRemaining(cari, linkedByCari.get(cari.id) ?? []);
    if (remaining <= 0) continue;
    const bucket: CollectionBucket = promise.date < today ? 'overdue' : promise.date === today ? 'today' : 'week';
    lists[bucket].push({ cari, promise, remaining, bucket, daysOverdue: Math.max(0, utcDay(today) - utcDay(promise.date)) });
  }
  for (const list of Object.values(lists)) {
    list.sort((a, b) => a.promise.date.localeCompare(b.promise.date) || a.cari.name.localeCompare(b.cari.name, 'tr') || a.cari.id.localeCompare(b.cari.id));
  }
  return lists;
}

export function collectionTotals(rows: readonly CollectionRow[]): [string, number][] {
  const sums = new Map<string, number>();
  for (const row of rows) sums.set(row.promise.currency, roundMoney((sums.get(row.promise.currency) || 0) + row.remaining));
  return [...sums].sort(([a], [b]) => (a === b ? 0 : a === 'TRY' ? -1 : b === 'TRY' ? 1 : a.localeCompare(b)));
}
