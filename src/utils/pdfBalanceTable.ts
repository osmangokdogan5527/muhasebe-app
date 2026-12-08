export const PDF_IMPORT_MAX_ROWS = 5000;
export const PDF_IMPORT_MAX_PAGES = 100;
export const PDF_IMPORT_MAX_MB = 25;
export type PdfCurrency = 'TRY' | 'USD' | 'EUR';
export type PdfCell = { x: number; y: number; width: number; text: string };
export type PdfBalanceRow = { id: string; page: number; name: string; openingBalance: number; currency: PdfCurrency };
export type PdfImportIssue = { id: string; page: number; name?: string; sourceCode?: string; sourceBalance?: string; reason: string };
export type PdfBalanceReview = { issues?: PdfImportIssue[]; rows: PdfBalanceRow[]; warnings: string[]; unrecognizedPages?: number[]; geminiMapped?: boolean };
type Header = { x: number; kind: 'name' | 'balance' | 'debit' | 'credit' | 'currency' | 'direction' | 'other'; unit?: PdfCurrency };

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();
export const pdfCariKey = (s: string) => norm(s).replace(/[^\p{L}\p{N}]/gu, '');
const docTotal = /^(?:genel\s+toplam|ara\s+toplam|toplam(?:lar)?|sayfa\s+toplami|devir)(?:\s|$|:)/;
const currencyToken = /\b(?:turk lirasi|turkish lira|abd dolari|amerikan dolari|us dollars?|tl|try|usd|eur|avro|euro|dolar|dolari)\b|\bus\s*\$|[₺$€]/gi;
const unsupportedCurrency = /\b(?:gbp|chf|jpy|cad|aud|nzd|hkd|sgd|cny|aed|sar|rub|kwd)\b|[£¥₽]|(?:\b(?:au|ca|a|c|nz|hk|sg)\s*\$)|\b(?:kanada|avustralya|yeni zelanda|hong kong|singapur)\s+dolari\b/i;
function currency(text: string): PdfCurrency | undefined {
  const input = norm(text);
  if (unsupportedCurrency.test(input)) return;
  const matches = [...input.matchAll(currencyToken)].map(m=>m[0]);
  const units = new Set<PdfCurrency>(matches.map(x =>
    /^(?:tl|try|turk lirasi|turkish lira|₺)$/.test(x) ? 'TRY'
    : /^(?:eur|avro|euro|€)$/.test(x) ? 'EUR' : 'USD'
  ));
  return units.size === 1 ? [...units][0] : undefined;
}
function currencyLabel(text: string): PdfCurrency | undefined {
  if (norm(text).replace(currencyToken, '').trim()) return;
  return currency(text);
}
function splitCurrencyHeading(text: string): { label: string; unit?: PdfCurrency } {
  const input = norm(text);
  const parts = input.match(/^(.*?)\s*\(([^()]*)\)\s*$/);
  const unit = parts ? currencyLabel(parts[2]) : undefined;
  return unit && parts ? { label: parts[1].trim(), unit } : { label: input };
}
function head(text: string): Header['kind'] {
  const { label: key } = splitCurrencyHeading(text);
  if (/^(?:cari(?: (?:adi|unvani|hesap adi|hesap unvani))?|musteri(?: adi| unvani)?|unvan|hesap adi|firma adi)$/.test(key)) return 'name';
  if (/^(?:net |acilis |kalan )?bakiye$/.test(key)) return 'balance';
  if (/^(?:bakiye )?borc(?: bakiye(?:si)?)?$/.test(key)) return 'debit';
  if (/^(?:bakiye )?alacak(?: bakiye(?:si)?)?$/.test(key)) return 'credit';
  if (/^(?:pb|doviz(?: cinsi| birimi| kodu)?|kur cinsi|para birimi)$/.test(key)) return 'currency';
  if (/^(?:yon|bakiye yonu|b\s*[/\-]\s*a|borc\s*[/\-]\s*alacak)$/.test(key)) return 'direction';
  return 'other';
}
export function parsePdfMoney(raw: string): { cents: number; explicit: boolean; unit?: PdfCurrency } | null {
  const input = norm(raw);
  const unit = currency(input);
  const matches = input.match(currencyToken);
  if ((matches && !unit) || unsupportedCurrency.test(input)) return null;
  let text = input.replace(currencyToken, '').replace(/\u2212/g, '-').trim();
  const parens = /^\(.*\)$/.test(text);
  if (parens) text = text.slice(1,-1).trim();
  const sign = /^[+-]/.test(text) ? text[0] : undefined;
  if (sign) text = text.slice(1).trim();
  if (parens && sign) return null;
  text = text.replace(/[\u00a0\u202f]/g, ' ');
  let normalized: string;
  if (/^\d+(?:[.,]\d{1,2})?$/.test(text)) normalized = text.replace(',', '.');
  else if (/^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/.test(text)) normalized = text.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(text)) normalized = text.replace(/,/g, '');
  else if (/^\d{1,3}(?: \d{3})+(?:[.,]\d{1,2})?$/.test(text)) normalized = text.replace(/ /g, '').replace(',', '.');
  else return null;
  const [whole, fraction = ''] = normalized.split('.');
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2,'0'));
  if (!Number.isSafeInteger(cents) || cents > 999999999999) return null;
  return { cents: cents === 0 ? 0 : (parens || sign === '-' ? -cents : cents), explicit: Boolean(parens || sign), unit };
}
export type PdfManualFields = { name: string; amount: string; direction: string; currency: string };
export function makePdfManualRow(source: Pick<PdfBalanceRow, 'id' | 'page'>, fields: PdfManualFields): PdfBalanceRow | null {
  const name = fields.name.trim();
  if (!/\p{L}/u.test(name) || name.length > 160) return null;
  const unit = fields.currency;
  if (unit !== 'TRY' && unit !== 'USD' && unit !== 'EUR') return null;
  if (fields.direction !== 'debit' && fields.direction !== 'credit') return null;
  const amount = parsePdfMoney(fields.amount);
  if (!amount || amount.explicit || amount.unit || amount.cents < 0) return null;
  const openingBalance = amount.cents === 0 ? 0 : (fields.direction === 'debit' ? amount.cents : -amount.cents) / 100;
  return { id: source.id, page: source.page, name, openingBalance, currency: unit };
}
function direction(raw: string): 1 | -1 | undefined {
  const x = norm(raw);
  if (/^(?:b|borc|borclu)$/.test(x)) return 1;
  if (/^(?:a|alacak|alacakli)$/.test(x)) return -1;
}
function cluster(cells: PdfCell[]): PdfCell[][] {
  const lines: PdfCell[][] = [];
  for (const item of cells.filter(c => c.text.trim()).sort((a,b) => b.y-a.y || a.x-b.x)) {
    const previous = lines[lines.length-1];
    if (previous && Math.abs(previous[0].y-item.y)<=2.5) previous.push(item);
    else lines.push([item]);
  }
  return lines.map(items => items.sort((a,b) => a.x-b.x));
}
type ReportColumns = { cells: PdfCell[]; code: number; personal: number; firm: number; base: number; forex: number; currencyIndex: number; forexUnit?: PdfCurrency };
function mergeNearby(items: PdfCell[]) {
  const merged: PdfCell[] = [];
  for (const item of items) {
    const last = merged[merged.length - 1];
    const gap = last ? item.x - last.x - last.width : Infinity;
    if (last && gap >= -1 && gap < 5) {
      last.text += ' ' + item.text; last.width = Math.max(last.width, item.x + item.width - last.x);
    } else merged.push({ ...item });
  }
  return merged;
}
function reportHeaders(line: PdfCell[]): ReportColumns | null {
  const cells = mergeNearby(line);
  const titles = cells.map(cell => splitCurrencyHeading(cell.text).label);
  const code = titles.findIndex(x => /^(?:cari )?kodu?$/.test(x));
  const personal = titles.findIndex(x => /^(?:adi soyadi|ad soyad)$/.test(x));
  const firm = titles.findIndex(x => /^(?:ticari unvani?|ticaret unvani?)$/.test(x));
  const base = titles.findIndex(x => /^k\s*p\s*b\s+bakiyesi?$/.test(x));
  const forex = titles.findIndex(x => /^doviz\s+bakiyesi?$/.test(x));
  const currencyIndex = titles.findIndex(x => /^(?:pb|para birimi|doviz (?:cinsi|birimi|kodu))$/.test(x));
  return code >= 0 && (personal >= 0 || firm >= 0) && base > code && forex > base
    ? { cells, code, personal, firm, base, forex, currencyIndex, forexUnit: splitCurrencyHeading(cells[forex].text).unit } : null;
}
function reportValues(line: PdfCell[], headers: ReportColumns) {
  const values = headers.cells.map(() => '');
  for (const item of line) {
    const first = headers.cells[0];
    // Cari kodundan önceki sıra numarası başlıkta boş bırakılmış olabilir.
    if (item.x + item.width < first.x - 3) continue;
    let pos = 0;
    while (pos + 1 < headers.cells.length) {
      const prev = headers.cells[pos], next = headers.cells[pos + 1];
      const boundary = (Math.min(prev.x + prev.width, next.x) + next.x) / 2;
      if (item.x < boundary) break;
      pos++;
    }
    values[pos] = (values[pos] + ' ' + item.text).trim();
  }
  return values;
}
function reportAmount(text: string) {
  const directionRE = /(^|[\s\d])([BA])(?=\s|$)/gi;
  const dirs = [...text.matchAll(directionRE)].map(x => direction(x[2])).filter(Boolean);
  const signs = new Set(dirs);
  if (signs.size > 1) return null;
  const d = dirs[0];
  const amount = parsePdfMoney(text.replace(directionRE, '$1').trim());
  if (!amount || (amount.cents && !d && !amount.explicit) ||
      (amount.cents && d && amount.explicit && Math.sign(amount.cents) !== d)) return null;
  return {...amount, cents: d ? d * Math.abs(amount.cents) : amount.cents};
}
function chooseReportBalance(baseRaw: string, forexRaw: string, currencyRaw?: string, forexUnit?: PdfCurrency): { cents: number; unit: PdfCurrency } | null {
  const base = reportAmount(baseRaw);
  const fx = reportAmount(forexRaw);
  const rowUnit = currencyRaw ? currencyLabel(currencyRaw) : undefined;
  if (currencyRaw && !rowUnit) return null;
  const units = [rowUnit, forexUnit, fx?.unit].filter((x): x is PdfCurrency => Boolean(x));
  if (new Set(units).size > 1) return null;
  if (fx && !fx.unit) fx.unit = units[0];
  if (!fx && units[0] && units[0] !== 'TRY') return null;
  if (fx?.unit && fx.unit !== 'TRY') {
    // Yalnızca döviz sütununda para birimi açıkça yazıyorsa o tutarı al.
    if (base?.unit && base.unit !== 'TRY') return null;
    if (base && base.cents && fx.cents && Math.sign(base.cents) !== Math.sign(fx.cents)) return null;
    return { cents: fx.cents, unit: fx.unit };
  }
  if (base?.unit === 'TRY' && (!forexRaw.trim() || (fx && fx.cents === base.cents && (!fx.unit || fx.unit === 'TRY')))) {
    return { cents: base.cents, unit: 'TRY' };
  }
  if (fx?.unit === 'TRY' && (!baseRaw.trim() || (base && base.cents === fx.cents && (!base.unit || base.unit === 'TRY')))) {
    return { cents: fx.cents, unit: 'TRY' };
  }
  // Yalnız KPB altında TL yazması, kaydın dövizli olmadığını göstermeyebilir.
  return null;
}
function parseBalanceListReport(lines: PdfCell[][], page: number): PdfBalanceReview | null {
  let headers: ReportColumns | null = null;
  let pending: { values: string[]; line: number } | undefined;
  let ever = false, ignored = 0;
  const rows: PdfBalanceRow[] = [], issues: PdfImportIssue[] = [];
  const finish = () => {
    if (!headers || !pending) return;
    const name = pending.values[headers.firm]?.trim() || pending.values[headers.personal]?.trim() || '';
    const value = chooseReportBalance(pending.values[headers.base], pending.values[headers.forex], pending.values[headers.currencyIndex], headers.forexUnit);
    if (name && /\p{L}/u.test(name) && name.length <= 160 && value) {
      rows.push({ id: `${page}:${pending.line}`, page, name, openingBalance: value.cents ? value.cents / 100 : 0, currency: value.unit });
    } else {
      ignored++;
      const base = reportAmount(pending.values[headers.base]), fx = reportAmount(pending.values[headers.forex]);
      const reason = !name || !/\p{L}/u.test(name) || name.length > 160
        ? 'Cari adı okunamadı.'
        : !base && !fx ? 'Bakiye tutarı veya B/A yönü okunamadı.'
        : base && fx && !fx.unit && base.cents !== fx.cents
          ? 'KPB ve döviz tutarları farklı; döviz birimi açık değil.'
          : 'Para birimi veya bakiye yönü doğrulanamadı.';
      issues.push({ id: `${page}:${pending.line}`, page, name: name.slice(0,160), sourceCode: pending.values[headers.code], sourceBalance: [`KPB: ${pending.values[headers.base] || "–"}`, `Döviz: ${pending.values[headers.forex] || "–"}`, pending.values[headers.currencyIndex]].filter(Boolean).join(" · ").slice(0,260), reason });
    }
    pending = undefined;
  };
  lines.forEach((line, index) => {
    const header = reportHeaders(line);
    if (header) { finish(); headers = header; ever = true; return; }
    if (!headers) return;
    if (line.some(cell => docTotal.test(norm(cell.text)))) { finish(); return; }
    const values = reportValues(line, headers);
    const code = values[headers.code];
    if (/^(?=[\p{L}\d._\-\/]*\d)[\p{L}\d._\-\/]{2,32}$/u.test(code)) {
      finish();
      pending = { values, line: index + 1 };
    } else if (pending && !code) {
      for (const k of [headers.personal, headers.firm, headers.base, headers.forex, headers.currencyIndex]) {
        if (k >= 0 && values[k]) pending.values[k] = (pending.values[k] + ' ' + values[k]).trim();
      }
    }
  });
  finish();
  return ever ? { rows, issues, warnings: ignored ? [`Sayfa ${page}: Bakiye veya para birimi belirsiz ${ignored} satır aktarılmadı.`] : [] } : null;
}

