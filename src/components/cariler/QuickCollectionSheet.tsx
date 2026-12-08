import React, { useRef, useState } from 'react';
import { BankAccount, Cari } from '../../types';
import { createTransaction } from '../../firebase';
import { getTodayISO } from '../../utils/dateUtils';
import { logError } from '../../utils/errorLogger';
import { CashKind, TYPE_OF_KIND, accountDisplayName, selectableAccounts, roundMoney } from '../../utils/cashAccounts';
import { KasaModal, fieldInput, primaryBtn, formatMoney } from '../kasa/kasaUi';
import { MASKED_AMOUNT } from './useBalancePrivacy';

const methods: { kind: CashKind; label: string }[] = [
  { kind: 'cash', label: 'Nakit' }, { kind: 'bank', label: 'Banka' }, { kind: 'pos', label: 'POS' },
];

export function QuickCollectionSheet({ cari, balance, hidden, accounts, onClose, onSaved, initialAmount, promiseLink }: {
  cari: Cari; balance: number; hidden: boolean; accounts: BankAccount[]; onClose: () => void; onSaved: () => void;
  initialAmount?: number; promiseLink?: { id: string; revision: string };
}) {
  const [method, setMethod] = useState<CashKind>('cash');
  const [accountId, setAccountId] = useState('');
  const [input, setInput] = useState(() => initialAmount === undefined ? '' : String(initialAmount));
  const [date, setDate] = useState(getTodayISO);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const currency = cari.currency || 'TRY';
  const options = selectableAccounts(accounts, TYPE_OF_KIND[method]).filter(a => a.currency === currency);
  const account = options.find(a => a.id === accountId) || options[0];
  const amount = Number(input);
  const remaining = roundMoney(balance - amount);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || !account || !date || !Number.isFinite(amount) || amount <= 0) return;
    lock.current = true;
    setSaving(true);
    setError('');
    try {
      if (promiseLink && navigator.onLine === false) {
        setError('Tahsilatı ödeme sözüne bağlamak için internet bağlantısı gerekir.');
        return;
      }
      await createTransaction({
        type: 'collection', cariId: cari.id, cariName: cari.name, date, amount, currency,
        convertedAmount: amount, exchangeRate: 1, account: method, bankAccountId: account.id,
        invoiceNo: invoiceNo.trim(), description: note.trim() || 'Tahsilat', createdAt: new Date().toISOString(),
      }, [], promiseLink);
      onSaved();
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), 'QuickCollectionSheet.save');
      setError(err instanceof Error && err.message.startsWith('Tahsilat sözü değişti')
        ? err.message : 'Tahsilat kaydedilemedi. Bağlantınızı kontrol edin.');
    } finally {
      lock.current = false;
      setSaving(false);
    }
  }
  return <KasaModal id="quick-collection" title="Tahsilat al" subtitle={cari.name + ' · ' + cari.code} onClose={() => { if (!saving) onClose(); }}>
    <form className="space-y-4 text-sm" onSubmit={save}>
      <label className="block">Tahsilat tutarı ({currency})
        <input className={fieldInput} type="number" inputMode="decimal" step=".01" min=".01" required value={input} onChange={e => setInput(e.target.value)} />
      </label>
      <fieldset><legend>Ödeme yöntemi</legend><div className="flex gap-2 mt-1">
        {methods.map(m => <button key={m.kind} type="button" aria-pressed={m.kind === method}
          className={'rounded-lg px-3 py-2 border ' + (method === m.kind ? 'bg-teal-600 text-white' : '')}
          onClick={() => { setMethod(m.kind); setAccountId(''); }}>{m.label}</button>)}
      </div></fieldset>
      <label className="block">Hesap<select className={fieldInput} value={account?.id || ''} onChange={e => setAccountId(e.target.value)}>
        {!account && <option>{currency} cinsinden aktif hesap yok</option>}
        {options.map(a => <option value={a.id} key={a.id}>{accountDisplayName(a)} ({currency})</option>)}
      </select></label>
      <details><summary className="cursor-pointer">Diğer bilgiler</summary><div className="grid gap-2 mt-2">
        <label>Tarih<input type="date" className={fieldInput} required value={date} onChange={e => setDate(e.target.value)} /></label>
        <label>Dekont / evrak no<input className={fieldInput} value={invoiceNo} onChange={e => setInvoiceNo(e.target.value)} /></label>
        <label>Not<input className={fieldInput} value={note} onChange={e => setNote(e.target.value)} /></label>
      </div></details>
      <p aria-live="polite">Tahsilattan sonra {hidden ? 'kalan' : remaining < 0 ? 'müşterinin alacağı' : 'kalan borç'} <strong>{hidden ? MASKED_AMOUNT : formatMoney(Math.abs(remaining), currency)}</strong></p>
      {error && <p role="alert">{error}</p>}
      <button className={primaryBtn + ' w-full'} disabled={saving || !account || !(amount > 0)}>{saving ? 'Kaydediliyor…' : 'Tahsilatı kaydet'}</button>
    </form>
  </KasaModal>;
}
