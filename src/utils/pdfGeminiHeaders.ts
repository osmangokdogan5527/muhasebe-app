import { generateContentWithFallback } from '../ai/geminiModel';
import { readAiCredentials } from '../ai/aiProviders';
import { onlyPdfHeaderLabels, verifyPdfSuggestedMapping, type PdfCell, type PdfMappedHeader, type PdfSafeHeaders } from './pdfBalanceTable';

export async function suggestPdfHeaders(pages: PdfCell[][], unknown: number[]): Promise<{ mapped: Map<number, PdfMappedHeader>; message?: string }> {
  const mapped = new Map<number, PdfMappedHeader>();
  const groups = new Map<string, { header: PdfSafeHeaders; page: number }[]>();
  for (const page of unknown) {
    const header = onlyPdfHeaderLabels(pages[page]);
    if (!header) continue;
    const key = JSON.stringify(header.labels);
    if (!groups.has(key) && groups.size >= 6) continue;
    const group = groups.get(key) || [];
    group.push({ header, page });
    groups.set(key, group);
  }
  if (!groups.size) return { mapped };
  const { geminiKey } = readAiCredentials();
  if (!geminiKey) return { mapped, message: 'Tanınmayan başlıklar için Ayarlar’dan Google Gemini anahtarı eklenebilir.' };
  const examples = [...groups.values()];
  const profiles = examples.map((group, id) => ({ id, labels: group[0].header.labels }));
  const prompt = [
    'Match column headers in customer opening balance reports. These are header labels only; blank labels are unusable.',
    'For each profile give zero-based indexes in JSON: {"profiles":[{"id":0,"columns":{"name":0,"debit":1,"credit":2,"balance":null,"currency":3,"direction":null}}]}.',
    'Return null for uncertain or absent columns. Debit and credit are distinct. Prefer the company/customer name, never a customer code, and do not invent values.',
    JSON.stringify(profiles)
  ].join('\n');
  try {
    const request = generateContentWithFallback(geminiKey, {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 },
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const { response } = await Promise.race([request, new Promise<never>((_, reject) => {timer=setTimeout(()=>reject(new Error('Gemini timeout')),12000);})]);
      if (!response.ok) return { mapped, message: 'Gemini başlık önerisi alınamadı. Kesinleşmeyen satırlar aktarılmadı.' };
      const data = await response.json();
      const raw = data?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (typeof raw !== 'string' || raw.length > 5000) throw new Error('Invalid header mapping');
      const result = JSON.parse(raw);
      if (!Array.isArray(result?.profiles) || result.profiles.length > profiles.length) throw new Error('Invalid header profiles');
      const used = new Set<number>();
      for (const r of result.profiles) {
        if (!Number.isInteger(r?.id) || used.has(r.id)) throw new Error('Duplicated header profile');
        used.add(r.id);
        for (const candidate of examples[r.id] || []) {
          const map = verifyPdfSuggestedMapping(candidate.header, r.columns);
          if (map) mapped.set(candidate.page, map);
        }
      }
      return mapped.size ? { mapped } : { mapped, message: 'Gemini’nin önerdiği başlıklar güvenle doğrulanamadı; belirsiz satırlar aktarılmadı.' };
    } finally { if (timer !== undefined) clearTimeout(timer); }
  } catch {
    return { mapped: new Map(), message: 'Gemini’den başlık önerisi alınamadı. Kesinleşmeyen satırlar aktarılmadı.' };
  }
}
