import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Stock, Cari, BankAccount, Transaction } from '../../types';
import { PosCartItem, PosPaymentSplit, PosParkedSale, PosSaleInput, PosSaleSummary } from '../../types/pos';
import { PosProductCatalog } from './PosProductCatalog';
import { PosCartTable } from './PosCartTable';
import { PosSplitPaymentModal } from './PosSplitPaymentModal';
import { ReceiptPdfModal, ReceiptInvoiceSource, invoiceSourceFromSummary } from '../pdf/ReceiptPdfModal';
import { receiptDataFromPosSummary } from '../../pdf/posReceiptPdf';
import { PosParkedSalesModal } from './PosParkedSalesModal';
import { findStockByBarcodeOrSearch, calculateLineTotal, calculateCartSummary, generateReceiptNo, repricePosCart, posListPrice, POS_CURRENCY_SYMBOL } from '../../utils/posUtils';
import { ShoppingCart, Zap, DollarSign, CreditCard, User, Clock, CheckCircle2, RotateCcw, Search, Plus, Sparkles, HelpCircle, Percent, BookOpen, UserPlus, Eye, EyeOff } from 'lucide-react';
import { QuickCariModal } from '../common/QuickCariModal';
import { checkCreditLimit, confirmCreditLimit } from '../../utils/creditLimit';
import { logError } from '../../utils/errorLogger';
import { formatDateISO } from '../../utils/dateUtils';
import { APP_VERSION } from '../../constants';
import { confirmDialog, alertDialog } from '../../utils/dialogs';
import { lastCustomerSalePrices } from '../../utils/stockPricing';
import { primaryAccountId, selectableAccounts } from '../../utils/cashAccounts';

interface PosViewProps {
  stocks: Stock[];
  islemler: Transaction[];
  cariler: Cari[];
  bankAccounts: BankAccount[];
  onCompletePosSale: (saleData: PosSaleInput) => Promise<boolean>;
}

