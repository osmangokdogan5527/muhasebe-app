import React, { useMemo, useState, Suspense } from 'react';
import { lazyWithReload } from '../../utils/lazyWithReload';
import { Minus, Plus, Trash2, Package, User, Banknote, CreditCard, BookOpen, CheckCircle2, ShoppingCart, ChevronRight, FileText, Eye, EyeOff } from 'lucide-react';
import { formatQuantity, formatNumber } from '../../pdf/format';
import { Cari, Stock, BankAccount, Transaction } from '../../types';
import { PosCartItem, PosPaymentSplit, PosSaleInput, PosSaleSummary } from '../../types/pos';
import { calculateLineTotal, calculateCartSummary, findStockByBarcodeOrSearch, generateReceiptNo, repricePosCart, posListPrice, POS_CURRENCY_SYMBOL } from '../../utils/posUtils';
import { parseScannedQrCode } from '../../utils/formatters';
import { getTodayISO } from '../../utils/dateUtils';
import { logError } from '../../utils/errorLogger';
import { QuantityInput } from '../common/QuantityInput';
import { ReceiptPdfModal, ReceiptInvoiceSource, invoiceSourceFromSummary } from '../pdf/ReceiptPdfModal';
import { ReceiptSaleData, receiptDataFromPosSummary } from '../../pdf/posReceiptPdf';
import { Card, SectionTitle, PrimaryButton, SegmentedControl, SearchBox, EmptyState, CariPickerSheet, formatMoney, norm, parseAmount } from './fieldUi';
import { grossSalesPrice, lastCustomerSalePrices } from '../../utils/stockPricing';
import { checkCreditLimit, confirmCreditLimit } from '../../utils/creditLimit';
import { QuickCariModal } from '../common/QuickCariModal';
import { roundMoney } from '../../utils/invoiceMath';

// Kamera/barkod kütüphanesi büyük olduğu için tarayıcı ilk açıldığında indirilir
const BarcodeScannerModal = lazyWithReload(() => import('../BarcodeScannerModal'));

interface FieldSaleProps {
  stoklar: Stock[];
  islemler: Transaction[];
  cariler: Cari[];
  bankAccounts: BankAccount[];
  presetCari: Cari | null;
  onPresetConsumed: () => void;
  onCompleteSale: (sale: PosSaleInput) => Promise<boolean>;
  showToast: (text: string | null, type?: 'success' | 'error' | 'info') => void;
}

type PayMethod = 'cash' | 'card' | 'credit';

