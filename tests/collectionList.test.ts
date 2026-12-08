import assert from 'node:assert/strict';
import test from 'node:test';
import type { Cari, Transaction } from '../src/types';
import { buildCollectionList, collectionRemaining, collectionTotals } from '../src/utils/collectionList';

const today = '2026-12-08';
const cari = (id: string, date: string, currency: NonNullable<Cari['currency']> = 'TRY'): Cari => ({
  id, name: id, code: id, type: 'customer', phone: '', email: '', address: '', currency,
  balance: 12500, openingBalance: 0, createdAt: today,
  collectionPromise: { date, currency, amount: 5000, revision: 'rev-' + id, remind: false, notified: false },
});
const receipt = (id: string, cariId: string, amount: number, collectionPromiseId?: string): Transaction => ({
  id, cariId, cariName: cariId, amount, currency: 'TRY', description: 'Deneme tahsilatı',
  collectionPromiseId, type: 'collection', account: 'cash', date: today, createdAt: today,
});

test('oldest overdue first; today and rest of calendar week are disjoint', () => {
  const customers = [
    cari('bugün', today), cari('yakın', '2026-12-07'), cari('pazar', '2026-12-13'),
    cari('eski', '2026-12-05'), cari('sonraki-hafta', '2026-12-14'),
    cari('bozuk', '2026-11-31'), { ...cari('pasif', today), isActive: false },
    { ...cari('tedarikçi', today), type: 'supplier' as const },
  ];
  const result = buildCollectionList(customers, [], today);
  assert.deepEqual(result.overdue.map(r => [r.cari.id, r.daysOverdue]), [['eski', 3], ['yakın', 1]]);
  assert.deepEqual(result.today.map(r => r.cari.id), ['bugün']);
  assert.deepEqual(result.week.map(r => r.cari.id), ['pazar']);
  assert.deepEqual(buildCollectionList(customers, [], '2026-12-13').week, []);
});

test('partial receipts stay linked after editing the due date; settled or removed payments are reflected', () => {
  const customer = cari('bir', today);
  const payment1 = receipt('t1', 'bir', 2000, 'rev-bir');
  assert.equal(collectionRemaining(customer, [payment1, receipt('unlinked', 'bir', 99)]), 3000);
  const edited: Cari = { ...customer, collectionPromise: { ...customer.collectionPromise!, date: '2026-12-09', revision: 'revision-2', trackingId: 'rev-bir' } };
  const payment2 = receipt('t2', 'bir', 3000, 'rev-bir');
  assert.equal(collectionRemaining(edited, [payment1]), 3000);
  assert.equal(collectionRemaining(edited, [payment1, payment1, payment2]), 0);
  assert.deepEqual(buildCollectionList([edited], [payment1, payment2], today).week, []);
  assert.equal(buildCollectionList([edited], [payment2], today).week[0].remaining, 2000);
});

test('legacy matched receipt is counted once; unrelated, foreign-customer and noncash adjustments are excluded', () => {
  const a = cari('a', today);
  a.collectionPromise!.receiptId = 'manual';
  const entries = [
    receipt('manual', 'a', 100, 'rev-a'), receipt('wrong-cari', 'b', 300, 'rev-a'),
    { ...receipt('discount', 'a', 50, 'rev-a'), account: '' as const },
    { ...receipt('refund', 'a', 50, 'rev-a'), type: 'payment' as const },
    { ...receipt('foreign', 'a', 10, 'rev-a'), currency: 'USD' as const, convertedAmount: 300 },
  ];
  assert.equal(collectionRemaining(a, entries), 4600);
  const fakeConversion = { ...entries[4], convertedAmount: undefined };
  assert.equal(collectionRemaining(a, [fakeConversion]), 5000);
});

test('TRY, USD and EUR remaining amounts are never combined', () => {
  const rows = buildCollectionList([cari('a', today), cari('b', today, 'USD'), cari('c', today, 'EUR')], [], today).today;
  assert.deepEqual(collectionTotals(rows), [['TRY', 5000], ['EUR', 5000], ['USD', 5000]]);
});