export const PosView: React.FC<PosViewProps> = ({
  stocks,
  islemler,
  cariler,
  bankAccounts,
  onCompletePosSale,
}) => {
  // Hızlı müşteri kartı penceresi (veresiye için); null = kapalı
  const [quickCariName, setQuickCariName] = useState<string | null>(null);
  const customerInputRef = useRef<HTMLInputElement>(null);
  // SEPET & MÜŞTERİ STATE'LERİ
  const [cartItems, setCartItems] = useState<PosCartItem[]>([]);
  // Fişe ve satış kaydına yazılan açıklama (isteğe bağlı)
  const [saleNote, setSaleNote] = useState('');
  const [selectedCari, setSelectedCari] = useState<Cari | null>(null);
  /** Satış ekranında müşteri bakiyesi varsayılan gizli; göz simgesiyle o an için açılır */
  const [showCariBalance, setShowCariBalance] = useState(false);
  useEffect(() => { setShowCariBalance(false); }, [selectedCari?.id]);
  const [cariSearchTerm, setCariSearchTerm] = useState<string>('');
  const [isCariDropdownOpen, setIsCariDropdownOpen] = useState<boolean>(false);
  // Seçili carinin güncel hâli (bakiye satış sırasında başka cihazdan değişmiş olabilir)
  const liveCari = useMemo(() => (selectedCari ? cariler.find((c) => c.id === selectedCari.id) || selectedCari : null), [selectedCari, cariler]);

  const currency = selectedCari?.currency || 'TRY';
  const symbol = POS_CURRENCY_SYMBOL[currency];
  const [rateInput, setRateInput] = useState('');
  const lastPrices = useMemo(() => lastCustomerSalePrices(islemler, selectedCari?.id, currency), [islemler, selectedCari?.id, currency]);

  const selectCari = (nextCari: Cari | null) => {
    setSelectedCari(nextCari);
    if (nextCari?.id === selectedCari?.id) return;
    const nextCurrency = nextCari?.currency || 'TRY';
    const currencyChanged = nextCurrency !== currency;
    const rate = currencyChanged ? '' : rateInput;
    const prices = lastCustomerSalePrices(islemler, nextCari?.id, nextCurrency);
    setRateInput(rate);
    if (currencyChanged) setDiscountVal('');
    setCartItems(items => repricePosCart(items, stocks, prices, nextCurrency, rate, currencyChanged));
  };

  const updateRate = (value: string) => {
    setRateInput(value);
    setCartItems(items => repricePosCart(items, stocks, lastPrices, currency, value));
  };

  // ÜRÜN ARAMA & BARKOD
  const [productSearchTerm, setProductSearchTerm] = useState<string>('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // KDV VE İSKONTO STATE'LERİ (VARSAYILAN KDV: %0)
  const [globalTaxRate, setGlobalTaxRate] = useState<number>(0);
  const [discountMode, setDiscountMode] = useState<'percent' | 'amount' | 'target'>('percent');
  const [discountVal, setDiscountVal] = useState<number | string>('');

  // ASKIDAKİ SATIŞLAR (PARKED SALES)
  const [parkedSales, setParkedSales] = useState<PosParkedSale[]>(() => {
    try {
      const saved = localStorage.getItem('storm_pos_parked_sales');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  // MODAL STATE'LERİ
  const [isSplitModalOpen, setIsSplitModalOpen] = useState<boolean>(false);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState<boolean>(false);
  const [isParkedModalOpen, setIsParkedModalOpen] = useState<boolean>(false);
  const [completedSaleSummary, setCompletedSaleSummary] = useState<PosSaleSummary | null>(null);
  // Fiş PDF'i için veri bir kez hazırlanır (POS ekranı yeniden çizildikçe PDF yeniden üretilmesin)
  const completedReceiptData = useMemo(() => (completedSaleSummary ? receiptDataFromPosSummary(completedSaleSummary) : null), [completedSaleSummary]);
  // Aynı satışın fatura (A4 / A5) olarak da alınabilmesi için kayıt karşılığı
  const completedInvoiceSource = useMemo<ReceiptInvoiceSource | undefined>(
    () => (completedSaleSummary ? invoiceSourceFromSummary(completedSaleSummary, cariler) : undefined),
    [completedSaleSummary, cariler],
  );
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // PARKED SALES LOCALSTORAGE KAYIT
  useEffect(() => {
    try {
      localStorage.setItem('storm_pos_parked_sales', JSON.stringify(parkedSales));
    } catch (err: any) {
      logError(err, 'PosView:saveParkedSales');
    }
  }, [parkedSales]);

  // SEPET HESAPLAMASI
  const summary = calculateCartSummary(
    cartItems,
    typeof discountVal === 'number' ? discountVal : Number(discountVal) || 0,
    discountMode,
    globalTaxRate
  );

  // SEPETE ÜRÜN EKLE VEYA MİKTAR ARTTIR
  const handleAddToCart = useCallback((stock: Stock) => {
    try {
      setCartItems((prev) => {
        const existingIndex = prev.findIndex((item) => item.stockId === stock.id);
        if (existingIndex > -1) {
          const updated = [...prev];
          const currentItem = updated[existingIndex];
          const newQty = currentItem.quantity + 1;
          const { discountAmount, totalLine } = calculateLineTotal(
            currentItem.unitPrice,
            newQty,
            currentItem.discountRate
          );
          updated[existingIndex] = {
            ...currentItem,
            quantity: newQty,
            discountAmount,
            totalLine,
          };
          return updated;
        } else {
          const price = lastPrices.get(stock.id)?.gross ?? posListPrice(stock, currency, rateInput);
          const unitPrice = price ?? 0;
          const { discountAmount, totalLine } = calculateLineTotal(unitPrice, 1, 0);
          const newItem: PosCartItem = {
            id: 'item_' + Date.now() + '_' + Math.random().toString(36).substr(2, 4),
            stockId: stock.id,
            stockCode: stock.code,
            stockName: stock.name,
            unit: stock.unit || 'Adet',
            unitPrice,
            priceManuallyEdited: false,
            needsUnitPrice: price === undefined,
            taxRate: (stock.taxRate !== undefined && stock.taxRate !== null) ? stock.taxRate : 0,
            quantity: 1,
            discountRate: 0,
            discountAmount,
            totalLine,
            barcode: stock.barcode,
            imageUrl: stock.imageUrl,
          };
          return [...prev, newItem];
        }
      });
      setProductSearchTerm('');
    } catch (err: any) {
      logError(err, 'PosView:handleAddToCart');
    }
  }, [lastPrices, currency, rateInput]);

  // Klavye kısayolları her zaman güncel sepet, KDV oranı, iskonto ve müşteriyle çalışsın diye
  // işleyiciler her çizimde bu ref'e yazılır (dinleyici yalnızca bir kez bağlanır)
  const shortcutHandlersRef = useRef<{ cash: () => void; pos: () => void; credit: () => void; park: () => void }>({
    cash: () => {}, pos: () => {}, credit: () => {}, park: () => {},
  });

  // BARKOD OKUYUCU DİNLEYİCİSİ (Arama kutusuna hızlı yazılan barkodları algılar)
  useEffect(() => {
    let barcodeBuffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      try {
        // Eğer modal açıksa kısayolları engelle
        if (isSplitModalOpen || isReceiptModalOpen || isParkedModalOpen || quickCariName !== null) return;

        // F1: Arama Kutusuna Odaklan
        if (e.key === 'F1') {
          e.preventDefault();
          searchInputRef.current?.focus();
          return;
        }

        // F2: Hızlı Nakit Satış
        if (e.key === 'F2') {
          e.preventDefault();
          shortcutHandlersRef.current.cash();
          return;
        }

        // F3: Hızlı POS Satış
        if (e.key === 'F3') {
          e.preventDefault();
          shortcutHandlersRef.current.pos();
          return;
        }

        // F4: Parçalı Ödeme Modal
        if (e.key === 'F4') {
          e.preventDefault();
          if (cartItems.length > 0) setIsSplitModalOpen(true);
          return;
        }

        // F5: Veresiye (tamamı açık hesaba)
        if (e.key === 'F5') {
          e.preventDefault();
          shortcutHandlersRef.current.credit();
          return;
        }

        // F8: Askıya Al
        if (e.key === 'F8') {
          e.preventDefault();
          shortcutHandlersRef.current.park();
          return;
        }

        // ESC: Arama / Temizle
        if (e.key === 'Escape') {
          setProductSearchTerm('');
        }
      } catch (err: any) {
        logError(err, 'PosView:handleKeyDown');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [cartItems, isSplitModalOpen, isReceiptModalOpen, isParkedModalOpen, quickCariName, liveCari, summary.grandTotal, isProcessing]);

  // ARAMA METNİ DEĞİŞTİĞİNDE TAM EŞLEŞEN BARKOD VARSA SEPETE AT
  useEffect(() => {
    if (!productSearchTerm.trim()) return;

    const matched = findStockByBarcodeOrSearch(stocks, productSearchTerm);
    // Yalnızca barkod ile tam birebir eşleşme varsa otomatik sepete ekle
    if (matched && matched.barcode && matched.barcode.toLowerCase() === productSearchTerm.trim().toLowerCase()) {
      handleAddToCart(matched);
      setProductSearchTerm('');
    }
  }, [productSearchTerm, stocks, handleAddToCart]);

  // MİKTAR GÜNCELLEME
  const handleUpdateQuantity = (id: string, delta: number) => {
    try {
      setCartItems((prev) =>
        prev
          .map((item) => {
            if (item.id === id) {
              // Ondalıklı miktarlarda (1,80 m) kayan nokta artığı kalmaz; 1'in altına düşecekse miktar korunur
              const stepped = Math.round((item.quantity + delta) * 1000) / 1000;
              const newQty = stepped > 0 ? stepped : item.quantity;
              const { discountAmount, totalLine } = calculateLineTotal(
                item.unitPrice,
                newQty,
                item.discountRate
              );
              return { ...item, quantity: newQty, discountAmount, totalLine };
            }
            return item;
          })
          .filter((item) => item.quantity > 0)
      );
    } catch (err: any) {
      logError(err, 'PosView:handleUpdateQuantity');
    }
  };

  const handleSetQuantity = (id: string, qty: number) => {
    try {
      setCartItems((prev) =>
        prev.map((item) => {
          if (item.id === id) {
            if (!Number.isFinite(qty) || qty <= 0) return item;
            const quantity = Math.round(qty * 1000) / 1000;
            const { discountAmount, totalLine } = calculateLineTotal(
              item.unitPrice,
              quantity,
              item.discountRate
            );
            return { ...item, quantity, discountAmount, totalLine };
          }
          return item;
        })
      );
    } catch (err: any) {
      logError(err, 'PosView:handleSetQuantity');
    }
  };

  // BİRİM FİYAT GÜNCELLEME (Fiyat Değiştirme)
  const handleUpdateUnitPrice = (id: string, newUnitPrice: number) => {
    try {
      setCartItems((prev) =>
        prev.map((item) => {
          if (item.id === id) {
            const price = Math.max(0, newUnitPrice);
            const { discountAmount, totalLine } = calculateLineTotal(
              price,
              item.quantity,
              item.discountRate
            );
            return { ...item, unitPrice: price, priceManuallyEdited: true, needsUnitPrice: false, discountAmount, totalLine };
          }
          return item;
        })
      );
    } catch (err: any) {
      logError(err, 'PosView:handleUpdateUnitPrice');
    }
  };

  // İSKONTO YÜZDESİ GÜNCELLEME
  const handleUpdateDiscount = (id: string, discountRate: number) => {
    try {
      setCartItems((prev) =>
        prev.map((item) => {
          if (item.id === id) {
            const rate = Math.min(100, Math.max(0, discountRate));
            const { discountAmount, totalLine } = calculateLineTotal(
              item.unitPrice,
              item.quantity,
              rate
            );
            return { ...item, discountRate: rate, discountAmount, totalLine };
          }
          return item;
        })
      );
    } catch (err: any) {
      logError(err, 'PosView:handleUpdateDiscount');
    }
  };

  // SATIR SİLME & SEPETİ TEMİZLE
  const handleRemoveItem = (id: string) => {
    setCartItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCart = async () => {
    if (cartItems.length === 0) return;
    if (await confirmDialog('Sepetteki tüm ürünler silinecek. Onaylıyor musunuz?')) {
      setCartItems([]);
      setSelectedCari(null);
      setRateInput('');
      setDiscountVal('');
    }
  };

  // HIZLI NAKİT SATIŞ (F2)
  const handleQuickCashSale = async () => {
    if (cartItems.length === 0 || isProcessing) return;

    const split: PosPaymentSplit = {
      cashAmount: summary.grandTotal,
      cashReceived: summary.grandTotal,
      changeGiven: 0,
      posAmount: 0,
      openAccountAmount: 0,
    };

    await executeSale(split);
  };

  // HIZLI KREDİ KARTI / POS SATIŞ (F3)
  const handleQuickPosSale = async () => {
    if (cartItems.length === 0 || isProcessing) return;

    // Kartlı satış varsayılan POS hesabına yazılır (★; yoksa merkez POS)
    const posAccountId = currency === 'TRY'
      ? primaryAccountId(bankAccounts.filter(account => account.currency === 'TRY'), 'pos')
      : [...selectableAccounts(bankAccounts, 'pos'), ...selectableAccounts(bankAccounts, 'banka')].find(account => account.currency === currency)?.id;

    const split: PosPaymentSplit = {
      cashAmount: 0,
      cashReceived: 0,
      changeGiven: 0,
      posAmount: summary.grandTotal,
      posAccountId,
      openAccountAmount: 0,
    };

    await executeSale(split);
  };

  // VERESİYE SATIŞ (F5): tutarın tamamı seçili müşterinin açık hesabına yazılır
  const handleCreditSale = async () => {
    if (cartItems.length === 0 || isProcessing) return;
    if (!liveCari) {
      await alertDialog({ title: 'Müşteri seçin', message: 'Veresiye satış için önce müşteriyi seçin. Listede yoksa adını yazıp "Yeni müşteri" ile hızlıca ekleyebilirsiniz.' });
      setIsCariDropdownOpen(true);
      setTimeout(() => customerInputRef.current?.focus(), 50);
      return;
    }
    const split: PosPaymentSplit = {
      cashAmount: 0,
      cashReceived: 0,
      changeGiven: 0,
      posAmount: 0,
      openAccountAmount: summary.grandTotal,
    };
    await executeSale(split);
  };

  // ASKIYA AL (F8)
  const handleParkSale = () => {
    try {
      if (cartItems.length === 0) {
        alertDialog('Askıya almak için sepete en az bir ürün eklemelisiniz.');
        return;
      }

      const newParked: PosParkedSale = {
        id: 'park_' + Date.now(),
        createdAt: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
        customerName: selectedCari ? selectedCari.name : 'Perakende Müşteri',
        cariId: selectedCari?.id,
        items: [...cartItems],
        currency,
        rateInput,
        note: saleNote.trim() || undefined,
        totalAmount: summary.grandTotal,
      };

      setParkedSales((prev) => [newParked, ...prev]);
      setCartItems([]);
      setSelectedCari(null);
      setRateInput('');
      setDiscountVal('');
      setSaleNote('');
      alertDialog('Satış başarıyla askıya alındı.');
    } catch (err: any) {
      logError(err, 'PosView:handleParkSale');
    }
  };

  shortcutHandlersRef.current = {
    cash: handleQuickCashSale,
    pos: handleQuickPosSale,
    credit: handleCreditSale,
    park: handleParkSale,
  };

  // ASKIDAKİ SATIŞI GERİ YÜKLE
  const handleRestoreParkedSale = (parked: PosParkedSale) => {
    try {
      const foundCari = cariler.find(c => c.id === parked.cariId) || null;
      if (parked.cariId && !foundCari) {
        void alertDialog('Askıdaki satışın müşterisi bulunamadı.');
        return;
      }
      const nextCurrency = foundCari?.currency || 'TRY';
      const currencyChanged = (parked.currency || 'TRY') !== nextCurrency;
      const rate = currencyChanged ? '' : parked.rateInput || '';
      const items = parked.items.map(item => ({ ...item, priceManuallyEdited: item.priceManuallyEdited ?? true }));
      setCartItems(currencyChanged
        ? repricePosCart(items, stocks, lastCustomerSalePrices(islemler, foundCari?.id, nextCurrency), nextCurrency, rate, true)
        : items);
      setRateInput(rate);
      setDiscountVal('');
      setSaleNote(parked.note || '');
      setSelectedCari(foundCari);
      setParkedSales((prev) => prev.filter((p) => p.id !== parked.id));
      setIsParkedModalOpen(false);
    } catch (err: any) {
      logError(err, 'PosView:handleRestoreParkedSale');
    }
  };

  // SATIŞI GERÇEKLEŞTİR
  const executeSale = async (paymentSplit: PosPaymentSplit) => {
    try {
      if (cartItems.some(item => item.needsUnitPrice)) {
        await alertDialog(`Satışı kaydetmeden önce ${currency} birim fiyatlarını veya TL kurunu girin.`);
        return;
      }
      const openAmount = Number(paymentSplit.openAccountAmount) || 0;
      if (openAmount > 0.004) {
        if (!liveCari) {
          await alertDialog('Açık hesap (veresiye) için müşteri seçilmelidir.');
          return;
        }
        if (!(await confirmCreditLimit(liveCari, openAmount))) return;
      }
      setIsProcessing(true);
      const receiptNo = generateReceiptNo();
      const now = new Date();
      const date = formatDateISO(now);
      const time = now.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });

      const cariName = selectedCari ? selectedCari.name : 'Perakende Müşteri';
      const note = saleNote.trim() || undefined;

      // KDV zorunlu değildir: fiyat etiketteki gibi kalır, KDV yalnızca kasada seçilen orana göre
      // fiyatın içinden ayrılır. Fiş, kayıt ve KDV raporu aynı oranı göstersin diye satırlara da
      // kasada seçilen oran yazılır (stok kartındaki oran POS satışında kullanılmaz).
      const saleItems = cartItems.map((item) => ({ ...item, taxRate: globalTaxRate }));

      const success = await onCompletePosSale({
        receiptNo,
        currency,
        cariId: selectedCari?.id,
        cariName,
        items: saleItems,
        paymentSplit,
        grandTotal: summary.grandTotal,
        subtotal: summary.subtotalAfterLineDiscounts,
        totalTax: summary.totalTax,
        totalDiscount: summary.totalDiscount,
        date,
        note,
      });

      if (success) {
        // Fiş Özetini Hazırla ve Fiş Modalını Aç
        const saleSummary: PosSaleSummary = {
          receiptNo,
          currency,
          date,
          time,
          items: saleItems,
          paymentSplit,
          cariId: selectedCari?.id,
          cariName,
          subtotal: summary.subtotalAfterLineDiscounts,
          totalDiscount: summary.totalDiscount,
          totalTax: summary.totalTax,
          grandTotal: summary.grandTotal,
          note,
          credit: openAmount > 0.004 && liveCari
            ? {
                amount: openAmount,
                balanceBefore: Number(liveCari.balance) || 0,
                balanceAfter: Math.round(((Number(liveCari.balance) || 0) + openAmount) * 100) / 100,
              }
            : undefined,
        };

        setCompletedSaleSummary(saleSummary);
        setIsReceiptModalOpen(true);

        // Sepeti Sıfırla
        setCartItems([]);
        setSelectedCari(null);
        setRateInput('');
        setSaleNote('');
        setDiscountVal('');
        setIsSplitModalOpen(false);
      }
    } catch (err: any) {
      logError(err, 'PosView:executeSale');
      alertDialog('Satış kaydı sırasında bir hata oluştu: ' + (err.message || err));
    } finally {
      setIsProcessing(false);
    }
  };

  // CARİ SÜZGEÇ
  const filteredCariler = cariler.filter((c) =>
    c.name.toLowerCase().includes(cariSearchTerm.toLowerCase()) ||
    c.code.toLowerCase().includes(cariSearchTerm.toLowerCase())
  );

  return (
    <div className="pos-terminal-wrapper flex flex-col min-h-[calc(100vh-4rem)] h-auto overflow-y-auto gap-3.5 animate-fade-in p-1.5 bg-slate-950 rounded-2xl pb-10">
      {/* ÜST TERMİNAL BİLGİ & KISAYOL BAR */}
      <div className="p-3.5 bg-slate-900 border-2 border-slate-700 rounded-2xl shadow-xl flex flex-wrap items-center justify-between gap-3 shrink-0" style={{ backgroundColor: '#0f172a' }}>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-400 flex items-center justify-center text-teal-300 font-bold">
            <ShoppingCart size={20} />
          </div>
          <div>
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <span>HIZLI SATIŞ TERMİNALİ</span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono bg-teal-600 text-white border border-teal-400 font-black shadow-sm">
                v{APP_VERSION} POS Engine
              </span>
            </h2>
            <p className="text-[11px] text-slate-300 font-medium">
              Dokunmatik & Barkod Okuyucu Destekli Perakende Kasasız Satış
            </p>
          </div>
        </div>

        {/* KISAYOLLAR: tek satırlık ipucu + askıdaki satışlar */}
        <div className="flex items-center gap-3 flex-wrap justify-end">
          <span className="pos-shortcut-hint text-[11px] font-semibold text-slate-400 whitespace-nowrap" title="Klavye kısayolları">
            F1 Barkod · F2 Nakit · F3 POS · F4 Parçalı · F5 Veresiye · F8 Askı
          </span>

          <button
            onClick={() => setIsParkedModalOpen(true)}
            className="px-3 py-1.5 rounded-lg font-black flex items-center gap-1.5 cursor-pointer transition-all shadow-md active:scale-95 border"
            style={{ backgroundColor: '#f59e0b', color: '#020617', borderColor: '#fbbf24' }}
          >
            <Clock size={14} style={{ color: '#020617' }} />
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-black" style={{ color: '#020617', backgroundColor: 'rgba(2,6,23,0.25)' }}>
              F8
            </span>
            <span style={{ color: '#020617', fontWeight: 900 }}>Askıdaki Satışlar ({parkedSales.length})</span>
          </button>
        </div>
      </div>

      {/* İKİLİ EKRAN YAPISI */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3.5 min-h-0">
        {/* SOL PANEL: ÜRÜN KATALOĞU VE KASA GÖSTERGESİ / ÖDEME PANELİ */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3.5 min-h-0">
          <PosProductCatalog
            stocks={stocks}
            onAddToCart={handleAddToCart}
            searchTerm={productSearchTerm}
            setSearchTerm={setProductSearchTerm}
            searchInputRef={searchInputRef}
          />

          {/* KASA GÖSTERGESİ VE ÖDEME PANELİ (GÖSTERGE SOL PANEL ALTINA ALINDI) */}
          <div className="p-4 bg-slate-900 rounded-2xl border-2 border-slate-700 shadow-2xl space-y-3.5 shrink-0" style={{ backgroundColor: '#0f172a' }}>
            
            {/* KDV ORANI VE İSKONTO PANELİ */}
            <div className="p-3 bg-slate-950 rounded-xl border border-slate-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-center" style={{ backgroundColor: '#020617' }}>
              {/* 1. KDV SEÇİMİ (VARSAYILAN %0) */}
              <div className="md:col-span-5 space-y-1.5">
                <span className="text-[11px] font-black text-slate-300 uppercase tracking-wider flex items-center gap-1.5" style={{ color: '#cbd5e1' }}>
                  <Percent size={13} className="text-teal-400" style={{ color: '#2dd4bf' }} />
                  KDV Oranı:
                </span>
                <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-lg border border-slate-700">
                  {[0, 1, 10, 20].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => setGlobalTaxRate(rate)}
                      className={`flex-1 py-1 rounded text-[11px] font-mono font-black transition-all cursor-pointer text-center ${
                        globalTaxRate === rate
                          ? 'bg-teal-500 text-slate-950 shadow-md scale-105'
                          : 'text-slate-400 hover:text-white hover:bg-slate-800'
                      }`}
                      style={globalTaxRate === rate ? { backgroundColor: '#2dd4bf', color: '#020617', fontWeight: 900 } : {}}
                    >
                      %{rate}
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. İSKONTO SEÇİMİ (% YÜZDE, ₺ İSKONTO, 🎯 NET ALINACAK TUTAR) */}
              <div className="md:col-span-7 space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-black text-amber-300 uppercase tracking-wider flex items-center gap-1" style={{ color: '#fcd34d' }}>
                    <Sparkles size={14} />
                    İskonto:
                  </span>
                  <div className="flex items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-700">
                    <button
                      type="button"
                      onClick={() => { setDiscountMode('percent'); setDiscountVal(''); }}
                      className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${
                        discountMode === 'percent' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                      }`}
                      style={discountMode === 'percent' ? { backgroundColor: '#f59e0b', color: '#020617', fontWeight: 900 } : {}}
                    >
                      % Yüzde
                    </button>
                    <button
                      type="button"
                      onClick={() => { setDiscountMode('amount'); setDiscountVal(''); }}
                      className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${
                        discountMode === 'amount' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                      }`}
                      style={discountMode === 'amount' ? { backgroundColor: '#f59e0b', color: '#020617', fontWeight: 900 } : {}}
                    >
                      {symbol} İskonto
                    </button>
                    <button
                      type="button"
                      onClick={() => { setDiscountMode('target'); setDiscountVal(''); }}
                      className={`px-2.5 py-1 rounded text-xs font-black transition-all cursor-pointer ${
                        discountMode === 'target' ? 'bg-amber-500 text-slate-950 shadow' : 'text-slate-400 hover:text-white'
                      }`}
                      style={discountMode === 'target' ? { backgroundColor: '#f59e0b', color: '#020617', fontWeight: 900 } : {}}
                    >
                      🎯 Net Tutar
                    </button>
                  </div>
                </div>

                {/* İSKONTO GİRİŞ INPUT'U */}
                <div className="relative flex items-center">
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={discountVal}
                    onChange={(e) => setDiscountVal(e.target.value === '' ? '' : Math.max(0, Number(e.target.value)))}
                    placeholder={
                      discountMode === 'percent'
                        ? 'İskonto % Oranı Giriniz...'
                        : discountMode === 'amount'
                        ? `İskonto tutarı (${currency})`
                        : `Alınacak net tutar (${currency})`
                    }
                    className="w-full pl-3 pr-8 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-white placeholder-slate-500 font-bold focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400"
                    style={{ backgroundColor: '#0f172a', color: '#ffffff' }}
                  />
                  <span className="absolute right-2.5 text-xs font-black font-mono text-amber-400" style={{ color: '#fbbf24' }}>
                    {discountMode === 'percent' ? '%' : symbol}
                  </span>
                </div>
              </div>

            </div>

            {/* HESAPLAMA ÖZETİ & EKRAN GÖSTERGESİ (2 KOLONLU DÜZEN) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center border-y border-slate-800 py-3">
              {/* KALEM DETAYLARI */}
              <div className="space-y-1 text-xs font-mono">
                <div className="flex justify-between text-slate-300 font-bold">
                  <span>Ara Toplam:</span>
                  <span className="text-white" style={{ color: '#ffffff' }}>{symbol}{summary.rawTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>

                {summary.totalDiscount > 0 && (
                  <div className="flex justify-between text-amber-300 font-bold" style={{ color: '#fcd34d' }}>
                    <span>Toplam İskonto:</span>
                    <span>-{symbol}{summary.totalDiscount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                )}

                {globalTaxRate > 0 && (
                  <div className="flex justify-between text-slate-300 font-bold">
                    <span>KDV Matrahı (%{globalTaxRate}):</span>
                    <span className="text-white" style={{ color: '#ffffff' }}>{symbol}{summary.taxBase.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                )}

                {globalTaxRate > 0 && (
                  <div className="flex justify-between text-slate-400 font-bold">
                    <span>KDV Tutarı (%{globalTaxRate}):</span>
                    <span className="text-slate-200">{symbol}{summary.totalTax.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                  </div>
                )}
              </div>

              {/* ANA GENEL TOPLAM GÖSTERGESİ */}
              <div className="bg-slate-950 p-3 rounded-xl border-2 border-teal-500/40 flex flex-col justify-center items-end shadow-inner" style={{ backgroundColor: '#020617' }}>
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                  GENEL TOPLAM (TUTAR)
                </span>
                <span className="text-teal-300 font-black text-3xl font-mono tracking-tight" style={{ color: '#2dd4bf' }}>
                  {symbol}{summary.grandTotal.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>

              </div>
            </div>

            {/* HIZLI AKSİYON ÖDEME BUTONLARI (TEK SATIR 5 BUTON) */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <button
                disabled={cartItems.length === 0 || isProcessing}
                onClick={handleQuickCashSale}
                className="py-3 px-2 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-emerald-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <DollarSign size={16} />
                NAKİT [F2]
              </button>

              <button
                disabled={cartItems.length === 0 || isProcessing}
                onClick={handleQuickPosSale}
                className="py-3 px-2 bg-blue-500 hover:bg-blue-400 disabled:opacity-40 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-blue-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <CreditCard size={16} />
                POS [F3]
              </button>

              <button
                disabled={cartItems.length === 0 || isProcessing}
                onClick={() => setIsSplitModalOpen(true)}
                className="py-3 px-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white font-black rounded-xl text-xs shadow-lg shadow-purple-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Zap size={15} />
                PARÇALI [F4]
              </button>

              <button
                id="pos-btn-credit"
                disabled={cartItems.length === 0 || isProcessing}
                onClick={handleCreditSale}
                title={liveCari ? `${liveCari.name} hesabına veresiye yaz` : 'Veresiye için önce müşteri seçin'}
                className="py-3 px-2 bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white font-black rounded-xl text-xs shadow-lg shadow-rose-600/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <BookOpen size={15} />
                VERESİYE [F5]
              </button>

              <button
                disabled={cartItems.length === 0 || isProcessing}
                onClick={handleParkSale}
                className="py-3 px-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-black rounded-xl text-xs shadow-lg shadow-amber-500/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              >
                <Clock size={15} />
                ASKI [F8]
              </button>
            </div>
          </div>
        </div>

        {/* SAĞ PANEL: SEPET & MÜŞTERİ SEÇİMİ (GENİŞ SEPET TABLOSU) */}
        <div className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3.5 min-h-0">
          {/* 1. MÜŞTERİ / CARİ SEÇİMİ */}
          <div className="p-3.5 bg-slate-900 rounded-2xl border-2 border-slate-700 relative shrink-0 shadow-xl" style={{ backgroundColor: '#0f172a' }}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <label className="text-xs font-black text-white flex items-center gap-1.5 uppercase tracking-wider" style={{ color: '#ffffff' }}>
                <User size={16} className="text-teal-400" style={{ color: '#2dd4bf' }} />
                Müşteri (Cari)
              </label>
              {selectedCari ? (
                <button
                  onClick={() => selectCari(null)}
                  className="text-xs font-black text-amber-300 hover:underline cursor-pointer"
                  style={{ color: '#fcd34d' }}
                >
                  Perakendeye Dön
                </button>
              ) : (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-teal-500/20 text-teal-300 border border-teal-500/40">
                  Perakende Satış
                </span>
              )}
            </div>

            {liveCari ? (() => {
              const credit = checkCreditLimit(liveCari, summary.grandTotal);
              const cur = liveCari.currency || 'TRY';
              const money = (v: number) => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: cur }).format(v);
              return (
                <div className="p-2.5 bg-teal-500/10 border border-teal-400/40 rounded-xl space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h5 className="text-xs font-black text-white truncate" style={{ color: '#ffffff' }}>{liveCari.name}</h5>
                      <span className="text-[11px] text-slate-300 font-mono">{liveCari.code}{liveCari.phone ? ` • ${liveCari.phone}` : ''}</span>
                    </div>
                    <span className="px-2 py-0.5 rounded text-[10px] font-extrabold bg-teal-500/20 text-teal-200 border border-teal-400/50 shrink-0">
                      Seçili Cari
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg bg-slate-950/60 border border-slate-700 px-2 py-1.5">
                      <div className="text-slate-400 font-bold flex items-center justify-between gap-1">
                        <span>Mevcut bakiye</span>
                        <button
                          type="button"
                          id="pos-toggle-cari-balance"
                          onClick={() => setShowCariBalance((v) => !v)}
                          className="p-0.5 rounded text-slate-400 hover:text-white cursor-pointer"
                          aria-label={showCariBalance ? 'Bakiyeyi gizle' : 'Bakiyeyi göster'}
                        >
                          {showCariBalance ? <Eye size={13} /> : <EyeOff size={13} />}
                        </button>
                      </div>
                      <div className={`font-black font-mono ${!showCariBalance ? 'text-slate-400' : credit.balanceBefore > 0 ? 'text-red-400' : credit.balanceBefore < 0 ? 'text-emerald-400' : 'text-slate-300'}`}>
                        {showCariBalance ? `${money(Math.abs(credit.balanceBefore))} ${credit.balanceBefore > 0.004 ? 'Borç' : credit.balanceBefore < -0.004 ? 'Alacak' : ''}` : '••••••'}
                      </div>
                    </div>
                    <div className="rounded-lg bg-slate-950/60 border border-slate-700 px-2 py-1.5">
                      <div className="text-slate-400 font-bold">Veresiye limiti</div>
                      <div className="font-black font-mono text-white">
                        {credit.limit === null ? 'Sınırsız' : showCariBalance ? money(credit.limit) : '••••••'}
                      </div>
                    </div>
                  </div>
                  {cartItems.length > 0 && (
                    <div className={`rounded-lg px-2 py-1.5 text-[11px] font-bold border ${credit.exceeded ? 'bg-red-500/20 border-red-400/50 text-red-400' : 'bg-slate-950/60 border-slate-700 text-slate-300'}`}>
                      Veresiye yazılırsa yeni bakiye: <span className="font-black font-mono">{showCariBalance ? money(credit.balanceAfter) : '••••••'}</span>
                      {credit.exceeded && <span className="block">{showCariBalance ? `Limit ${money(credit.overBy)} aşılıyor` : 'Veresiye limiti aşılıyor'} — satışta uyarı çıkar.</span>}
                    </div>
                  )}
                </div>
              );
            })() : (
              <div className="relative">
                <input
                  ref={customerInputRef}
                  type="text"
                  value={cariSearchTerm}
                  onFocus={() => setIsCariDropdownOpen(true)}
                  onChange={(e) => {
                    setCariSearchTerm(e.target.value);
                    setIsCariDropdownOpen(true);
                  }}
                  placeholder="Müşteri Ara veya 'Perakende Müşteri'..."
                  className="w-full px-3 py-2.5 bg-slate-950 border-2 border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 font-bold focus:outline-none focus:border-teal-400 focus:ring-1 focus:ring-teal-400 transition-all shadow-inner"
                  style={{ backgroundColor: '#020617', color: '#ffffff' }}
                />

                {isCariDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-slate-900 border-2 border-slate-600 rounded-xl shadow-2xl max-h-48 overflow-y-auto custom-scrollbar">
                    <button
                      onClick={() => {
                        selectCari(null);
                        setIsCariDropdownOpen(false);
                      }}
                      className="w-full text-left p-2.5 hover:bg-slate-800 text-xs font-black text-teal-300 border-b border-slate-700 cursor-pointer"
                    >
                      🛒 Perakende Müşteri (Kasasız Anında Satış)
                    </button>
                    <button
                      id="pos-quick-cari"
                      onClick={() => {
                        setIsCariDropdownOpen(false);
                        setQuickCariName(cariSearchTerm.trim());
                      }}
                      className="w-full text-left p-2.5 hover:bg-slate-800 text-xs font-black text-amber-300 border-b border-slate-700 cursor-pointer flex items-center gap-1.5"
                    >
                      <UserPlus size={14} />
                      {cariSearchTerm.trim() ? `"${cariSearchTerm.trim()}" adıyla yeni müşteri ekle` : 'Yeni müşteri ekle'}
                    </button>
                    {filteredCariler.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          selectCari(c);
                          setIsCariDropdownOpen(false);
                          setCariSearchTerm('');
                        }}
                        className="w-full text-left p-2.5 hover:bg-slate-800 text-xs text-white border-b border-slate-700/60 last:border-none flex justify-between cursor-pointer font-medium"
                      >
                        <span className="font-bold">{c.name}</span>
                        {c.code && <span className="font-mono text-[11px] text-slate-400">{c.code}</span>}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Fiş açıklaması: fişe ve satış kaydına yazılır */}
            <div className="mt-2.5">
              <input
                id="pos-sale-note"
                type="text"
                value={saleNote}
                maxLength={200}
                onChange={(e) => setSaleNote(e.target.value)}
                placeholder="Fiş açıklaması (isteğe bağlı) — ör. Salı teslim edilecek"
                className="w-full px-3 py-2 bg-slate-950 border-2 border-slate-700 rounded-xl text-xs text-white placeholder-slate-400 font-semibold focus:outline-none focus:border-teal-400 transition-all"
                style={{ backgroundColor: '#020617', color: '#ffffff' }}
                aria-label="Fiş açıklaması"
              />
            </div>
          </div>

          {currency !== 'TRY' && (
            <label className="block p-3 text-xs font-bold">
              1 {currency} kaç TL?
              <input type="text" inputMode="decimal" value={rateInput} onChange={event => updateRate(event.target.value)}
                className="ml-2 w-24 rounded border border-slate-500 px-2 py-1 text-slate-900" placeholder="Örn. 40" />
              <span className="mt-1 block font-normal">Kur liste fiyatını çevirir. Birim fiyatı doğrudan {currency} olarak da girebilirsin.</span>
            </label>
          )}
          {/* 2. SEPET TABLOSU (SAĞ PANELİ TAM KAPLAR VE RAHATÇA UZAR) */}
          <PosCartTable
            items={cartItems}
            currency={currency}
            onUpdateQuantity={handleUpdateQuantity}
            onSetQuantity={handleSetQuantity}
            onUpdateDiscount={handleUpdateDiscount}
            onUpdateUnitPrice={handleUpdateUnitPrice}
            onRemoveItem={handleRemoveItem}
            onClearCart={handleClearCart}
          />
        </div>
      </div>

      {/* PARÇALI ÖDEME MODALI */}
      <PosSplitPaymentModal
        isOpen={isSplitModalOpen}
        onClose={() => setIsSplitModalOpen(false)}
        grandTotal={summary.grandTotal}
        currency={currency}
        bankAccounts={bankAccounts}
        selectedCari={liveCari}
        onConfirmPayment={executeSale}
      />

      {/* SATIŞ FİŞİ (PDF: 80 / 58 mm) */}
      {isReceiptModalOpen && completedReceiptData && (
        <ReceiptPdfModal
          data={completedReceiptData}
          invoice={completedInvoiceSource}
          title="Satış Tamamlandı"
          onClose={() => setIsReceiptModalOpen(false)}
        />
      )}

      {/* ASKIDAKİ SATIŞLAR MODALI */}
      <PosParkedSalesModal
        isOpen={isParkedModalOpen}
        onClose={() => setIsParkedModalOpen(false)}
        parkedSales={parkedSales}
        onRestoreSale={handleRestoreParkedSale}
        onDeleteSale={(id) => setParkedSales((prev) => prev.filter((p) => p.id !== id))}
      />

      {/* VERESİYE İÇİN HIZLI MÜŞTERİ KARTI */}
      {quickCariName !== null && (
        <QuickCariModal
          initialName={quickCariName}
          existingCount={cariler.length}
          onClose={() => setQuickCariName(null)}
          onCreated={(cari) => {
            selectCari(cari);
            setCariSearchTerm('');
            setQuickCariName(null);
          }}
        />
      )}
    </div>
  );
};