export const FieldSale: React.FC<FieldSaleProps> = ({ stoklar, islemler, cariler, bankAccounts, presetCari, onPresetConsumed, onCompleteSale, showToast }) => {
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [cari, setCari] = useState<Cari | null>(null);
  /** Müşteri bakiyesi varsayılan gizli; göz simgesiyle o an için açılır */
  const [showCariBalance, setShowCariBalance] = useState(false);
  React.useEffect(() => { setShowCariBalance(false); }, [cari?.id]);
  const [payMethod, setPayMethod] = useState<PayMethod>('cash');
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCariPickerOpen, setIsCariPickerOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastSale, setLastSale] = useState<{ receiptNo: string; total: number; cariName: string; receipt: ReceiptSaleData; invoice?: ReceiptInvoiceSource } | null>(null);
  const [isReceiptOpen, setIsReceiptOpen] = useState(false);
  // Veresiyede peşin alınan (nakit) kısım; kalanı açık hesaba yazılır
  const [downPaymentText, setDownPaymentText] = useState('');
  const [quickCariName, setQuickCariName] = useState<string | null>(null);
  // Seçili carinin güncel hâli (bakiye başka cihazdan değişmiş olabilir)
  const liveCari = useMemo(() => (cari ? cariler.find(c => c.id === cari.id) || cari : null), [cari, cariler]);

  const currency = cari?.currency || 'TRY';
  const symbol = POS_CURRENCY_SYMBOL[currency];
  const [rateInput, setRateInput] = useState('');
  const lastPrices = useMemo(() => lastCustomerSalePrices(islemler, cari?.id, currency), [islemler, cari?.id, currency]);

  const selectCari = React.useCallback((nextCari: Cari | null) => {
    setCari(nextCari);
    if (nextCari?.id === cari?.id) return;
    const nextCurrency = nextCari?.currency || 'TRY';
    const currencyChanged = nextCurrency !== currency;
    const rate = currencyChanged ? '' : rateInput;
    const prices = lastCustomerSalePrices(islemler, nextCari?.id, nextCurrency);
    setRateInput(rate);
    if (currencyChanged) setDownPaymentText('');
    setCart(items => repricePosCart(items, stoklar, prices, nextCurrency, rate, currencyChanged));
  }, [cari?.id, currency, rateInput, islemler, stoklar]);

  const updateRate = (value: string) => {
    setRateInput(value);
    setCart(items => repricePosCart(items, stoklar, lastPrices, currency, value));
  };

  // Cari ekranından "Satış Yap" ile gelindiyse cariyi seç
  React.useEffect(() => {
    if (presetCari) {
      selectCari(presetCari);
      setPayMethod('credit');
      onPresetConsumed();
    }
  }, [presetCari, onPresetConsumed, selectCari]);

  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return [];
    return stoklar
      .filter(s => norm(s.name).includes(q) || norm(s.code).includes(q) || norm(s.barcode || '').includes(q))
      .slice(0, 20);
  }, [stoklar, query]);

  const summary = calculateCartSummary(cart, 0, 'percent', 0);
  const cardAccount = bankAccounts.find(a => a.type === 'pos' && a.currency === currency && !a.archived)
    || bankAccounts.find(a => a.type === 'banka' && a.currency === currency && !a.archived);

  const addToCart = (stock: Stock) => {
    try {
      setLastSale(null);
      setCart(prev => {
        const existing = prev.find(item => item.stockId === stock.id);
        if (existing) {
          return prev.map(item => {
            if (item.stockId !== stock.id) return item;
            const quantity = item.quantity + 1;
            const { discountAmount, totalLine } = calculateLineTotal(item.unitPrice, quantity, item.discountRate);
            return { ...item, quantity, discountAmount, totalLine };
          });
        }
        const price = lastPrices.get(stock.id)?.gross ?? posListPrice(stock, currency, rateInput);
        const unitPrice = price ?? 0;
        const { discountAmount, totalLine } = calculateLineTotal(unitPrice, 1, 0);
        return [...prev, {
          id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          stockId: stock.id,
          stockCode: stock.code,
          stockName: stock.name,
          unit: stock.unit || 'Adet',
          unitPrice,
          needsUnitPrice: price === undefined,
          taxRate: 0, // KDV zorunlu değil: saha satışında fiyat etiketteki gibidir
          quantity: 1,
          discountRate: 0,
          discountAmount,
          totalLine,
          barcode: stock.barcode,
          imageUrl: stock.imageUrl,
        }];
      });
      setQuery('');
    } catch (err: any) {
      logError(err instanceof Error ? err : new Error(String(err)), 'FieldSale.addToCart');
    }
  };

  /** +/- ile miktar değiştirir; sıfıra/eksiye düşecekse miktar korunur (masaüstü kasa ile aynı). Silmek için removeFromCart. */
  const changeQuantity = (id: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.id !== id) return item;
      const quantity = Math.round((item.quantity + delta) * 1000) / 1000;
      if (quantity <= 0) return item;
      const { discountAmount, totalLine } = calculateLineTotal(item.unitPrice, quantity, item.discountRate);
      return { ...item, quantity, discountAmount, totalLine };
    }));
  };

  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(item => item.id !== id));
  };

  /** Adet kutusuna doğrudan yazılan miktar (0 ya da geçersizse değişmez; silmek için çöp kutusu) */
  const setQuantity = (id: string, value: number) => {
    if (!Number.isFinite(value) || value <= 0) return;
    const quantity = Math.round(value * 1000) / 1000;
    setCart(prev => prev.map(item => {
      if (item.id !== id) return item;
      const { discountAmount, totalLine } = calculateLineTotal(item.unitPrice, quantity, item.discountRate);
      return { ...item, quantity, discountAmount, totalLine };
    }));
  };

  /** Bu satıştaki birim fiyatı değiştirir (stok kartındaki fiyat değişmez) */
  const setUnitPrice = (id: string, value: number) => {
    if (!Number.isFinite(value) || value < 0) return;
    const unitPrice = Math.round(value * 100) / 100;
    setCart(prev => prev.map(item => {
      if (item.id !== id || (item.unitPrice === unitPrice && !item.needsUnitPrice)) return item;
      const { discountAmount, totalLine } = calculateLineTotal(unitPrice, item.quantity, item.discountRate);
      return { ...item, unitPrice, priceManuallyEdited: true, needsUnitPrice: false, discountAmount, totalLine };
    }));
  };

  const handleScan = (code: string) => {
    const parsed = parseScannedQrCode(code);
    const stock = findStockByBarcodeOrSearch(stoklar, parsed);
    if (stock) {
      addToCart(stock);
      showToast(`${stock.name} sepete eklendi.`, 'success');
    } else {
      showToast(`"${parsed}" barkodlu ürün bulunamadı.`, 'error');
    }
  };

  const handleComplete = async () => {
    if (cart.length === 0 || isProcessing) return;
    if (cart.some(item => item.needsUnitPrice)) {
      showToast(`Satışı kaydetmeden önce ${currency} birim fiyatlarını veya TL kurunu girin.`, 'error');
      return;
    }
    if (payMethod === 'credit' && !liveCari) {
      setIsCariPickerOpen(true);
      return;
    }
    if (payMethod === 'card' && !cardAccount) {
      showToast(`Kartla satış için Kasa ekranından ${currency} POS veya banka hesabı tanımlayın.`, 'error');
      return;
    }
    const total = summary.grandTotal;
    const downPayment = payMethod === 'credit' ? Math.min(total, Math.max(0, roundMoney(parseAmount(downPaymentText)))) : 0;
    const openAmount = payMethod === 'credit' ? roundMoney(total - downPayment) : 0;
    const split: PosPaymentSplit = {
      cashAmount: payMethod === 'cash' ? total : downPayment,
      cashReceived: payMethod === 'cash' ? total : downPayment,
      changeGiven: 0,
      posAmount: payMethod === 'card' ? total : 0,
      posAccountId: payMethod === 'card' ? cardAccount?.id : undefined,
      openAccountAmount: openAmount,
    };
    if (openAmount > 0.004 && !(await confirmCreditLimit(liveCari, openAmount))) return;
    const balanceBefore = Number(liveCari?.balance) || 0;
    setIsProcessing(true);
    try {
      const receiptNo = generateReceiptNo();
      const cariName = liveCari ? liveCari.name : 'Perakende Müşteri';
      const saleData: PosSaleInput = {
        receiptNo,
        currency,
        cariId: liveCari?.id,
        cariName,
        items: cart,
        paymentSplit: split,
        grandTotal: total,
        subtotal: summary.subtotalAfterLineDiscounts,
        totalTax: summary.totalTax,
        totalDiscount: summary.totalDiscount,
        date: getTodayISO(),
      };
      const ok = await onCompleteSale(saleData);
      if (ok) {
        const summaryForDocs: PosSaleSummary = {
          ...saleData,
          time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
          credit: openAmount > 0.004 && liveCari
            ? { amount: openAmount, balanceBefore, balanceAfter: roundMoney(balanceBefore + openAmount) }
            : undefined,
        };
        const receipt = receiptDataFromPosSummary(summaryForDocs);
        setLastSale({ receiptNo, total, cariName, receipt, invoice: invoiceSourceFromSummary(summaryForDocs, cariler) });
        setCart([]);
        setCari(null);
        setRateInput('');
        setPayMethod('cash');
        setDownPaymentText('');
      }
    } catch (err: any) {
      logError(err instanceof Error ? err : new Error(String(err)), 'FieldSale.handleComplete');
      showToast('Satış kaydedilemedi: ' + (err?.message || err), 'error');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      {currency !== 'TRY' && (
        <label className="block px-2 text-xs font-bold text-white">
          1 {currency} kaç TL?
          <input type="text" inputMode="decimal" value={rateInput} onChange={event => updateRate(event.target.value)}
            className="ml-2 w-24 rounded border border-white/20 bg-slate-900 px-2 py-1" placeholder="Örn. 40" />
          <span className="mt-1 block font-normal">Kur liste fiyatını çevirir. Birim fiyatı doğrudan {currency} olarak da girebilirsin.</span>
        </label>
      )}
      <SearchBox value={query} onChange={setQuery} placeholder="Ürün adı, kod veya barkod..." onScan={() => setIsScannerOpen(true)} />

      {query && (
        <div className="space-y-2">
          {results.map(stock => (
            <Card key={stock.id} onClick={() => addToCart(stock)} className="!p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold text-white truncate">{stock.name}</div>
                <div className={`text-[11px] ${stock.quantity <= stock.minQuantity ? 'text-amber-400' : 'text-slate-500'}`}>
                  Stok: {formatQuantity(stock.quantity)} {stock.unit} • {stock.code}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-bold text-white tabular-nums">{formatMoney(grossSalesPrice(stock))}</span>
                <Plus size={18} className="text-[color:var(--accent-400,#38bdf8)]" />
              </div>
            </Card>
          ))}
          {results.length === 0 && <EmptyState icon={<Package size={28} />} text="Ürün bulunamadı." />}
        </div>
      )}

      {lastSale && cart.length === 0 && (
        <Card className="!border-emerald-500/30 !bg-emerald-500/10 flex items-center gap-3">
          <CheckCircle2 size={28} className="text-emerald-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-white">Satış tamamlandı — {formatMoney(lastSale.total, lastSale.receipt.currency)}</div>
            <div className="sale-done-meta mt-1 space-y-0.5 text-xs">
              <div className="text-white/80 font-semibold truncate">{lastSale.cariName}</div>
              <div className="text-white/70 tabular-nums break-words">Fiş No: <span className="font-semibold text-white/80">{lastSale.receiptNo}</span></div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsReceiptOpen(true)}
            className="shrink-0 flex items-center gap-1.5 rounded-xl bg-white/10 border border-white/15 px-3 py-2 text-xs font-bold text-white cursor-pointer"
          >
            <FileText size={15} /> Fiş
          </button>
        </Card>
      )}
      {lastSale && isReceiptOpen && (
        <ReceiptPdfModal data={lastSale.receipt} invoice={lastSale.invoice} title="Satış Belgesi" onClose={() => setIsReceiptOpen(false)} />
      )}

      <div>
        <SectionTitle right={cart.length > 0 && (
          <button type="button" onClick={() => setCart([])} className="text-[11px] font-bold text-rose-400 cursor-pointer">Sepeti Boşalt</button>
        )}>Sepet ({cart.length})</SectionTitle>
        {cart.length === 0 ? (
          <EmptyState icon={<ShoppingCart size={30} />} text="Ürün arayın veya barkod okutun." />
        ) : (
          <div className="space-y-2">
            {cart.map(item => {
              const stock = stoklar.find(s => s.id === item.stockId);
              const overStock = stock && item.quantity > stock.quantity;
              return (
                <Card key={item.id} className="!p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{item.stockName}</div>
                      {/* Birim fiyat bu satış için değiştirilebilir. */}
                      <div className="mt-1 flex items-center gap-1.5 text-[12px] text-slate-400">
                        <label className="price-edit flex items-center gap-1 rounded-lg border border-white/10 bg-black/20 pl-2 pr-1 focus-within:border-[color:var(--accent-400,#38bdf8)]">
                          <span className="text-slate-400">{symbol}</span>
                          <QuantityInput
                            value={item.unitPrice}
                            onCommit={(v) => setUnitPrice(item.id, v)}
                            allowZero={!item.needsUnitPrice}
                            formatDisplay={(v) => formatNumber(v, 2)}
                            label={`${item.stockName} birim fiyatı`}
                            title="Birim fiyatı değiştirmek için dokunun"
                            className="unit-price-input w-[72px] bg-transparent py-1 text-[13px] font-semibold text-white tabular-nums outline-none"
                          />
                        </label>
                        <span>/ {item.unit}</span>
                      </div>
                      {item.needsUnitPrice && <p className="text-xs text-amber-400">Birim fiyat veya TL kuru girin.</p>}
                      {currency === 'TRY' && stock && Math.abs(grossSalesPrice(stock) - item.unitPrice) > 0.004 && (
                        <button
                          type="button"
                          onClick={() => setUnitPrice(item.id, grossSalesPrice(stock))}
                          className="text-[11px] text-slate-500 underline decoration-dotted cursor-pointer"
                        >
                          Liste fiyatı {formatMoney(grossSalesPrice(stock))} · geri al
                        </button>
                      )}
                      {overStock && <div className="text-[11px] text-amber-400">Stokta {formatQuantity(stock!.quantity)} {item.unit} var</div>}
                    </div>
                    <span className="text-sm font-bold text-white tabular-nums shrink-0">{formatMoney(item.totalLine, currency)}</span>
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <div className="flex items-center gap-1 rounded-xl bg-black/30 border border-white/10">
                      <button type="button" onClick={() => changeQuantity(item.id, -1)} className="p-2.5 text-white cursor-pointer" aria-label="Azalt"><Minus size={16} /></button>
                      <QuantityInput value={item.quantity} onCommit={(v) => setQuantity(item.id, v)} label={`${item.stockName} miktarı`} className="qty-input w-16 bg-transparent text-center text-sm font-bold text-white tabular-nums outline-none rounded-lg focus:bg-white/10 py-1.5" />
                      <button type="button" onClick={() => changeQuantity(item.id, 1)} className="p-2.5 text-white cursor-pointer" aria-label="Artır"><Plus size={16} /></button>
                    </div>
                    <button type="button" onClick={() => removeFromCart(item.id)} className="p-2.5 text-rose-400 cursor-pointer" aria-label="Kaldır"><Trash2 size={17} /></button>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      {cart.length > 0 && (
        <div className="space-y-3">
          <Card onClick={() => setIsCariPickerOpen(true)} className="!p-3 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <User size={18} className="text-slate-400" />
              <div>
                <div className="text-[11px] text-slate-500">Müşteri</div>
                <div className="text-sm font-semibold text-white">{liveCari ? liveCari.name : 'Perakende Müşteri'}</div>
              </div>
            </div>
            <ChevronRight size={18} className="text-slate-500" />
          </Card>

          <SegmentedControl<PayMethod>
            value={payMethod}
            onChange={setPayMethod}
            options={[
              { value: 'cash', label: 'Nakit', icon: <Banknote size={15} /> },
              { value: 'card', label: 'Kart', icon: <CreditCard size={15} /> },
              { value: 'credit', label: 'Veresiye', icon: <BookOpen size={15} /> },
            ]}
          />
          {payMethod === 'credit' && !liveCari && <p className="text-[11px] text-amber-400 -mt-1">Veresiye satış için müşteri seçin ya da yeni müşteri ekleyin.</p>}

          {liveCari && (() => {
            const downPayment = payMethod === 'credit' ? Math.min(summary.grandTotal, Math.max(0, parseAmount(downPaymentText))) : 0;
            const openAmount = payMethod === 'credit' ? roundMoney(summary.grandTotal - downPayment) : 0;
            const credit = checkCreditLimit(liveCari, openAmount);
            const cur = liveCari.currency;
            return (
              <Card className="!p-3 space-y-2" >
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div>
                    <div className="text-slate-500 flex items-center gap-1.5">
                      <span>Mevcut bakiye</span>
                      <button
                        type="button"
                        id="field-toggle-cari-balance"
                        onClick={() => setShowCariBalance((v) => !v)}
                        className="p-1 -m-1 rounded text-slate-400 cursor-pointer"
                        aria-label={showCariBalance ? 'Bakiyeyi gizle' : 'Bakiyeyi göster'}
                      >
                        {showCariBalance ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                    </div>
                    <div className={`text-sm font-bold tabular-nums ${!showCariBalance ? 'text-slate-400' : credit.balanceBefore > 0.004 ? 'text-rose-400' : credit.balanceBefore < -0.004 ? 'text-emerald-400' : 'text-slate-300'}`}>
                      {showCariBalance ? `${formatMoney(Math.abs(credit.balanceBefore), cur)} ${credit.balanceBefore > 0.004 ? 'Borç' : credit.balanceBefore < -0.004 ? 'Alacak' : ''}` : '••••••'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Veresiye limiti</div>
                    <div className="text-sm font-bold text-white tabular-nums">{credit.limit === null ? 'Sınırsız' : showCariBalance ? formatMoney(credit.limit, cur) : '••••••'}</div>
                  </div>
                </div>
                {payMethod === 'credit' && (
                  <>
                    <label className="block">
                      <span className="block text-[11px] text-slate-500 mb-1">Peşin alınan (nakit, isteğe bağlı)</span>
                      <input
                        id="field-down-payment"
                        inputMode="decimal"
                        value={downPaymentText}
                        onChange={(e) => setDownPaymentText(e.target.value)}
                        placeholder="0,00"
                        className="w-full rounded-xl bg-black/30 border border-white/10 px-3 py-2.5 text-base font-bold text-white tabular-nums outline-none"
                      />
                    </label>
                    <div className={`rounded-xl px-3 py-2 text-[12px] font-semibold ${credit.exceeded ? 'bg-rose-500/15 text-rose-300' : 'bg-white/[0.04] text-slate-300'}`}>
                      Veresiye: <span className="font-bold tabular-nums">{formatMoney(openAmount, cur)}</span> • Yeni bakiye: <span className="font-bold tabular-nums">{showCariBalance ? formatMoney(credit.balanceAfter, cur) : '••••••'}</span>
                      {credit.exceeded && <span className="block">{showCariBalance ? `Limit ${formatMoney(credit.overBy, cur)} aşılıyor` : 'Veresiye limiti aşılıyor'} — onay istenecek.</span>}
                    </div>
                  </>
                )}
              </Card>
            );
          })()}

          <div className="flex items-end justify-between px-1">
            <span className="text-sm text-slate-400">Toplam</span>
            <span className="text-3xl font-black text-white tabular-nums">{formatMoney(summary.grandTotal, currency)}</span>
          </div>
          <PrimaryButton type="button" onClick={handleComplete} disabled={isProcessing}>
            {isProcessing ? 'Kaydediliyor...' : `Satışı Tamamla • ${formatMoney(summary.grandTotal, currency)}`}
          </PrimaryButton>
        </div>
      )}

      {isScannerOpen && (
        <Suspense fallback={null}>
        <BarcodeScannerModal isOpen={isScannerOpen} onClose={() => setIsScannerOpen(false)} onScan={handleScan} title="Ürün Barkodu Okut" multiScan />
        </Suspense>
      )}
      <CariPickerSheet
        isOpen={isCariPickerOpen}
        cariler={cariler}
        allowNone={payMethod !== 'credit'}
        onSelect={selectCari}
        onClose={() => setIsCariPickerOpen(false)}
        title="Müşteri Seçin"
        onCreateNew={(name) => setQuickCariName(name)}
        hideBalance
      />
      {quickCariName !== null && (
        <QuickCariModal
          initialName={quickCariName}
          existingCount={cariler.length}
          onClose={() => setQuickCariName(null)}
          onCreated={(created) => {
            selectCari(created);
            setQuickCariName(null);
            showToast(`${created.name} eklendi ve seçildi.`, 'success');
          }}
        />
      )}
    </div>
  );
};
