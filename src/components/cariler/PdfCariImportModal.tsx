import React, { useMemo, useRef, useState } from 'react';
import { FileText, X } from 'lucide-react';
import { classifyPdfDuplicates, type PdfBalanceReview, type PdfBalanceRow } from '../../utils/pdfBalanceTable';
import { importPdfOpeningBalances } from '../../firebase';
import { PdfRowEditForm, type EditingPdfRow } from './PdfRowEditForm';

export function PdfCariImportModal({ existingNames, onClose, notify }: {
  existingNames: string[];
  onClose: () => void;
  notify: (text: string, kind: 'success' | 'error' | 'info') => void;
}) {
  const [review, setReview] = useState<PdfBalanceReview | null>(null);
  const [excluded, setExcluded] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<'reading' | 'saving' | null>(null);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [readProgress, setReadProgress] = useState({ done: 0, total: 0 });
  const [saveProgress, setSaveProgress] = useState({ done: 0, total: 0 });
  const [listMode, setListMode] = useState<'rows' | 'issues'>('rows');
  const [listPage, setListPage] = useState(0);
  const [acceptIncomplete, setAcceptIncomplete] = useState(false);
  const [edits, setEdits] = useState<Map<string, PdfBalanceRow>>(new Map());
  const [editing, setEditing] = useState<EditingPdfRow | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const currentRows = useMemo(() => {
    if (!review) return [];
    return [
      ...review.rows.map(row => edits.get(row.id) || row),
      ...(review.issues || []).flatMap(issue => { const row = edits.get(issue.id); return row ? [row] : []; }),
    ];
  }, [review, edits]);
  function openEditor(row: EditingPdfRow) {
    setEditing(row);
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: 'nearest' }));
  }
  const duplicate = useMemo(() => classifyPdfDuplicates(currentRows, existingNames), [currentRows, existingNames]);
  const selected = currentRows.filter(row => !duplicate.has(row.id) && !excluded.has(row.id));
  const busy = phase !== null;
  const selectedCounts = selected.reduce((counts, row) => {
    counts[row.currency]++;
    return counts;
  }, { TRY: 0, USD: 0, EUR: 0 });
  const issues = (review?.issues || []).filter(issue => !edits.has(issue.id));
  const activeWarnings = (review?.warnings || []).filter(warning => !/^Sayfa \d+: (?:Bakiye veya para birimi belirsiz|Belirsiz veya okunamayan)/.test(warning) && (!currentRows.length || !warning.startsWith("Aktarılabilir bakiye bulunamadı.")));
  const incomplete = Boolean(issues.length || review?.unrecognizedPages?.length);
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil((listMode === 'rows' ? currentRows.length : issues.length) / pageSize));
  const offset = Math.min(listPage, pages - 1) * pageSize;

  async function read(file: File) {
    if (lock.current) return;
    lock.current = true;
    setPhase('reading'); setReview(null); setError(''); setExcluded(new Set()); setEdits(new Map()); setEditing(null);
    setFileName(file.name); setReadProgress({ done: 0, total: 0 }); setListMode('rows'); setListPage(0); setAcceptIncomplete(false);
    try {
      const { readPdfBalances } = await import('../../utils/readPdfBalances');
      const result = await readPdfBalances(file, (done, total) => setReadProgress({ done, total }));
      if (!result.rows.length && result.issues?.length) setListMode('issues');
      setReview(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF okunamadı.');
    } finally { lock.current = false; setPhase(null); }
  }

  async function save() {
    if (lock.current || editing || !selected.length || (incomplete && !acceptIncomplete)) return;
    lock.current = true;
    setPhase('saving'); setError(''); setSaveProgress({ done: 0, total: selected.length });
    try {
      const result = await importPdfOpeningBalances(selected, (done, total) => setSaveProgress({ done, total }));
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

  function downloadIssueSummary() {
    if (!review) return;
    const counts = new Map<string, number>();
    for (const item of issues) {
      const label = `Sayfa ${item.page}: ${item.reason}`;
      counts.set(label, (counts.get(label) || 0) + 1);
    }
    // Bu özet paylaşılabilir: dosya adı, cari adı/kodu ve tutarlar yok.
    const text = [
      'Storm PDF aktarım özeti',
      `Okunan: ${currentRows.length} · İncelenecek satır: ${issues.length}`,
      ...[...counts].map(([label, count]) => `${label} (${count} satır)`),
      ...(review.unrecognizedPages || []).map(page => `Sayfa ${page + 1}: Tablo başlığı tanınmadı.`),
    ].join('\n');
    const href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = href; anchor.download = 'storm-pdf-aktarım-özeti.txt';
    document.body.appendChild(anchor); anchor.click(); anchor.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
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
            {fileName && <span className="mt-2 block break-all text-xs font-semibold">{fileName}</span>}
            <span className="mt-2 block text-xs">Taranmış belgeler desteklenmez. Dosya ve müşteri rakamları cihazda kalır. Tanınmayan tabloda yalnızca güvenli sütun başlıkları Gemini’ye gönderilebilir.</span>
          </label>
          {phase === 'reading' && <>
            <p role="status">{readProgress.total ? `PDF okunuyor · ${readProgress.done}/${readProgress.total} sayfa` : 'PDF açılıyor…'}</p>
            {readProgress.total > 0 && <progress className="w-full" aria-label="PDF okuma ilerlemesi" value={readProgress.done} max={readProgress.total} />}
          </>}
          {phase === 'saving' && <div className="rounded-lg bg-teal-50 p-3 text-sm text-teal-950">
            <p role="status">{saveProgress.done}/{saveProgress.total} cari işlendi. Bu pencereyi açık tut.</p>
            <progress className="w-full" aria-label="Cari aktarım ilerlemesi" value={saveProgress.done} max={saveProgress.total} />
          </div>}
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
          {review && <>
            {review.geminiMapped && <p className="rounded-lg bg-indigo-50 p-2 text-sm text-indigo-800">Bazı sütun başlıkları Gemini ile eşleştirildi. Tutarlar belgeden okundu.</p>}
            {activeWarnings.length>0 && <ul className="max-h-32 list-disc overflow-y-auto rounded-lg border border-amber-200 bg-amber-50 p-3 pl-7 text-sm text-amber-900">{activeWarnings.map(w=><li key={w}>{w}</li>)}</ul>}
            <p className="text-sm font-medium">{selected.length} aktarılacak · {duplicate.size} eşleşen veya tekrarlanan satır atlandı</p>
            {currentRows.length > 0 && <ul aria-label="Seçilen cariler, para birimine göre" className="flex flex-wrap gap-2 text-sm">
              {(['TRY', 'USD', 'EUR'] as const).map(unit => <li key={unit} className="rounded-md bg-slate-100 px-2 py-1 text-slate-800">
                {unit === 'TRY' ? 'TL' : unit}: {selectedCounts[unit]}
              </li>)}
            </ul>}
            {(currentRows.length > 0 || issues.length > 0) && <div className="flex flex-wrap gap-2">
              <button type="button" aria-pressed={listMode === 'rows'} onClick={() => {setListMode('rows');setListPage(0);}} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm aria-pressed:bg-indigo-100">Okunanlar ({currentRows.length})</button>
              <button type="button" aria-pressed={listMode === 'issues'} onClick={() => {setListMode('issues');setListPage(0);}} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm aria-pressed:bg-indigo-100">İncelenecekler ({issues.length})</button>
            </div>}
            {editing && <div key={editing.id} ref={editorRef}>
              <PdfRowEditForm edit={editing} onCancel={() => setEditing(null)} onApply={row => {
                setEdits(previous => new Map(previous).set(row.id, row));
                setEditing(null);
                setAcceptIncomplete(false);
              }} />
            </div>}
            {listMode === 'rows' && currentRows.length>0 && <div className="max-h-[35dvh] overflow-auto rounded-xl border border-slate-200">
              <ul>
                {currentRows.slice(offset, offset + pageSize).map(row => {
                  const skipped = duplicate.has(row.id);
                  const label = row.openingBalance > 0 ? 'Biz alacaklıyız' : row.openingBalance < 0 ? 'Biz borçluyuz' : 'Sıfır bakiye';
                  return <li key={row.id} className="flex items-center border-b border-slate-100 last:border-0">
                    <label className="flex min-w-0 grow items-start gap-2 p-3 text-sm">
                      <input type="checkbox" className="mt-1" checked={!skipped && !excluded.has(row.id)} disabled={busy || skipped} onChange={e=>{const yes=e.currentTarget.checked;setExcluded(old=>{const next=new Set(old);if(yes) next.delete(row.id);else next.add(row.id);return next;});}} />
                      <span className="min-w-0 grow break-words"><strong>{row.name}</strong><span className="block text-xs text-slate-600">Sayfa {row.page}{skipped ? ' · Eşleşme var, aktarılmaz' : ` · ${label}`}{edits.has(row.id) ? ' · Elle düzeltildi' : ''}</span></span>
                      <span className="shrink-0 text-right font-semibold">{new Intl.NumberFormat('tr-TR',{style:'currency',currency:row.currency,currencyDisplay:'code'}).format(Math.abs(row.openingBalance))}</span>
                    </label>
                    <button type="button" disabled={busy} aria-label={row.name + " satırını düzelt"} onClick={() => openEditor({id:row.id,page:row.page,row})} className="mr-2 shrink-0 rounded-lg border border-slate-300 px-2 py-1 text-xs">Düzelt</button>
                  </li>;
                })}
              </ul>
            </div>}
            {listMode === 'issues' && <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm">
              <p className="font-semibold text-amber-900">Bu satırlar düzeltilmeden kaydedilmez.</p>
              {issues.length ? <ul className="max-h-[30dvh] divide-y divide-amber-100 overflow-auto">
                {issues.slice(offset, offset + pageSize).map(item => <li className="flex items-center justify-between gap-2 py-2" key={item.id}>
                  <div>
                  <strong>{item.name || item.sourceCode || 'Cari adı okunamadı'}</strong>
                  <p className="text-amber-950">PDF sayfa {item.page} · {item.reason}</p></div>
                  <button type="button" disabled={busy} aria-label={(item.name || item.sourceCode || "Belirsiz") + " satırını düzelt"} onClick={() => openEditor(item)} className="shrink-0 rounded-lg border border-amber-300 px-2 py-1 text-xs">Düzelt</button>
                </li>)}
              </ul> : <p>Satır düzeyinde uyarı yok. Tanınmayan sayfalar varsa yukarıda listelenir.</p>}
            </div>}
            {incomplete && <div className="space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm">
              <p><strong>{issues.length} satır</strong> okunamadı veya doğrulanamadı.{Boolean(review.unrecognizedPages?.length) && ` Ayrıca ${review.unrecognizedPages!.length} sayfanın başlığı tanınmadı.`}</p>
              <button type="button" onClick={downloadIssueSummary} className="text-indigo-700 underline underline-offset-2">İsimsiz sorun özetini indir</button>
              {selected.length > 0 && <label className="flex items-start gap-2">
                <input type="checkbox" className="mt-1" checked={acceptIncomplete} disabled={busy} onChange={e=>setAcceptIncomplete(e.currentTarget.checked)} />
                <span>Eksik satırlar olduğunu gördüm. Yalnızca seçilen carileri aktar.</span>
              </label>}
            </div>}
            {pages > 1 && <div className="flex items-center justify-between gap-2 text-sm">
              <button type="button" onClick={() => setListPage(n => Math.max(0,n-1))} disabled={listPage===0} className="rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40">Önceki</button>
              <span>Liste sayfası {Math.min(listPage, pages - 1) + 1}/{pages}</span>
              <button type="button" onClick={() => setListPage(n => Math.min(n+1,pages-1))} disabled={listPage>=pages-1} className="rounded-lg border border-slate-200 px-2 py-1 disabled:opacity-40">Sonraki</button>
            </div>}
          </>}
        </div>
        <footer className="flex flex-wrap justify-end gap-2 border-t border-slate-200 p-4">
          <button type="button" disabled={busy} onClick={onClose} className="rounded-lg px-3 py-2 text-sm hover:bg-slate-100">Vazgeç</button>
          <button type="button" disabled={busy || Boolean(editing) || !selected.length || (incomplete && !acceptIncomplete)} onClick={()=>void save()} className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{phase==='saving' ? 'Kaydediliyor…' : `${selected.length} cariyi onayla ve aktar`}</button>
        </footer>
      </section>
    </div>
  );
}