type HeaderKind = Header['kind'];
export type PdfMappedHeader = { line: number; kinds: HeaderKind[] };
export type PdfSafeHeaders = { line: number; labels: string[]; roles: HeaderKind[] };
const headerAliases: Partial<Record<HeaderKind, string[]>> = {
  name: ['cari ismi', 'cari hesap unvani', 'musteri ismi', 'adi soyadi', 'ticari unvan', 'ticari unvani', 'company name', 'client name', 'customer name', 'account name', 'account title', 'trade name', 'business name'],
  balance: ['acilis tutari', 'net tutar', 'bakiye tutari', 'kalan tutar', 'net balance', 'opening balance', 'balance amount', 'balance'],
  debit: ['borc tutari', 'borclu bakiye', 'debit', 'debit amount', 'debit balance'],
  credit: ['alacak tutari', 'alacakli bakiye', 'credit', 'credit amount', 'credit balance'],
  currency: ['ccy', 'currency', 'currency code', 'doviz birimi'],
  direction: ['bakiye isareti', 'balance side', 'balance sign', 'debit/credit', 'd/c'],
};
const safeOther = ['code', 'account code', 'customer code', 'cari kodu', 'valör', 'valor', 'row no', 'sira no'];
export function onlyPdfHeaderLabels(page: PdfCell[]): PdfSafeHeaders | null {
  let best: PdfSafeHeaders | null = null, score = 0;
  cluster(page).slice(0, 38).forEach((line, i) => {
    const items = mergeNearby(line);
    if (items.length > 16 || items.length < 2) return;
    const labels: string[] = [], roles: HeaderKind[] = [];
    for (const item of items) {
      const label = norm(item.text);
      const words = splitCurrencyHeading(label).label;
      const alias = (Object.keys(headerAliases) as HeaderKind[]).find(k => headerAliases[k]?.includes(words));
      const role = head(label) !== 'other' ? head(label) : alias || 'other';
      roles.push(role);
      // Literal names, codes, amounts, arbitrary headers and PDF contents are never included.
      labels.push(role === 'other' && !safeOther.includes(words) ? '' : label);
    }
    const n = roles.filter(x => x !== 'other').length;
    if (roles.includes('name') && (roles.includes('balance') || (roles.includes('debit') && roles.includes('credit'))) && n > score) {
      best = { line: i, labels, roles }; score = n;
    }
  });
  return best;
}
export function verifyPdfSuggestedMapping(header: PdfSafeHeaders, raw: unknown): PdfMappedHeader | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const kinds = header.labels.map((): HeaderKind => 'other');
  for (const [role, index] of Object.entries(raw)) {
    if (index === null) continue;
    const kind = role as HeaderKind;
    if (typeof index !== 'number' || !Number.isInteger(index) || kind === 'other' || header.roles[index] !== kind || kinds[index] !== 'other') return null;
    kinds[index] = kind;
  }
  for (const kind of ['debit', 'credit', 'balance', 'currency', 'direction'] as const) {
    if (header.roles.includes(kind) && !kinds.includes(kind)) return null;
  }
  const nameCount = kinds.filter(x=>x==='name').length;
  if (nameCount !== 1 || (!kinds.includes('balance') && !(kinds.includes('debit') && kinds.includes('credit')))) return null;
  return { line: header.line, kinds };
}

