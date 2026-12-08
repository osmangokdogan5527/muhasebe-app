import { PDF_IMPORT_MAX_ROWS, parsePdfBalancePages, type PdfCell, type PdfBalanceReview } from './pdfBalanceTable';

export async function readPdfBalances(file: File): Promise<PdfBalanceReview> {
  if (!/\.pdf$/i.test(file.name) || file.size > 5 * 1024 * 1024) throw new Error('En fazla 5 MB boyutunda bir PDF seç.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!new TextDecoder().decode(bytes.subarray(0, 8)).startsWith('%PDF-')) throw new Error('Bu dosya geçerli bir PDF değil.');
  const [pdf, worker] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url')]);
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({ data: bytes, useSystemFonts: false, stopAtErrors: true });
  try {
    const document = await task.promise;
    if (document.numPages > 30) throw new Error('Tek seferde en fazla 30 sayfa aktarıma alınabilir.');
    const pages: PdfCell[][] = [];
    for (let pageNo = 1; pageNo <= document.numPages; pageNo++) {
      const page = await document.getPage(pageNo);
      const content = await page.getTextContent();
      if (content.items.length > 12000) throw new Error('Bu PDF’nin bir sayfası çok yoğun. Daha küçük parçalarla dene.');
      pages.push(content.items.flatMap(item => 'str' in item && item.transform.every(Number.isFinite)
        ? [{ x: item.transform[4], y: item.transform[5], text: item.str, width: item.width }]
        : []));
      page.cleanup();
    }
    if (pages.every(page => page.every(item => !item.text.trim()))) throw new Error('Bu PDF’de seçilebilir metin bulunamadı. Taranmış belgeler bu taslakta desteklenmiyor.');
    let result = parsePdfBalancePages(pages);
    if (result.unrecognizedPages?.length) {
      const { suggestPdfHeaders } = await import('./pdfGeminiHeaders');
      const fallback = await suggestPdfHeaders(pages, result.unrecognizedPages);
      if (fallback.mapped.size) {
        result = parsePdfBalancePages(pages, fallback.mapped);
        result.geminiMapped = true;
      }
      if (fallback.message) result.warnings.push(fallback.message);
    }
    if (result.rows.length > PDF_IMPORT_MAX_ROWS) throw new Error(`Tek seferde en fazla ${PDF_IMPORT_MAX_ROWS} cari aktarılabilir. PDF’yi daha küçük dosyalara böl.`);
    if (!result.rows.length) result.warnings.push('Aktarılabilir bakiye bulunamadı. Cari adı, para birimi ve açık bakiye yönü olmalı. KPB/Döviz bakiyeleri uyuşmuyorsa döviz sütununda para birimi aranır.');
    return result;
  } catch (e) {
    if (e instanceof Error && e.name==='PasswordException') throw new Error('Şifreli PDF desteklenmiyor. Şifresiz bir kopya seç.');
    throw e;
  } finally { await task.destroy().catch(() => {}); }
}
