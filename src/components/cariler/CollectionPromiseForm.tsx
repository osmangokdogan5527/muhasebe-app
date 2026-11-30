import React, { useState } from 'react';
import { Cari, Transaction } from '../../types';
import { changeCollectionPromise } from '../../firebase';
import { getTodayISO } from '../../utils/dateUtils';
import { logError } from '../../utils/errorLogger';

export function CollectionPromiseForm({ cari, transactions }: { cari: Cari; transactions: Transaction[] }) {
  const record = cari.collectionPromise;
  return <React.Fragment key={record?.revision || 'empty'}><PromiseEditor cari={cari} transactions={transactions} /></React.Fragment>;
}

function PromiseEditor({ cari, transactions }: { cari: Cari; transactions: Transaction[] }) {
  const record = cari.collectionPromise;
  const [enabled, setEnabled] = useState(!!record);
  const [date, setDate] = useState(record?.date || getTodayISO());
  const [amount, setAmount] = useState(record ? String(record.amount) : '');
  const [remind, setRemind] = useState(record?.remind || false);
  const [receipt, setReceipt] = useState(record?.receiptId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const currency = record?.currency || cari.currency || 'TRY';
  const inputClass = 'w-full rounded border bg-[#111] p-2';
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await changeCollectionPromise(cari.id, record?.revision, enabled ? {
        revision: crypto.randomUUID(), date, amount: Number(amount), currency,
        remind, notified: !!record?.notified && record.date === date,
        ...(receipt ? { receiptId: receipt } : {})
      } : null);
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), 'CollectionPromiseForm.save');
      setError('Kaydedilemedi. Bağlantıyı ve güncel kaydı kontrol edin.');
    } finally { setBusy(false); }
  }
  return <form onSubmit={save} className="rounded-xl border border-slate-700 p-4 space-y-3 text-sm">
    <label className="flex items-center gap-2 font-bold"><input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />Tahsilat sözü takibi</label>
    {enabled && <>
      <label className="block">Söz tarihi<input className={inputClass} type="date" required value={date} onChange={e => setDate(e.target.value)} /></label>
      <label className="block">Söz verilen tutar ({currency})<input className={inputClass} type="number" step=".01" min=".01" required value={amount} onChange={e => setAmount(e.target.value)} /></label>
      <label className="block">Eşleşen tahsilat<select className={inputClass} value={receipt} onChange={e => setReceipt(e.target.value)}>
        <option value="">Tahsilat bekleniyor</option>
        {transactions.filter(t => t.cariId === cari.id && t.type === 'collection' && t.account !== '').map(t =>
          <option key={t.id} value={t.id}>{t.date} · {t.amount} {t.currency || 'TRY'} · {t.invoiceNo || t.description || 'Tahsilat'}</option>)}
      </select></label>
      <label className="flex gap-2"><input type="checkbox" disabled={!!receipt} checked={remind} onChange={e => setRemind(e.target.checked)} />Söz tarihinde ana ekranda bir kez hatırlat</label>
    </>}
    {(enabled || record) && <button disabled={busy} className="rounded bg-teal-700 px-3 py-2 text-white">{enabled ? 'Sözü kaydet' : 'Takibi kapat ve sözü kaldır'}</button>}
    {error && <p role="alert">{error}</p>}
  </form>;
}
