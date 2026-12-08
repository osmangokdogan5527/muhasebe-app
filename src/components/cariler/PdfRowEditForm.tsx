import React, { useState } from 'react';
import { makePdfManualRow, type PdfBalanceRow, type PdfManualFields } from '../../utils/pdfBalanceTable';

export type EditingPdfRow = Pick<PdfBalanceRow, 'id' | 'page'> & {
  name?: string;
  sourceBalance?: string;
  row?: PdfBalanceRow;
};
export function PdfRowEditForm({ edit, onApply, onCancel }: {
  edit: EditingPdfRow;
  onApply: (row: PdfBalanceRow) => void;
  onCancel: () => void;
}) {
  const [fields, setFields] = useState<PdfManualFields>(() => ({
    name: edit.row?.name || edit.name || '',
    amount: edit.row ? new Intl.NumberFormat('tr-TR', {useGrouping:false, maximumFractionDigits:2}).format(Math.abs(edit.row.openingBalance)) : '',
    direction: edit.row ? (edit.row.openingBalance < 0 ? 'credit' : 'debit') : '',
    currency: edit.row?.currency || '',
  }));
  const [invalid, setInvalid] = useState(false);
  const change = (key: keyof PdfManualFields, value: string) => {setFields(old => ({...old, [key]:value}));setInvalid(false);};
  const fieldClass = 'mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-2 text-slate-900';
  return (
    <form aria-label="PDF satırını düzelt" className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50 p-3 text-sm" onSubmit={event => {
      event.preventDefault();
      const row = makePdfManualRow(edit, fields);
      if (!row) {setInvalid(true);return;}
      onApply(row);
    }}>
      <h3 className="font-bold text-slate-900">PDF satırını düzelt · Sayfa {edit.page}</h3>
      {edit.sourceBalance && <p className="break-words text-xs text-slate-700">Belgeden okunan: {edit.sourceBalance}</p>}
      <div className="grid grid-cols-2 gap-2">
        <label className="col-span-2">Cari adı<input required autoFocus maxLength={160} className={fieldClass} value={fields.name} onChange={e=>change('name',e.currentTarget.value)} /></label>
        <label>Bakiye tutarı<input required maxLength={30} inputMode="decimal" className={fieldClass} value={fields.amount} placeholder="0,00" onChange={e=>change('amount',e.currentTarget.value)} /></label>
        <label>Para birimi<select required className={fieldClass} value={fields.currency} onChange={e=>change('currency',e.currentTarget.value)}>
          <option value="">Seç</option><option value="TRY">TL (TRY)</option><option value="USD">Dolar (USD)</option><option value="EUR">Euro (EUR)</option>
        </select></label>
        <label className="col-span-2">Bakiye yönü<select required className={fieldClass} value={fields.direction} onChange={e=>change('direction',e.currentTarget.value)}>
          <option value="">Seç</option><option value="debit">B: Müşteri bize borçlu</option><option value="credit">A: Biz müşteriye borçluyuz</option>
        </select></label>
      </div>
      {invalid && <p role="alert" className="text-rose-800">Cari adını ve tutarı kontrol et. Tutara eksi işareti veya para birimi yazma; bunları ayrı seç.</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5">Düzeltmeyi iptal et</button>
        <button type="submit" className="rounded-lg bg-indigo-700 px-3 py-1.5 font-semibold text-white">Önizlemeye uygula</button>
      </div>
    </form>
  );
}