export function parsePdfBalancePages(pages: PdfCell[][], mapped = new Map<number, PdfMappedHeader>()): PdfBalanceReview {
  const rows: PdfBalanceRow[] = [], warnings: string[] = [], unrecognizedPages: number[] = [], issues: PdfImportIssue[] = [];
  pages.forEach((page, index) => {
    let headers: Header[] | undefined;
    let recognized = false, ignored = 0;
    const lines = cluster(page);
    const special = parseBalanceListReport(lines, index + 1);
    if (special) { rows.push(...special.rows); warnings.push(...special.warnings); issues.push(...(special.issues || [])); return; }
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j];
      const items = mergeNearby(line);
      const suggestion = mapped.get(index);
      const candidate: Header[] = items.map((item, pos)=>({
        x:item.x,
        kind: suggestion?.line === j ? (suggestion.kinds[pos] || 'other') : head(item.text),
        unit:splitCurrencyHeading(item.text).unit
      }));
      const h = (kind: Header['kind']) => candidate.filter(x=>x.kind===kind).length;
      if(h('name')===1 && (h('balance')===1 || (h('debit')===1 && h('credit')===1))) {
        headers=candidate; recognized=true; continue;
      }
      if(!headers) continue;
      const whole = norm(items.map(x=>x.text).join(' '));
      if(docTotal.test(whole) || /^(?:sayfa\s*)?\d+\s*(?:\/\s*\d+)?$/.test(whole)) continue;
      const values=headers.map(()=> '');
      for (const item of items) {
        let pos = 0;
        // Başlangıçların orta noktaları; sütunlar geniş olsa da sağa hizalı değerler kendi sütununda kalır.
        while(pos+1<headers.length && item.x>=(headers[pos].x+headers[pos+1].x)/2) pos++;
        values[pos] = (values[pos]+' '+item.text).trim();
      }
      const get = (k: Header['kind']) => values[headers!.findIndex(h=>h.kind===k)] || '';
      const name = get('name');
      const skip = (reason: string) => {
        ignored++;
        issues.push({ id: `${index + 1}:${j + 1}`, page: index + 1, name: name.slice(0, 160), sourceBalance: [get('balance'), get('debit') && 'Borç: ' + get('debit'), get('credit') && 'Alacak: ' + get('credit'), get('currency'), get('direction')].filter(Boolean).join(' · ').slice(0, 260), reason });
      };
      if(docTotal.test(norm(name))) continue;
      if(!name || !/\p{L}/u.test(name) || name.length>160) { skip('Cari adı okunamadı.'); continue; }
      const c = get('currency'), dirRaw=get('direction');
      const dir=direction(dirRaw);
      const units: (PdfCurrency|undefined)[] = [currencyLabel(c), ...headers.filter(x=>x.kind!=='other'&&x.kind!=='name').map(x=>x.unit)];
      if((c && !currencyLabel(c)) || (dirRaw && !dir)) { skip('Bakiye, yön veya para birimi doğrulanamadı.'); continue; }
      let cents: number;
      if(headers.some(x=>x.kind==='debit') && headers.some(x=>x.kind==='credit')) {
        const d=get('debit'), a=get('credit');
        const debit=d?parsePdfMoney(d):null, credit=a?parsePdfMoney(a):null;
        if ((!d&&!a) || (d&&!debit) || (a&&!credit) || (debit&&debit.cents<0) || (credit&&credit.cents<0)) { skip('Bakiye, yön veya para birimi doğrulanamadı.'); continue; }
        cents=(debit?.cents||0)-(credit?.cents||0);
        units.push(debit?.unit,credit?.unit);
        const net=get('balance');
        if(net) {
          const netMoney=parsePdfMoney(net);
          if(!netMoney || (netMoney.explicit ? netMoney.cents!==cents : netMoney.cents!==Math.abs(cents))) { skip('Bakiye, yön veya para birimi doğrulanamadı.'); continue; }
          units.push(netMoney.unit);
        }
        if(dir && cents && Math.sign(cents)!==dir) { skip('Bakiye, yön veya para birimi doğrulanamadı.'); continue; }
      } else {
        let value=get('balance');
        const suffix=value.match(/\s+\(?(B|A|Borç|Alacak)\)?$/i);
        const suffixDir=suffix ? direction(suffix[1]) : undefined;
        if(suffix) value=value.slice(0,suffix.index).trim();
        if(dir && suffixDir && dir!==suffixDir) { skip('Bakiye, yön veya para birimi doğrulanamadı.'); continue; }
        const chosen=dir||suffixDir;
        const amount=parsePdfMoney(value);
        if(!amount || (amount.cents!==0 && !chosen && !amount.explicit) || (amount.cents!==0 && chosen && amount.explicit && Math.sign(amount.cents)!==chosen)) { skip('Bakiye, yön veya para birimi doğrulanamadı.'); continue; }
        cents=chosen ? chosen*Math.abs(amount.cents) : amount.cents;
        units.push(amount.unit);
      }
      const choices=[...new Set(units.filter((x): x is PdfCurrency=>!!x))];
      if(choices.length!==1) {skip('Para birimi yok veya birden fazla para birimi var.');continue;}
      rows.push({id:`${index+1}:${j+1}`,page:index+1,name,openingBalance:cents===0?0:cents/100,currency:choices[0]});
    }
    if(!recognized) { unrecognizedPages.push(index); warnings.push(`Sayfa ${index+1}: Tanınan cari/bakiye başlığı yok; aktarılmadı.`); }
    else if(ignored) warnings.push(`Sayfa ${index+1}: Belirsiz veya okunamayan ${ignored} satır aktarılmadı.`);
  });
  return {rows,warnings,unrecognizedPages,issues};
}

export function classifyPdfDuplicates(rows: PdfBalanceRow[], existingNames: string[]): Set<string> {
  const seen = new Set(existingNames.map(pdfCariKey)), counts = new Map<string,number>();
  for(const row of rows){const key=pdfCariKey(row.name);counts.set(key,(counts.get(key)||0)+1);}
  return new Set(rows.filter(row=>{const key=pdfCariKey(row.name);return !key || seen.has(key) || (counts.get(key)||0)>1;}).map(row=>row.id));
}
