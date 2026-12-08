import React, { useEffect, useMemo, useState } from 'react';
import { CalendarClock } from 'lucide-react';
import type { BankAccount, Cari, Transaction } from '../../types';
import { buildCollectionList, collectionPromiseId, collectionTotals, type CollectionBucket, type CollectionRow } from '../../utils/collectionList';
import { getTodayISO } from '../../utils/dateUtils';
import { KasaModal, formatMoney, ghostBtn, primaryBtn } from '../kasa/kasaUi';
import { MASKED_AMOUNT, useBalancePrivacy } from '../cariler/useBalancePrivacy';
import { QuickCollectionSheet } from '../cariler/QuickCollectionSheet';

const buckets: { id: CollectionBucket; label: string; empty: string }[] = [
  { id: 'overdue', label: 'Gecikenler', empty: 'Gecikmiş ödeme sözü yok.' },
  { id: 'today', label: 'Bugün', empty: 'Bugün beklenen ödeme sözü yok.' },
  { id: 'week', label: 'Bu hafta', empty: 'Haftanın kalan günlerinde ödeme sözü yok.' },
];

type Props = {
  cariler: Cari[];
  transactions: Transaction[];
  accounts: BankAccount[];
  canCollect: boolean;
  onClose: () => void;
  onOpenCari: (id: string) => void;
  onSaved: () => void;
};

export function CollectionList({ cariler, transactions, accounts, canCollect, onClose, onOpenCari, onSaved }: Props) {
  const [today, setToday] = useState(getTodayISO);
  const [selectedBucket, setSelectedBucket] = useState<CollectionBucket | null>(null);
  const [collecting, setCollecting] = useState<CollectionRow | null>(null);
  const { isHidden } = useBalancePrivacy();
  useEffect(() => {
    const timer = window.setInterval(() => setToday(getTodayISO()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const lists = useMemo(() => buildCollectionList(cariler, transactions, today), [cariler, transactions, today]);
  const bucket = selectedBucket ?? (lists.overdue.length ? 'overdue' : lists.today.length ? 'today' : lists.week.length ? 'week' : 'overdue');
  const rows = lists[bucket];
  const totals = collectionTotals(rows);
  const totalsHidden = rows.some(row => isHidden(row.cari.id));

  if (canCollect && collecting) {
    const currentCari = cariler.find(c => c.id === collecting.cari.id);
    if (!currentCari || currentCari.isActive === false) {
      return <KasaModal id="collection-list" title="Tahsilat Listesi" onClose={onClose}>
        <p role="alert">Cari kartı artık aktif değil. Tahsilat kaydedilmedi.</p>
        <button type="button" className={ghostBtn} onClick={() => setCollecting(null)}>Listeye dön</button>
      </KasaModal>;
    }
    return <QuickCollectionSheet
      cari={currentCari} balance={currentCari.balance}
      hidden={isHidden(collecting.cari.id)} accounts={accounts}
      initialAmount={isHidden(collecting.cari.id) ? undefined : collecting.remaining}
      promiseLink={{ id: collectionPromiseId(collecting.promise), revision: collecting.promise.revision }}
      onClose={() => setCollecting(null)}
      onSaved={() => { setCollecting(null); onSaved(); }}
    />;
  }

  return <KasaModal id="collection-list" title="Tahsilat Listesi" subtitle="Mevcut ödeme sözleri" wide icon={<CalendarClock size={20} />} onClose={onClose}>
    <div role="group" aria-label="Söz tarihi" className="grid grid-cols-3 gap-2 mb-3">
      {buckets.map(b => <button type="button" key={b.id} aria-pressed={bucket === b.id}
        className={'min-w-0 rounded-xl border px-2 py-2.5 text-xs font-bold sm:text-sm ' + (bucket === b.id ? 'border-teal-500 bg-teal-500/15 text-teal-200' : 'border-white/10 bg-white/5 text-white/65')}
        onClick={() => setSelectedBucket(b.id)}>
        <span className="block">{b.label}</span><span className="block text-[11px] mt-1 opacity-75">{lists[b.id].length} cari</span>
      </button>)}
    </div>
    <div className="rounded-xl border border-white/10 bg-white/[0.035] px-3 py-2.5 mb-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm" aria-live="polite">
      <span className="text-white/60">Beklenen toplam</span>
      {totalsHidden ? <strong aria-label="Tutarlar gizli">{MASKED_AMOUNT}</strong>
        : totals.length ? totals.map(([currency, sum]) => <strong key={currency} className="text-teal-200 tabular-nums">{formatMoney(sum, currency)}</strong>)
        : <span className="text-white/45">—</span>}
    </div>
    {rows.length === 0 ? <p className="rounded-xl border border-dashed border-white/15 p-5 text-center text-sm text-white/55">{buckets.find(b => b.id === bucket)?.empty}</p>
      : <ul className="space-y-2.5">
        {rows.map(row => {
          const { cari, promise } = row;
          const hidden = isHidden(cari.id);
          const fmt = (amount: number, currency: string) => hidden ? MASKED_AMOUNT : formatMoney(amount, currency);
          const currencyMatches = (cari.currency || 'TRY') === promise.currency;
          const dateLabel = promise.date.split('-').reverse().join('.');
          return <li key={cari.id} className="rounded-xl border border-white/10 bg-white/[0.035] p-3 sm:p-4">
            <div className="flex flex-wrap gap-x-3 gap-y-1 justify-between items-center">
              <h4 className="font-semibold text-sm text-white break-words">{cari.name}</h4>
              <span className={'text-xs font-medium ' + (row.daysOverdue ? 'text-rose-300' : 'text-teal-200')}>
                {row.daysOverdue ? row.daysOverdue + ' gün gecikti' : row.bucket === 'today' ? 'Bugün' : dateLabel}
              </span>
            </div>
            <dl className="grid gap-1.5 grid-cols-2 sm:grid-cols-3 mt-3 text-xs">
              <div><dt className="text-white/55">Söz verilen</dt><dd className="font-medium tabular-nums">{fmt(promise.amount, promise.currency)}</dd></div>
              <div><dt className="text-white/55">Kalan söz</dt><dd className="font-bold text-teal-200 tabular-nums">{fmt(row.remaining, promise.currency)}</dd></div>
              <div><dt className="text-white/55">{hidden ? 'Cari bakiye' : cari.balance < 0 ? 'Cari alacak' : 'Toplam cari borç'}</dt><dd className="font-medium tabular-nums">{fmt(Math.abs(cari.balance), cari.currency || 'TRY')}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-2 mt-3">
              {canCollect && currencyMatches && <button type="button" className={primaryBtn} onClick={() => { setSelectedBucket(bucket); setCollecting(row); }}>Tahsilat gir</button>}
              <button type="button" className={ghostBtn} onClick={() => onOpenCari(cari.id)}>Cariyi aç</button>
            </div>
            {canCollect && !currencyMatches && <p className="mt-2 text-xs text-amber-200">Para birimleri farklı. Tahsilatı cari kartından kontrol edin.</p>}
          </li>;
        })}
      </ul>}
  </KasaModal>;
}
