export type PdfCurrency = 'TRY' | 'USD' | 'EUR';
export type PdfCell = { x: number; y: number; width: number; text: string };
export type PdfBalanceRow = { id: string; page: number; name: string; openingBalance: number; currency: PdfCurrency };
export type PdfBalanceReview = { rows: PdfBalanceRow[]; warnings: string[] };
type Header = { x: number; kind: 'name' | 'balance' | 'debit' | 'credit' | 'currency' | 'direction' | 'other'; unit?: PdfCurrency };

const norm = (s: string) => s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();
export const pdfCariKey = (s: string) => norm(s).replace(/[^\p{L}\p{N}]/gu, '');
const docTotal = /^(?:genel\s+toplam|ara\s+toplam|toplam(?:lar)?|sayfa\s+toplami|devir)(?:\s|$|:)/;
function currency(text: string): PdfCurrency | undefined {
  const units = new Set<PdfCurrency>();
  if (/(?:\b(?:try|tl)\b|₺)/i.test(text)) units.add('TRY');
  if (/(?:\busd\b|\$)/i.test(text)) units.add('USD');
  if (/(?:\beur\b|€)/i.test(text)) units.add('EUR');
  return units.size === 1 ? [...units][0] : undefined;
}
function head(text: string): Header['kind'] {
  const key = norm(text).replace(/\s*\((?:tl|try|usd|eur|₺|\$|€)\)\s*$/, '');
  if (/^(?:cari(?: (?:adi|unvani|hesap adi|hesap unvani))?|musteri(?: adi| unvani)?|unvan|hesap adi|firma adi)$/.test(key)) return 'name';
  if (/^(?:net |acilis |kalan )?bakiye$/.test(key)) return 'balance';
  if (/^(?:bakiye )?borc(?: bakiye(?:si)?)?$/.test(key)) return 'debit';
  if (/^(?:bakiye )?alacak(?: bakiye(?:si)?)?$/.test(key)) return 'credit';
  if (/^(?:pb|doviz(?: cinsi)?|kur cinsi|para birimi)$/.test(key)) return 'currency';
  if (/^(?:yon|bakiye yonu|b\s*[/\-]\s*a|borc\s*[/\-]\s*alacak)$/.test(key)) return 'direction';
  return 'other';
}
export function parsePdfMoney(raw: string): { cents: number; explicit: boolean; unit?: PdfCurrency } | null {
  const unit = currency(raw);
  const matches = raw.match(/\b(?:TL|TRY|USD|EUR)\b|[₺$€]/gi);
  if ((matches && !unit) || /\b(?:GBP|CHF|JPY)\b|[£¥]/i.test(raw)) return null;
  let text = raw.replace(/\b(?:TL|TRY|USD|EUR)\b|[₺$€]/gi, '').replace(/\u2212/g, '-').trim();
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
export function parsePdfBalancePages(pages: PdfCell[][]): PdfBalanceReview {
  const rows: PdfBalanceRow[] = [], warnings: string[] = [];
  pages.forEach((page, index) => {
    let headers: Header[] | undefined;
    let recognized = false, ignored = 0;
    const lines = cluster(page);
    for (let j = 0; j < lines.length; j++) {
      const line = lines[j];
      // Bir PDF aynı hücreyi birkaç metin parçasına ayırabilir. Çok yakın parçaları birleştir.
      const items: PdfCell[] = [];
      for (const item of line) {
        const last=items[items.length-1];
        if(last && item.x >= last.x && item.x - (last.x + last.width) < 5) {
          last.text += ' ' + item.text; last.width = item.x + item.width - last.x;
        } else items.push({...item});
      }
      const candidate: Header[] = items.map(item=>({x:item.x,kind:head(item.text),unit:currency(item.text)}));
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
      if(docTotal.test(norm(name))) continue;
      if(!name || !/\p{L}/u.test(name) || name.length>160) { ignored++; continue; }
      const c = get('currency'), dirRaw=get('direction');
      const dir=direction(dirRaw);
      const units: (PdfCurrency|undefined)[] = [currency(c), ...headers.filter(x=>x.kind!=='other'&&x.kind!=='name').map(x=>x.unit)];
      if((c && !currency(c)) || (dirRaw && !dir)) { ignored++; continue; }
      let cents: number;
      if(headers.some(x=>x.kind==='debit') && headers.some(x=>x.kind==='credit')) {
        const d=get('debit'), a=get('credit');
        const debit=d?parsePdfMoney(d):null, credit=a?parsePdfMoney(a):null;
        if ((!d&&!a) || (d&&!debit) || (a&&!credit) || (debit&&debit.cents<0) || (credit&&credit.cents<0)) { ignored++;continue; }
        cents=(debit?.cents||0)-(credit?.cents||0);
        units.push(debit?.unit,credit?.unit);
        const net=get('balance');
        if(net) {
          const netMoney=parsePdfMoney(net);
          if(!netMoney || (netMoney.explicit ? netMoney.cents!==cents : netMoney.cents!==Math.abs(cents))) { ignored++;continue; }
          units.push(netMoney.unit);
        }
        if(dir && cents && Math.sign(cents)!==dir) { ignored++;continue; }
      } else {
        let value=get('balance');
        const suffix=value.match(/\s+\(?(B|A|Borç|Alacak)\)?$/i);
        const suffixDir=suffix ? direction(suffix[1]) : undefined;
        if(suffix) value=value.slice(0,suffix.index).trim();
        if(dir && suffixDir && dir!==suffixDir) { ignored++;continue; }
        const chosen=dir||suffixDir;
        const amount=parsePdfMoney(value);
        if(!amount || (amount.cents!==0 && !chosen && !amount.explicit) || (amount.cents!==0 && chosen && amount.explicit && Math.sign(amount.cents)!==chosen)) { ignored++;continue; }
        cents=chosen ? chosen*Math.abs(amount.cents) : amount.cents;
        units.push(amount.unit);
      }
      const choices=[...new Set(units.filter((x): x is PdfCurrency=>!!x))];
      if(choices.length!==1) {ignored++;continue;}
      rows.push({id:`${index+1}:${j+1}`,page:index+1,name,openingBalance:cents===0?0:cents/100,currency:choices[0]});
    }
    if(!recognized) warnings.push(`Sayfa ${index+1}: Tanınan cari/bakiye başlığı yok; aktarılmadı.`);
    else if(ignored) warnings.push(`Sayfa ${index+1}: Belirsiz veya okunamayan ${ignored} satır aktarılmadı.`);
  });
  return {rows,warnings};
}

export function classifyPdfDuplicates(rows: PdfBalanceRow[], existingNames: string[]): Set<string> {
  const seen = new Set(existingNames.map(pdfCariKey)), counts = new Map<string,number>();
  for(const row of rows){const key=pdfCariKey(row.name);counts.set(key,(counts.get(key)||0)+1);}
  return new Set(rows.filter(row=>{const key=pdfCariKey(row.name);return !key || seen.has(key) || (counts.get(key)||0)>1;}).map(row=>row.id));
}
