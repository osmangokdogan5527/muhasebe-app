/**
 * Stok satış fiyatının KDV durumu ve fiyat dönüşümleri.
 *
 * Stok kartındaki "Satış Fiyatı" iki şekilde girilebilir:
 *  - KDV dahil (etiket / raf fiyatı): kasada aynen tahsil edilir, faturada KDV'den arındırılır.
 *  - KDV hariç (net fiyat): faturada aynen birim fiyat olur, kasada ve etikette KDV eklenir.
 *
 * Alanı hiç olmayan (1.8.6 öncesi) stoklar KDV dahil kabul edilir; çünkü kasa ve etiket bu fiyatı
 * zaten olduğu gibi kullanıyordu. Yeni stok kartları varsayılan olarak KDV hariç açılır.
 */
import type { Stock, Transaction } from '../types';
import { compareTransactions } from './cariLedger';
import { logError } from './errorLogger';

/** Yeni açılan stok kartlarında anahtarın varsayılan konumu */
export const NEW_STOCK_SALES_PRICE_INCLUDES_TAX = false;

type PricedStock = Pick<Stock, 'salesPrice' | 'taxRate'> & { salesPriceIncludesTax?: boolean };

/** Birim fiyatlarda kuruş altı hassasiyet korunur; tutarlar satırda 2 haneye yuvarlanır */
function roundUnitPrice(value: number): number {
  return Math.round(value * 10000) / 10000;
}

function rateOf(stock: Pick<PricedStock, 'taxRate'>): number {
  const rate = Number(stock.taxRate);
  return Number.isFinite(rate) && rate > 0 ? rate : 0;
}

/** Stokun satış fiyatı KDV dahil mi? (alan yoksa eski davranış: dahil) */
export function salesPriceIncludesTax(stock: PricedStock | null | undefined): boolean {
  if (!stock) return true;
  return stock.salesPriceIncludesTax !== false;
}

/** Faturada kullanılacak KDV hariç birim satış fiyatı */
export function netSalesPrice(stock: PricedStock | null | undefined): number {
  try {
    if (!stock) return 0;
    const price = Number(stock.salesPrice) || 0;
    if (!salesPriceIncludesTax(stock)) return price;
    const rate = rateOf(stock);
    return rate > 0 ? roundUnitPrice(price / (1 + rate / 100)) : price;
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'stockPricing.netSalesPrice');
    return Number(stock?.salesPrice) || 0;
  }
}

/** Kasada, sahada ve etikette kullanılacak KDV dahil satış fiyatı */
export function grossSalesPrice(stock: PricedStock | null | undefined): number {
  try {
    if (!stock) return 0;
    const price = Number(stock.salesPrice) || 0;
    if (salesPriceIncludesTax(stock)) return price;
    const rate = rateOf(stock);
    return rate > 0 ? Math.round(price * (1 + rate / 100) * 100) / 100 : price;
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'stockPricing.grossSalesPrice');
    return Number(stock?.salesPrice) || 0;
  }
}

/** Kısa açıklama: "KDV dahil" / "KDV hariç" */
export function salesPriceTaxLabel(stock: PricedStock | null | undefined): string {
  return salesPriceIncludesTax(stock) ? 'KDV dahil' : 'KDV hariç';
}

/** Her stok için müşterinin aynı para birimindeki son kayıtlı satış birim fiyatı. */
export function lastCustomerSalePrices(
  transactions: readonly Transaction[],
  cariId: string | undefined,
  currency: NonNullable<Transaction['currency']>,
): ReadonlyMap<string, { net: number; gross: number }> {
  const prices = new Map<string, { net: number; gross: number }>();
  if (!cariId) return prices;

  try {
    const sales = transactions
      .filter(tx => tx.cariId === cariId && tx.type === 'sale' && !tx.isOpeningBalance && (tx.currency || 'TRY') === currency)
      .sort((a, b) => compareTransactions(b, a));

    for (const sale of sales) {
      // Eski POS fişlerinde price alanı da KDV dahil kaydedilir.
      const isPosSale = /^POS-/i.test(sale.invoiceNo || '');
      for (const line of [...(sale.items || [])].reverse()) {
        if (!line.stockId || prices.has(line.stockId) || !Number.isFinite(line.price) || line.price < 0) continue;
        const taxFactor = 1 + rateOf(line) / 100;
        prices.set(line.stockId, isPosSale
          ? { net: roundUnitPrice(line.price / taxFactor), gross: line.price }
          : { net: line.price, gross: Math.round(line.price * taxFactor * 100) / 100 });
      }
    }
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'stockPricing.lastCustomerSalePrices');
  }

  return prices;
}
