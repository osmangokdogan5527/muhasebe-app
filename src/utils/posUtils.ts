import { grossSalesPrice } from './stockPricing';
import { Stock } from '../types';
import { PosCartItem, PosCurrency, PosPaymentSplit } from '../types/pos';
import { logError } from './errorLogger';
import { formatDateISO } from './dateUtils';

/**
 * Barkod veya Arama Terimine göre stok bulur
 */
export function findStockByBarcodeOrSearch(stocks: Stock[], searchTerm: string): Stock | null {
  try {
    if (!searchTerm || !searchTerm.trim()) return null;
    const cleanTerm = searchTerm.trim().toLowerCase();

    // 1. Birebir Barkod Eşleşmesi
    const exactBarcode = stocks.find(s => s.barcode && s.barcode.trim().toLowerCase() === cleanTerm);
    if (exactBarcode) return exactBarcode;

    // 2. Birebir Stok Kodu Eşleşmesi
    const exactCode = stocks.find(s => s.code && s.code.trim().toLowerCase() === cleanTerm);
    if (exactCode) return exactCode;

    // 3. Stok Adı İçerenler
    const matchName = stocks.find(s => s.name && s.name.toLowerCase().includes(cleanTerm));
    if (matchName) return matchName;

    return null;
  } catch (err: any) {
    logError(err, 'posUtils:findStockByBarcodeOrSearch');
    return null;
  }
}

/**
 * Satır toplamını KDV ve İskonto dahil hesaplar
 */
export function calculateLineTotal(unitPrice: number, quantity: number, discountRate: number = 0): {
  discountAmount: number;
  totalLine: number;
} {
  const gross = unitPrice * quantity;
  const discountAmount = (gross * discountRate) / 100;
  const totalLine = Math.max(0, gross - discountAmount);
  return { discountAmount, totalLine };
}

export const POS_CURRENCY_SYMBOL: Record<PosCurrency, string> = { TRY: '₺', USD: '$', EUR: '€' };

export function posListPrice(stock: Stock, currency: PosCurrency, rateInput: string): number | undefined {
  const price = grossSalesPrice(stock);
  if (currency === 'TRY' || price === 0) return price;
  const rate = Number(rateInput.trim().replace(',', '.'));
  if (!Number.isFinite(rate) || rate <= 0) return undefined;
  const converted = Math.round(price / rate * 100) / 100;
  return Number.isFinite(converted) ? converted : undefined;
}

/** Yeni fiyatları uygular, aynı para birimindeki elle girilmiş fiyatları korur. */
export function repricePosCart(
  items: PosCartItem[],
  stocks: readonly Stock[],
  prices: ReadonlyMap<string, { gross: number }>,
  currency: PosCurrency,
  rateInput: string,
  currencyChanged = false,
): PosCartItem[] {
  return items.map(item => {
    if (item.priceManuallyEdited && !currencyChanged) return item;
    const stock = stocks.find(candidate => candidate.id === item.stockId);
    const price = prices.get(item.stockId)?.gross ?? (stock ? posListPrice(stock, currency, rateInput) : undefined);
    const unitPrice = price ?? 0;
    return {
      ...item, unitPrice, needsUnitPrice: price === undefined, priceManuallyEdited: false,
      ...calculateLineTotal(unitPrice, item.quantity, item.discountRate),
    };
  });
}

/**
 * Benzersiz Fiş Numarası Üretir (Örn: POS-20261101-003015-A7K2)
 * Tarih + saat (saniye) + 4 karakterlik rastgele ek: aynı saniyede iki satış olsa bile
 * çakışma ihtimali ~1/1,7 milyondur (eski 4 haneli rastgele sayıda günde 100 satışta ~%40'tı).
 */
export function generateReceiptNo(): string {
  const now = new Date();
  const dateStr = formatDateISO(now).replace(/-/g, '');
  const timeStr = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('');
  const randomSuffix = Math.floor(Math.random() * 36 ** 4).toString(36).toUpperCase().padStart(4, '0');
  return `POS-${dateStr}-${timeStr}-${randomSuffix}`;
}

/**
 * Sepet genel özetini ve KDV dağılımını hesaplar
 */
export function calculateCartSummary(
  items: PosCartItem[],
  generalDiscountVal: number = 0,
  discountMode: 'percent' | 'amount' | 'target' = 'percent',
  globalTaxRate: number = 0
) {
  try {
    let rawTotal = 0;
    let totalLineDiscount = 0;

    items.forEach((item) => {
      const lineGross = item.unitPrice * item.quantity;
      rawTotal += lineGross;
      totalLineDiscount += item.discountAmount || 0;
    });

    const subtotalAfterLineDiscounts = Math.max(0, rawTotal - totalLineDiscount);

    // Genel İskonto Hesaplama
    let generalDiscountAmount = 0;
    const val = typeof generalDiscountVal === 'number' ? generalDiscountVal : Number(generalDiscountVal) || 0;

    if (discountMode === 'percent') {
      const rate = Math.min(100, Math.max(0, val));
      generalDiscountAmount = (subtotalAfterLineDiscounts * rate) / 100;
    } else if (discountMode === 'amount') {
      generalDiscountAmount = Math.min(subtotalAfterLineDiscounts, Math.max(0, val));
    } else if (discountMode === 'target') {
      // Alınması Gereken Tutar (Net Ödenecek)
      const target = Math.max(0, val);
      if (target > 0 && target < subtotalAfterLineDiscounts) {
        generalDiscountAmount = subtotalAfterLineDiscounts - target;
      } else {
        generalDiscountAmount = 0;
      }
    }

    const grandTotal = Math.max(0, subtotalAfterLineDiscounts - generalDiscountAmount);
    const totalDiscount = totalLineDiscount + generalDiscountAmount;

    // KDV Hesaplama (Varsayılan %0 KDV)
    let totalTax = 0;
    if (globalTaxRate > 0) {
      totalTax = grandTotal - grandTotal / (1 + globalTaxRate / 100);
    }

    const taxBase = grandTotal - totalTax;

    return {
      rawTotal,
      totalLineDiscount,
      generalDiscountAmount,
      totalDiscount,
      subtotalAfterLineDiscounts,
      taxBase: Number(taxBase.toFixed(2)),
      totalTax: Number(totalTax.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  } catch (err: any) {
    logError(err, 'posUtils:calculateCartSummary');
    return {
      rawTotal: 0,
      totalLineDiscount: 0,
      generalDiscountAmount: 0,
      totalDiscount: 0,
      subtotalAfterLineDiscounts: 0,
      taxBase: 0,
      totalTax: 0,
      grandTotal: 0,
    };
  }
}

/**
 * Parçalı ödemedeki kalan borcu ve para üstünü hesaplar
 */
export function calculatePaymentBalance(grandTotal: number, payment: PosPaymentSplit) {
  const totalPaid = (payment.cashAmount || 0) + (payment.posAmount || 0) + (payment.openAccountAmount || 0);
  const remaining = Math.max(0, Number((grandTotal - totalPaid).toFixed(2)));
  
  // Nakit ödemedeki iade verilecek para üstü
  const changeGiven = payment.cashReceived > payment.cashAmount
    ? Number((payment.cashReceived - payment.cashAmount).toFixed(2))
    : 0;

  return {
    totalPaid: Number(totalPaid.toFixed(2)),
    remaining,
    isFullyPaid: remaining <= 0.01,
    changeGiven
  };
}
