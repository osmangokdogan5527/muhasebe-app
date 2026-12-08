import React, { useMemo, useRef, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { classifyPdfDuplicates, type PdfBalanceReview } from '../../utils/pdfBalanceTable';
import { importPdfOpeningBalances } from '../../firebase';

export function PdfCariImportModal({ existingNames, onClose, notify }: {
  existingNames: string[];
  onClose: () => void;
  notify: (text: string, kind: 'success' | 'error' | 'info') => void;
}) {
  const [review, setReview] = useState<PdfBalanceReview | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<'reading' | 'saving' | null>(null);
  const [error, setError] = useState('');
  const lock = useRef(false);
  const duplicate = useMemo(() => classifyPdfDuplicates(review?.rows || [], existingNames), [review, existingNames]);
  const selected = review?.rows.filter(row => !duplicate.has(row.id) && !excluded.has(row.id)) || [];
  const busy = phase !== null;

  async function read(file: File) {
    if (lock.current) return;
    lock.current = true;
    setPhase('reading'); setReview(null); setError(''); setExcluded(new Set());
    try {
      const { readPdfBalances } = await import('../../utils/readPdfBalances');
      setReview(await readPdfBalances(file));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF okunamadı.');
    } finally { lock.current = false; setPhase(null); }
  }

  async function save() {
    if (lock.current || !selected.length) return;
    lock.current = true;
    setPhase('saving'); setError('');
    try {
      const result = await importPdfOpeningBalances(selected);
      if (result.interrupted) {
        setError(`Aktarım tamamlanamadı. ${result.added} kayıt eklendiği doğrulandı. Bağlantıyı kontrol edip yeniden dene; eklenen cariler tekrar yazılmaz.`);
        return;
      }
      notify(`${result.added} yeni cari aktarıldı.${result.skipped ? ` ${result.skipped} mevcut kayıt atlandı.` : ''}`, result.added ? 'success' : 'info');
      onClose();
    } catch {
      setError('Aktarım doğrulanamadı. İnternet bağlantını kontrol et. Yeniden denersen mevcut kartlar değiştirilmez.');
    } finally { lock.current = false; setPhase(null); }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 sm:p-5">
      <section role="dialog" aria-modal="true" aria-labelledby="pdf-cari-title" className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-white text-slate-800 shadow-xl">
        <header className="flex items-center justify-between gap-3 border-b border-slate-200 p-4">
          <h2 id="pdf-cari-title" className="flex items-center gap-2 text-lg font-bold"><FileText size={20} /> Akıllı PDF Aktarım</h2>
          <button type="button" aria-label="Kapat" disabled={busy} onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100"><X size={18} /></button>
        </header>
        <div className="space-y-4 p-4 sm:p-5">
          <p className="text-sm text-slate-600">Müşteri adı, bakiye yönü ve para birimi belirli satırlar gösterilir. Sadece seçtiğin yeni müşteriler açılış bakiyesiyle eklenir; mevcut cariler değişmez.</p>
          <label className="block rounded-xl border border-slate-300 p-3 text-sm">
            <span className="block font-semibold">Metin seçilebilen bakiye PDF’si</span>
            <input type="file" accept="application/pdf,.pdf" disabled={busy} className="mt-2 block w-full file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-100 file:px-3 file:py-1.5" onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void read(file);}} />
            <span className="mt-2 block text-xs">Taranmış belgeler desteklenmez. Dosya ve müşteri rakamları cihazda kalır. Tanınmayan tabloda yalnızca güvenli sütun başlıkları Gemini’ye gönderilebilir.</span>
          </label>
          {phase === 'reading' && <p role="status">PDF okunuyor…</p>}
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {review && <>
            {review.geminiMapped && <p className="rounded-lg bg-indigo-50 p-2 text-sm text-indigo-800">Bazı sütun başlıkları Gemini ile eşleştirildi. Tutarlar belgeden okundu.</p>}
            {review.warnings.length>0 && <ul className="max-h-32 list-disc overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3 pl-7 text-sm text-amber-900">{review.warnings.map(w=><li key={w}>{w}</li>)}</ul>}
            <p className="text-sm font-medium">{selected.length} aktarılacak · {duplicate.size} eşleşen veya tekrarlanan satır atlandı</p>
            {review.rows.length>0 && <div className="max-h-[35dvh] overflow-auto rounded-xl border border-slate-200">
              <ul>
                {review.rows.map(row => {
                  const skipped = duplicate.has(row.id);
                  const label = row.openingBalance > 0 ? 'Biz alacaklıyız' : row.openingBalance < 0 ? 'Biz borçluyuz' : 'Sıfır bakiye';
                  return <li key={row.id} className="border-b border-slate-100 last:border-0">
                    <label className="flex items-start gap-3 p-3 text-sm">
                      <input type="checkbox" className="mt-1" checked={!skipped && !excluded.has(row.id)} disabled={busy || skipped} onChange={e=>{const yes=e.currentTarget.checked;setExcluded(old=>{const next=new Set(old);if(yes) next.delete(row.id);else next.add(row.id);return next;});}} />
                      <span className="min-w-0 grow break-words"><strong>{row.name}</strong><span className="block text-xs text-slate-600">Sayfa {row.page}{skipped ? ' · Eşleşme var, aktarılmaz' : ` · ${label}`}</span></span>
                      <span className="shrink-0 text-right font-semibold">{new Intl.NumberFormat('tr-TR',{style:'currency',currency:row.currency}).format(Math.abs(row.openingBalance))}</span>
                    </label>
                  </li>;
                })}
              </ul>
            </div>}
          </>}
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Vazgeç</button>
          <button type="button" disabled={busy || !selected.length} onClick={()=>void save()} className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{phase==='saving' ? 'Kaydediliyor…' : `${selected.length} cariyi onayla ve aktar`}</button>
        </footer>
      </section>
    </div>
  );
}
