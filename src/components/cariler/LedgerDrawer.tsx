import React, { useState, useEffect, useMemo, useRef } from 'react';
import { ShareControls } from '../sharing/ShareControls';
import { QuickCollectionSheet } from './QuickCollectionSheet';
import { useBalancePrivacy, MASKED_AMOUNT } from './useBalancePrivacy';
import { Eye, EyeOff } from 'lucide-react';
import { CollectionPromiseForm } from './CollectionPromiseForm';
import { StatementPdfModal } from '../pdf/StatementPdfModal';
import { Cari, Transaction, Stock } from '../../types';
import { X, Printer, Download, Plus, ArrowRight, ArrowLeft, RotateCcw, AlertTriangle, Pencil, Trash2 } from 'lucide-react';
import { IslemModal } from '../islemler/IslemModal';
import { PinPromptModal } from '../common/PinPromptModal';
import { logError } from '../../utils/errorLogger';


import { createTransaction, removeTransaction, saveCari } from '../../firebase';
import { calculateInvoiceLine } from '../../utils/invoiceMath';
import { netSalesPrice } from '../../utils/stockPricing';
import { formatDateISO, getTodayISO, previousMonthISO } from '../../utils/dateUtils';
import { alertDialog, confirmDialog } from '../../utils/dialogs';
import { compareTransactions, transactionTypeLabel } from '../../utils/cariLedger';

export interface LedgerDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  currentCari: Cari;
  stoklar: Stock[];
  bankAccounts: any[];
  islemler: Transaction[];
  /** Ekstreden hareket düzeltirken fatura penceresindeki cari listesi */
  cariler?: Cari[];
  /** Düzeltme yetkisi (Finansal Hareketler'deki kuralların aynısı) */
  userRole?: string;
  actionPermissions?: Record<string, boolean>;
  escalationPin?: string;
  isSecurityActive?: boolean;
}

type EditableType = 'sale' | 'purchase' | 'collection' | 'payment' | 'sale_return' | 'purchase_return';
const EDITABLE_TYPES: EditableType[] = ['sale', 'purchase', 'collection', 'payment', 'sale_return', 'purchase_return'];

export function LedgerDrawer({
  isOpen,
  onClose,
  currentCari,
  stoklar,
  bankAccounts,
  islemler,
  cariler,
  userRole,
  actionPermissions,
  escalationPin = '',
  isSecurityActive = false,
}: LedgerDrawerProps) {
  // Ekstreden hareket düzeltme
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [pendingEditTx, setPendingEditTx] = useState<Transaction | null>(null);

  const handleEditRow = (rowId: string) => {
    try {
      const tx = islemler.find((t) => t.id === rowId);
      if (!tx || !EDITABLE_TYPES.includes(tx.type as EditableType)) return;
      if (tx.linkedInvoiceId) {
        alertDialog('Bu kayıt bir faturayla birlikte otomatik oluşturulmuş peşin tahsilat/ödemedir. Değiştirmek için bağlı faturayı düzeltin.');
        return;
      }
      const actionKey = ['sale', 'sale_return'].includes(tx.type) ? 'edit_sale' : 'edit_payment';
      if (!isSecurityActive || userRole === 'admin' || actionPermissions?.[actionKey]) {
        setEditingTx(tx);
      } else {
        setPendingEditTx(tx);
      }
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), 'LedgerDrawer.handleEditRow');
    }
  };


  const [notesText, setNotesText] = useState(currentCari.notes || "");
  const [isSavingNotes, setIsSavingNotes] = useState(false);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState("");
  const [panelOpen, setPanelOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (panelOpen && window.matchMedia('(max-width: 1279px)').matches) panelRef.current?.scrollIntoView({ block: 'start' });
  }, [panelOpen]);
  const [period, setPeriod] = useState('month');
  const [sharing, setSharing] = useState(false);
  const [collecting, setCollecting] = useState(false);
  const [collectionSaved, setCollectionSaved] = useState(false);
  const privacy = useBalancePrivacy();
  const balanceHidden = privacy.isHidden(currentCari.id);
  function selectPeriod(value: string) {
    setPeriod(value);
    if (value === 'custom') return;
    const today = getTodayISO();
    setEndDate(value === 'all' ? '' : today);
    setStartDate(value === 'all' ? '' : value === 'calendar' ? today.slice(0, 8) + '01' : previousMonthISO());
  }
  const [startDate, setStartDate] = useState(() => previousMonthISO());
  const [endDate, setEndDate] = useState(getTodayISO);
  const [ekstreType, setEkstreType] = useState<"summary" | "detailed">("summary");

  const [quickTxType, setQuickTxType] = useState<"collection" | "payment" | "adjustment" | "sale_return" | "purchase_return">("collection");
  const [adjustmentDirection, setAdjustmentDirection] = useState<"discount" | "debit_note">("discount");
  const [amountInputMode, setAmountInputMode] = useState<"direct" | "target_balance">("direct");
  const [targetBalanceInput, setTargetBalanceInput] = useState("");
  const [quickTxAmount, setQuickTxAmount] = useState("");
  const [quickTxInvoiceNo, setQuickTxInvoiceNo] = useState("");
  const [quickTxDate, setQuickTxDate] = useState(getTodayISO());
  const [quickTxAccount, setQuickTxAccount] = useState<"cash" | "bank" | "pos" | "">("cash");
  const [quickTxBankAccountId, setQuickTxBankAccountId] = useState("");
  const [quickTxDescription, setQuickTxDescription] = useState("");
  const [isSavingQuickTx, setIsSavingQuickTx] = useState(false);
  const [quickTxError, setQuickTxError] = useState("");

  // Product selection states for return transactions
  const [quickTxStockId, setQuickTxStockId] = useState("");
  const [quickTxQuantity, setQuickTxQuantity] = useState("1");
  const [quickTxUnitPrice, setQuickTxUnitPrice] = useState("");

  // Update prices and compute totals automatically when product or type changes
  useEffect(() => {
    if (quickTxType === "sale_return" || quickTxType === "purchase_return") {
      const selectedStock = stoklar.find(s => s.id === quickTxStockId);
      if (selectedStock) {
        const price = quickTxType === "sale_return" ? netSalesPrice(selectedStock) : selectedStock.purchasePrice;
        setQuickTxUnitPrice(price.toString());
        const qty = parseFloat(quickTxQuantity) || 1;
        setQuickTxAmount(calculateInvoiceLine(qty, price, selectedStock.taxRate).total.toFixed(2));
      } else {
        setQuickTxUnitPrice("");
        setQuickTxAmount("");
      }
    }
  }, [quickTxStockId, quickTxType, stoklar]);

  // Recalculate total amount when quantity or unit price is changed manually
  useEffect(() => {
    if (quickTxType === "sale_return" || quickTxType === "purchase_return") {
      const qty = parseFloat(quickTxQuantity) || 0;
      const price = parseFloat(quickTxUnitPrice) || 0;
      const selectedStock = stoklar.find(s => s.id === quickTxStockId);
      if (qty > 0 && price > 0) {
        // İade tutarı KDV dahil olmalı; aksi halde satışın KDV kısmı cari borcunda kalır
        setQuickTxAmount(calculateInvoiceLine(qty, price, selectedStock?.taxRate || 0).total.toFixed(2));
      }
    }
  }, [quickTxQuantity, quickTxUnitPrice, quickTxType, quickTxStockId, stoklar]);

  // Populate automatic Description when quickTxType or adjustmentDirection changes
  useEffect(() => {
    if (quickTxType === "collection") {
      setQuickTxDescription("Hızlı Tahsilat Girişi");
    } else if (quickTxType === "payment") {
      setQuickTxDescription("Hızlı Ödeme Girişi");
    } else if (quickTxType === "adjustment") {
      if (adjustmentDirection === "discount") {
        setQuickTxDescription("Sezon Sonu İskontosu / Fatura İndirimi");
      } else {
        setQuickTxDescription("Borç Dekontu / Masraf Yansıtma");
      }
    } else if (quickTxType === "sale_return") {
      setQuickTxDescription("Hızlı Satıştan İade Girişi");
    } else {
      setQuickTxDescription("Hızlı Alıştan İade Girişi");
    }
  }, [quickTxType, adjustmentDirection]);

  // Filter accounts based on selected account type
  const filteredAccountsForQuick = useMemo(() => {
    return bankAccounts.filter((acc) => {
      if (acc.archived) return false;
      if (quickTxAccount === "cash") return acc.type === "kasa";
      if (quickTxAccount === "bank") return acc.type === "banka";
      if (quickTxAccount === "pos") return acc.type === "pos";
      return false;
    });
  }, [bankAccounts, quickTxAccount]);

  // Set default bank account ID when filteredAccounts changes
  useEffect(() => {
    if (filteredAccountsForQuick.length > 0) {
      setQuickTxBankAccountId(filteredAccountsForQuick[0].id);
    } else {
      setQuickTxBankAccountId("");
    }
  }, [filteredAccountsForQuick]);

  // Save notes handler
  const handleSaveNotes = async () => {
    if (!currentCari) return;
    setIsSavingNotes(true);
    try {
      const { id, ...cariDataWithoutId } = currentCari;
      await saveCari({
        ...cariDataWithoutId,
        notes: notesText,
      }, id);
    } catch (err) {
      console.error("Not kaydedilirken hata oluştu:", err);
    } finally {
      setIsSavingNotes(false);
    }
  };

  // Quick transaction save handler
  const handleSaveQuickTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCari) return;

    let finalAmount = 0;
    let finalType: "collection" | "payment" | "sale_return" | "purchase_return" = "collection";
    let finalAccount: "cash" | "bank" | "pos" | "" = quickTxAccount;
    let finalDescription = quickTxDescription;

    if (amountInputMode === "target_balance") {
      const targetVal = parseFloat(targetBalanceInput);
      if (isNaN(targetVal)) {
        setQuickTxError("Lütfen geçerli bir hedef kalan bakiye tutarı girin.");
        return;
      }
      const diff = currentNetBalance - targetVal;
      if (Math.abs(diff) < 0.001) {
        setQuickTxError("Mevcut bakiye zaten hedef bakiyeye eşittir. İşlem gerekmez.");
        return;
      }
      finalAmount = Math.abs(diff);

      if (quickTxType === "adjustment") {
        finalAccount = ""; // Düzeltme işlemi
        if (diff > 0) {
          // Müşteri borcu düşecek -> Alacaklandır (collection)
          finalType = "collection";
          if (!finalDescription.trim()) {
            finalDescription = `Kalan Bakiye Düzeltmesi (Hedef: ${targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺)`;
          }
        } else {
          // Müşteri borcu artacak -> Borçlandır (payment)
          finalType = "payment";
          if (!finalDescription.trim()) {
            finalDescription = `Kalan Bakiye Düzeltmesi (Hedef: ${targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺)`;
          }
        }
      } else if (quickTxType === "collection") {
        finalType = "collection";
        if (!finalDescription.trim()) {
          finalDescription = `Tahsilat (Bakiye ${targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ yapıldı)`;
        }
      } else if (quickTxType === "payment") {
        finalType = "payment";
        if (!finalDescription.trim()) {
          finalDescription = `Ödeme (Bakiye ${targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ yapıldı)`;
        }
      }
    } else {
      finalAmount = parseFloat(quickTxAmount);
      if (isNaN(finalAmount) || finalAmount <= 0) {
        setQuickTxError("Lütfen geçerli bir tutar girin.");
        return;
      }

      if (quickTxType === "adjustment") {
        finalAccount = ""; // No physical cash/bank movement for discount/adjustment
        if (adjustmentDirection === "discount") {
          finalType = "collection"; // reduces cari debt (Alacaklandır)
          if (!finalDescription.trim()) {
            finalDescription = "İskonto / Bakiye Düzeltme";
          }
        } else {
          finalType = "payment"; // increases cari debt (Borçlandır)
          if (!finalDescription.trim()) {
            finalDescription = "Borç Dekontu / Masraf Yansıtma";
          }
        }
      } else {
        finalType = quickTxType as "collection" | "payment" | "sale_return" | "purchase_return";
      }
    }

    // Validate product if it is a return transaction
    let items = undefined;
    const isReturn = quickTxType === "sale_return" || quickTxType === "purchase_return";
    if (isReturn) {
      if (!quickTxStockId) {
        setQuickTxError("Lütfen iade edilecek ürünü seçin.");
        return;
      }
      const selectedStock = stoklar.find(s => s.id === quickTxStockId);
      if (!selectedStock) {
        setQuickTxError("Seçilen ürün bulunamadı.");
        return;
      }
      const qty = parseFloat(quickTxQuantity);
      if (isNaN(qty) || qty <= 0) {
        setQuickTxError("Lütfen geçerli bir miktar girin.");
        return;
      }
      const price = parseFloat(quickTxUnitPrice) || 0;
      const taxRateValue = selectedStock.taxRate || 0;
      const itemTotal = calculateInvoiceLine(qty, price, taxRateValue).total;

      items = [{
        stockId: selectedStock.id,
        stockName: selectedStock.name,
        quantity: qty,
        unit: selectedStock.unit || "Adet",
        price: price,
        taxRate: taxRateValue,
        total: itemTotal
      }];
    }

    setIsSavingQuickTx(true);
    setQuickTxError("");

    try {
      await createTransaction({
        type: finalType,
        cariId: currentCari.id,
        cariName: currentCari.name,
        date: quickTxDate,
        amount: finalAmount,
        invoiceNo: quickTxInvoiceNo || "",
        account: isReturn || quickTxType === "adjustment" ? "" : finalAccount,
        bankAccountId: isReturn || quickTxType === "adjustment" ? "" : (quickTxBankAccountId || ""),
        description: finalDescription || (quickTxType === "collection" ? "Tahsilat" : quickTxType === "payment" ? "Ödeme" : "Bakiye Düzeltme"),
        currency: currentCari.currency || "TRY",
        exchangeRate: 1,
        convertedAmount: finalAmount,
        createdAt: new Date().toISOString(),
        items: items
      });

      // Clear inputs upon success
      setQuickTxAmount("");
      setQuickTxInvoiceNo("");
      setQuickTxDescription("");
      if (isReturn) {
        setQuickTxStockId("");
        setQuickTxQuantity("1");
        setQuickTxUnitPrice("");
      }
    } catch (err: any) {
      console.error("Hızlı işlem kaydedilirken hata oluştu:", err);
      setQuickTxError(err.message || "İşlem kaydedilemedi.");
    } finally {
      setIsSavingQuickTx(false);
    }
  };

  // Form state
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    type: "customer" as "customer" | "supplier" | "both",
    phone: "",
    email: "",
    address: "",
    openingBalance: 0,
    isActive: true,
    currency: "TRY" as "TRY" | "USD" | "EUR",
    taxOffice: "",
    taxNo: "",
    imageUrl: "",
  });
  const [formError, setFormError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Extract ledger details for the selected Cari
  const cariLedger = useMemo(() => {
    if (!currentCari) return [];

    // Filter and sort transactions related to selected Cari
    const relatedTransactions = islemler
      .filter((t) => t.cariId === currentCari.id)
      .sort(compareTransactions);

    let runningBalance = currentCari.openingBalance;

    return [
      {
        id: "opening",
        date: currentCari.createdAt && !isNaN(new Date(currentCari.createdAt).getTime()) ? formatDateISO(new Date(currentCari.createdAt)) : "Açılış",
        type: "Açılış Bakiyesi",
        description: "Hesap açılış bakiyesi",
        amount: Math.abs(currentCari.openingBalance),
        effect:
          currentCari.openingBalance >= 0
            ? "borclandir"
            : "alacaklandir", // borclandir = owes us, alacaklandir = we owe
        balance: runningBalance,
        invoiceNo: undefined as string | undefined,
        convertedAmount: undefined as number | undefined,
        exchangeRate: undefined as number | undefined,
        currency: undefined as string | undefined,
      },
      ...relatedTransactions.map((t) => {
        let effect: "borclandir" | "alacaklandir" = "borclandir"; // borclandir = adds to receivable, alacaklandir = adds to payable

        const effAmount =
          t.convertedAmount !== undefined && t.convertedAmount !== 0
            ? t.convertedAmount
            : t.amount;

        if (t.type === "sale") {
          runningBalance += effAmount;
          effect = "borclandir";
        } else if (t.type === "purchase") {
          runningBalance -= effAmount;
          effect = "alacaklandir";
        } else if (t.type === "collection") {
          runningBalance -= effAmount;
          effect = "alacaklandir";
        } else if (t.type === "payment") {
          runningBalance += effAmount;
          effect = "borclandir";
        } else if (t.type === "sale_return") {
          runningBalance -= effAmount;
          effect = "alacaklandir";
        } else if (t.type === "purchase_return") {
          runningBalance += effAmount;
          effect = "borclandir";
        }

        return {
          id: t.id,
          kind: t.type,
          date: t.date,
          type:
            t.type === "sale"
              ? "Satış Faturası"
              : t.type === "purchase"
                ? "Alış Faturası"
                : t.type === "collection"
                  ? t.linkedInvoiceId ? "Peşin Tahsilat" : (t.account === "" || t.description?.toLowerCase().includes("iskonto") || t.description?.toLowerCase().includes("düzeltme") || t.description?.toLowerCase().includes("indirim") ? "İskonto / Alacak Dekontu" : "Tahsilat")
                  : t.type === "payment"
                    ? t.linkedInvoiceId ? "Peşin Ödeme" : (t.account === "" || t.description?.toLowerCase().includes("dekont") || t.description?.toLowerCase().includes("düzeltme") || t.description?.toLowerCase().includes("masraf") ? "Borç Dekontu / Düzeltme" : "Ödeme")
                    : t.type === "sale_return"
                      ? "Satıştan İade"
                      : t.type === "purchase_return"
                        ? "Alıştan İade"
                        : t.type,
          invoiceNo: t.invoiceNo || "",
          description: t.description,
          amount: t.amount,
          convertedAmount: t.convertedAmount,
          exchangeRate: t.exchangeRate,
          currency: t.currency,
          effect,
          balance: runningBalance,
          items: t.items,
        };
      }),
    ];
  }, [currentCari, islemler]);

  // Current calculated net balance for this cari
  const currentNetBalance = useMemo(() => {
    if (cariLedger.length === 0) return currentCari?.openingBalance || 0;
    return cariLedger[cariLedger.length - 1].balance;
  }, [cariLedger, currentCari?.openingBalance]);

  // Filter ledger details by date range
  const filteredCariLedger = useMemo(() => {
    if (cariLedger.length === 0) return [];

    let result = [...cariLedger];

    if (startDate || endDate) {
      let prevBalance = 0;
      let hasPrevRows = false;

      const filtered = result.filter((row) => {
        const rowDate = row.date;

        // Check if date is before start date
        if (startDate && rowDate && (rowDate < startDate || rowDate === "Açılış")) {
          prevBalance = row.balance;
          hasPrevRows = true;
          return false;
        }

        // Check if date is after end date
        if (endDate && rowDate && rowDate > endDate && rowDate !== "Açılış") {
          return false;
        }

        return true;
      });

      if (hasPrevRows) {
        const devredenRow = {
          id: "carried_over",
          date: startDate,
          type: "Devreden Bakiye",
          description: "Önceki dönemden devreden bakiye",
          amount: Math.abs(prevBalance),
          effect: prevBalance >= 0 ? ("borclandir" as const) : ("alacaklandir" as const),
          balance: prevBalance,
          invoiceNo: undefined as string | undefined,
          convertedAmount: undefined as number | undefined,
          exchangeRate: undefined as number | undefined,
          currency: undefined as string | undefined,
          items: [] as any[],
        };

        const cleanFiltered = filtered.filter((r) => r.id !== "opening");

        return [devredenRow, ...cleanFiltered];
      }

      return filtered;
    }

    return result;
  }, [cariLedger, startDate, endDate]);

  const needle = search.trim().toLocaleLowerCase("tr-TR");
  const visibleRows = filteredCariLedger.filter(row =>
    (!kind || row.kind === kind) &&
    (!needle || [row.invoiceNo, row.description, row.type, ...(row.items || []).map(item => item.name)]
      .some(value => value?.toLocaleLowerCase("tr-TR").includes(needle)))
  );
  function highlight(value = "") {
    if (!needle) return value;
    const parts: React.ReactNode[] = [];
    const lower = value.toLocaleLowerCase("tr-TR");
    let offset = 0;
    for (let i = lower.indexOf(needle); i >= 0; i = lower.indexOf(needle, offset)) {
      parts.push(value.slice(offset, i), <mark key={i}>{value.slice(i, i + needle.length)}</mark>);
      offset = i + needle.length;
    }
    return [...parts, value.slice(offset)];
  }

  // Format currency helper
  const formatCurrency = (val: number, cur: string = "TRY") => {
    return new Intl.NumberFormat("tr-TR", {
      style: "currency",
      currency: cur,
    }).format(val);
  };


  // PDF ekstre penceresi (seçili tarih aralığıyla)
  const [isStatementPdfOpen, setIsStatementPdfOpen] = useState(false);


  const [pendingDeleteTx, setPendingDeleteTx] = useState<Transaction | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const deleteInProgress = useRef(false);

  const confirmDeleteRow = async (tx: Transaction) => {
    if (deleteInProgress.current) return;
    deleteInProgress.current = true;
    setIsDeleting(true);
    try {
      const details = [
        currentCari.name,
        transactionTypeLabel(tx),
        tx.date,
        tx.invoiceNo,
        tx.description,
        balanceHidden ? MASKED_AMOUNT : formatCurrency(tx.amount, tx.currency || currentCari.currency),
      ].filter(Boolean).join(' · ');

      if (!(await confirmDialog({
        title: 'Hareketi sil · 1/2',
        message: `${details}\n\nBu hareketi silmek istiyor musunuz?`,
        confirmText: 'Devam et',
        danger: true,
      }))) return;

      const linkedNotice = tx.linkedReceiptIds?.length
        ? ' Faturaya bağlı peşin tahsilat veya ödeme kayıtları da silinecek.'
        : '';
      if (!(await confirmDialog({
        title: 'Kalıcı silme · 2/2',
        message: `${details}\n\nSilme geri alınamaz. Hareketin bakiyeye etkisi geri alınacak.${linkedNotice}`,
        confirmText: 'Kalıcı olarak sil',
        danger: true,
      }))) return;

      await removeTransaction(tx);
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      logError(error, 'LedgerDrawer.confirmDeleteRow');
      void alertDialog({ title: 'Silme hatası', message: error.message });
    } finally {
      deleteInProgress.current = false;
      setIsDeleting(false);
    }
  };

  const handleDeleteRow = (rowId: string) => {
    if (deleteInProgress.current || pendingDeleteTx) return;
    const tx = islemler.find((t) => t.id === rowId && t.cariId === currentCari.id);
    if (!tx || !EDITABLE_TYPES.includes(tx.type)) return;
    if (tx.linkedInvoiceId) {
      void alertDialog('Bu hareket bağlı faturayla birlikte silinebilir. Ekstrede bağlı faturanın Sil düğmesini kullanın.');
      return;
    }

    const actionKey = ['sale', 'sale_return'].includes(tx.type) ? 'delete_sale' : 'delete_payment';
    if (!isSecurityActive || userRole === 'admin' || actionPermissions?.[actionKey]) {
      void confirmDeleteRow(tx);
    } else {
      setPendingDeleteTx(tx);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex justify-end bg-black/85 backdrop-blur-xs animate-fade-in">
        {/* Dar ekranlarda (xl altı) ekstre üstte, işlem paneli altında; ikisi birlikte kayar. Geniş ekranda yan yana, ayrı kayar. */}
        <div className="ledger-drawer-panel safe-top-pad-mobile bg-[#0c0c0c] w-full h-full shadow-2xl flex flex-col xl:flex-row animate-slide-left overflow-y-auto xl:overflow-hidden">
          
          {/* Left Column (Ledger Table & Info) */}
          <div
            id="printable-invoice-content"
            className="min-w-0 shrink-0 xl:shrink xl:flex-1 xl:overflow-y-auto flex flex-col bg-[#0c0c0c] print:bg-white print:text-black xl:border-r xl:border-white/5"
          >
            <div className="hidden-print sticky top-0 z-10 flex justify-end px-4 pt-3 -mb-12 pointer-events-none">
              <button
                type="button"
                onClick={() => onClose()}
                aria-label="Ekstreyi kapat"
                className="pointer-events-auto p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/10 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            {/* Corporate Header */}
            <div className="p-4 md:p-6 border-b border-white/5 print:border-black/10 flex justify-between items-start gap-6 flex-col md:flex-row">
              <div className="flex-1">
                <h1 className="text-3xl font-extrabold tracking-tight text-white print:text-black mb-1 font-sans">
                  {currentCari.name}
                </h1>
                <p className="text-xs text-teal-400 print:text-black font-mono uppercase tracking-wider mb-2">
                  Hesap Kodu: {currentCari.code}
                </p>
                
                <div className="flex items-center gap-2 mt-2">
                  <strong>{balanceHidden ? MASKED_AMOUNT : (currentNetBalance > 0 ? 'Bize borcu ' : currentNetBalance < 0 ? 'Bizim borcumuz ' : 'Bakiye ') + formatCurrency(Math.abs(currentNetBalance), currentCari.currency)}</strong>
                  <button aria-label={balanceHidden ? 'Bakiyeyi göster' : 'Bakiyeyi gizle'} onClick={() => privacy.toggleOne(currentCari.id)}>{balanceHidden ? <Eye size={16} /> : <EyeOff size={16} />}</button>
                </div>
                <button className="mt-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-bold text-white hidden-print" onClick={() => { setCollectionSaved(false); setCollecting(true); }}>Tahsilat al</button>
                {(!isSecurityActive || userRole === "admin") && <button className="ml-2 border rounded-lg px-3 py-2 text-sm hidden-print" onClick={() => setSharing(true)}>Müşteriyle paylaş</button>}
                {collectionSaved && <span role="status" className="ml-2 text-xs">Tahsilat kaydedildi.</span>}
                <div className="flex items-center gap-2 mt-4 hidden-print">
                  <button
                    onClick={() => setEkstreType("summary")}
                    className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded transition cursor-pointer flex items-center gap-1.5 ${
                      ekstreType === "summary"
                        ? "bg-teal-500 text-black shadow-lg shadow-teal-500/25"
                        : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    Özet Ekstre
                  </button>
                  <button
                    onClick={() => setEkstreType("detailed")}
                    className={`px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider rounded transition cursor-pointer flex items-center gap-1.5 ${
                      ekstreType === "detailed"
                        ? "bg-teal-500 text-black shadow-lg shadow-teal-500/25"
                        : "bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    Detaylı Ekstre
                  </button>
                </div>
                
                <p className="hidden print:block text-[10px] font-mono text-white/50 print:text-gray-600 mt-4 uppercase tracking-widest font-bold">
                  {ekstreType === "detailed" ? "Detaylı Cari Hesap Ekstresi" : "Özet Cari Hesap Ekstresi"}
                </p>
                <p className="hidden print:block text-[10px] font-mono text-white/50 print:text-gray-600">
                  Tarih: {new Date().toLocaleDateString("tr-TR")}
                </p>
              </div>
              
              {(currentCari.phone || currentCari.email || currentCari.taxNo || currentCari.taxOffice || currentCari.address) && <details className="md:mr-8"><summary className="text-xs cursor-pointer">Cari kart detayları</summary>
                <div className="text-[11px] font-mono text-white/75 print:text-black space-y-1 text-right flex flex-col items-end bg-white/5 print:bg-gray-100 p-3 rounded border border-white/5 print:border-black/10">

                  {currentCari.phone && (
                    <span><strong>Tel:</strong> {currentCari.phone}</span>
                  )}
                  {currentCari.email && (
                    <span><strong>E-posta:</strong> {currentCari.email}</span>
                  )}
                  {currentCari.taxOffice && (
                    <span><strong>V.Dairesi:</strong> {currentCari.taxOffice}</span>
                  )}
                  {currentCari.taxNo && (
                    <span><strong>V.No:</strong> {currentCari.taxNo}</span>
                  )}
                  {currentCari.address && (
                    <span className="mt-1 block max-w-[200px] whitespace-normal"><strong>Adres:</strong> {currentCari.address}</span>
                  )}
                </div>
              </details>}
            </div>

            <div className="p-4 flex flex-wrap items-center gap-3 hidden-print">
              <input type="search" aria-label="Ekstrede ara" placeholder="Ürün, açıklama veya evrak no ara" value={search} onChange={e => setSearch(e.target.value)} className="bg-[#111] border rounded px-3 py-2 text-sm flex-1 min-w-48" />
              <select aria-label="İşlem türü" value={kind} onChange={e => setKind(e.target.value)} className="bg-[#111] border rounded p-2 text-sm">
                <option value="">Tüm işlemler</option><option value="sale">Satışlar</option><option value="collection">Tahsilatlar</option><option value="purchase">Alışlar</option><option value="payment">Ödemeler</option><option value="sale_return">Satış iadeleri</option><option value="purchase_return">Alış iadeleri</option>
              </select>
              <button aria-expanded={panelOpen} className="border rounded p-2 text-sm" onClick={() => setPanelOpen(!panelOpen)}>İşlem ve not panelini {panelOpen ? "kapat" : "aç"}</button>
              {(needle || kind) && <span className="text-xs">{visibleRows.filter(row => row.id !== "opening" && row.id !== "carried_over").length} hareket bulundu</span>}
            </div>
            {/* Table actions */}
            <div className="p-4 border-b border-white/5 flex flex-wrap justify-between items-center gap-2 bg-white/[0.01] hidden-print">
              <div className="flex flex-wrap items-end gap-2">
                <select aria-label="Ekstre dönemi" value={period} onChange={e => selectPeriod(e.target.value)} className="border rounded px-3 py-2 text-sm bg-[#111]">
                  <option value="month">Son 1 ay</option><option value="calendar">Bu ay</option><option value="all">Tüm hareketler</option><option value="custom">Özel tarih</option>
                </select>
                {period === 'custom' && <>
                <label className="grid gap-1 text-xs">Başlangıç
                <input max={endDate || undefined}
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="bg-[#111] border border-white/10 rounded px-3 py-1.5 text-xs text-white"
                />
                </label>
                <label className="grid gap-1 text-xs">Bitiş
                <input min={startDate || undefined}
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="bg-[#111] border border-white/10 rounded px-3 py-1.5 text-xs text-white"
                />
                </label>
                </>}
              </div>
              <button
                onClick={() => setIsStatementPdfOpen(true)}
                className="px-4 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-bold uppercase tracking-wider rounded transition cursor-pointer"
              >
                PDF Ekstre
              </button>
            </div>

            {/* Ledger Table */}
            <div className="p-4 flex-1">
              <div className="overflow-x-auto border border-white/5 rounded-lg print:border-none print:shadow-none">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-[#111] text-white/50 print:bg-gray-100 print:text-black sticky top-0 uppercase tracking-widest font-mono text-[9px]">
                    <tr>
                      <th className="hidden-print print:hidden py-3 pl-2 pr-0 border-b border-white/10 w-8"><span className="sr-only">Hareket işlemleri</span></th>
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold">Tarih</th>
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold">İşlem Türü</th>
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold">Evrak No</th>
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold">Açıklama</th>
                      {ekstreType === "detailed" && (
                        <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold">Ürünler</th>
                      )}
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold text-right text-red-400">Borç</th>
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold text-right text-teal-400">Alacak</th>
                      <th className="py-3 px-4 border-b border-white/10 print:border-black/20 font-semibold text-right">Bakiye</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 print:divide-black/10">
                    {visibleRows.length === 0 ? (
                      <tr>
                        <td colSpan={ekstreType === "detailed" ? 9 : 8} className="py-8 text-center text-white/40">
                          Bu tarih aralığında hareket bulunamadı.
                        </td>
                      </tr>
                    ) : (
                      visibleRows.map((row, index) => {
                        const isOpening = row.id === "opening" || row.id === "carried_over";
                        const actualAmount = row.currency && row.currency !== "TRY" && !row.convertedAmount ? row.amount : row.convertedAmount || row.amount;
                        
                        return (
                          <tr key={row.id || index} className={`hover:bg-white/[0.02] print:text-black ${isOpening ? "bg-white/[0.02]" : ""}`}>
                            <td className="hidden-print print:hidden py-2 pl-2 pr-0 text-center">
                              {!isOpening && row.id && (
                                <div className="inline-flex items-center">
                                  <button
                                    type="button"
                                    id={`ledger-edit-${row.id}`}
                                    onClick={() => handleEditRow(row.id)}
                                    className="p-1.5 rounded-lg text-white/40 hover:text-amber-300 hover:bg-white/10 cursor-pointer"
                                    title="Bu hareketi düzelt"
                                    aria-label="Hareketi düzelt"
                                  >
                                    <Pencil size={14} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteRow(row.id)}
                                    disabled={isDeleting || !!pendingDeleteTx}
                                    className="p-1.5 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 cursor-pointer disabled:opacity-40 disabled:cursor-default"
                                    title="Bu hareketi sil"
                                    aria-label="Hareketi sil"
                                  >
                                    <Trash2 size={14} />
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4 text-white/70 print:text-black whitespace-nowrap">{row.date}</td>
                            <td className="py-3 px-4 text-white/90 print:text-black font-semibold">{highlight(row.type)}</td>
                            <td className="py-3 px-4 text-white/50 print:text-black font-mono">{highlight(row.invoiceNo || "-")}</td>
                            <td className="py-3 px-4 text-white/70 print:text-black max-w-[200px] truncate" title={row.description}>{highlight(row.description || "-")}</td>
                            
                            {ekstreType === "detailed" && (
                              <td className="py-3 px-4 text-white/60 print:text-black max-w-[200px]">
                                {row.items && row.items.length > 0 ? (
                                  <div className="space-y-1">
                                    {row.items.map((it: any, i: number) => (
                                      <div key={i} className="text-[10px] truncate" title={`${it.name} - ${it.quantity} ${it.unit}`}>
                                        • {highlight(it.name)} <span className="opacity-50">({it.quantity} {it.unit})</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="opacity-30">-</span>
                                )}
                              </td>
                            )}
                            
                            <td className="py-3 px-4 text-right font-mono text-red-400 print:text-red-700">
                              {row.effect === "borclandir" && actualAmount !== 0 ? formatCurrency(actualAmount, currentCari.currency) : "-"}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-teal-400 print:text-teal-700">
                              {row.effect === "alacaklandir" && actualAmount !== 0 ? formatCurrency(actualAmount, currentCari.currency) : "-"}
                            </td>
                            <td className={`py-3 px-4 text-right font-mono font-bold ${row.balance > 0 ? "text-teal-400 print:text-teal-700" : row.balance < 0 ? "text-red-400 print:text-red-700" : "text-white/50 print:text-black"}`}>
                              {formatCurrency(Math.abs(row.balance), currentCari.currency)} {row.balance > 0 ? "(A)" : row.balance < 0 ? "(B)" : ""}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          
          {/* Right Column (Sidebar: Notes & Quick Transaction) */}
          {panelOpen && <div ref={panelRef} className="hidden-print w-full xl:w-80 2xl:w-96 bg-[#0f172a] text-slate-100 border-t xl:border-t-0 xl:border-l border-slate-800 p-5 flex flex-col gap-5 xl:overflow-y-auto shrink-0 shadow-2xl">
            <div className="flex justify-between items-center pb-3 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-teal-400 animate-pulse"></span>
                <h4 className="text-xs font-black uppercase tracking-widest text-teal-400 font-sans">
                  İşlem & Not Paneli
                </h4>
              </div>
              <button
                onClick={() => setPanelOpen(false)}
                className="p-1.5 text-slate-400 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition cursor-pointer"
                title="Paneli Kapat"
              >
                <X size={16} />
              </button>
            </div>

            <CollectionPromiseForm cari={currentCari} transactions={islemler} />
            {/* Notes Section */}
            <div className="bg-[#1e293b] p-4 rounded-xl border border-slate-700/80 shadow-md space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-extrabold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                  Cari Notları
                </label>
                <span className="text-[9px] text-slate-400 font-mono">Özel Notlar</span>
              </div>
              <textarea
                value={notesText}
                onChange={(e) => setNotesText(e.target.value)}
                placeholder="Bu cariye özel notlarınızı yazabilirsiniz..."
                className="w-full bg-[#090d16] text-white placeholder-slate-500 border border-slate-700 rounded-lg p-3 text-xs min-h-[90px] resize-y focus:outline-none focus:border-teal-500 font-medium leading-relaxed"
              />
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={isSavingNotes}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-teal-300 hover:text-teal-200 border border-slate-700 rounded-lg text-[10px] font-extrabold uppercase tracking-widest transition cursor-pointer active:scale-98 flex items-center justify-center gap-1.5 shadow-sm"
              >
                {isSavingNotes ? "Kaydediliyor..." : "Notları Kaydet"}
              </button>
            </div>

            {/* Quick Transaction & Adjustment Section */}
            <div className="bg-[#1e293b] p-4 rounded-xl border border-slate-700/80 shadow-md space-y-4">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-200 border-b border-slate-800 pb-2.5 flex items-center justify-between">
                <span>Hızlı İşlem / Bakiye Düzelt</span>
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-teal-500/10 text-teal-400 font-extrabold border border-teal-500/20">
                  HAREKET
                </span>
              </div>

              {/* Type Switcher Tabs */}
              <div className="grid grid-cols-3 gap-1 bg-[#090d16] p-1 rounded-lg border border-slate-800">
                <button
                  type="button"
                  onClick={() => setQuickTxType("collection")}
                  className={`py-2 text-[10px] font-extrabold uppercase tracking-wider rounded-md transition cursor-pointer ${
                    quickTxType === "collection"
                      ? "bg-blue-600 text-white shadow-md"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                  }`}
                >
                  Tahsilat
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTxType("payment")}
                  className={`py-2 text-[10px] font-extrabold uppercase tracking-wider rounded-md transition cursor-pointer ${
                    quickTxType === "payment"
                      ? "bg-rose-600 text-white shadow-md"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                  }`}
                >
                  Ödeme
                </button>
                <button
                  type="button"
                  onClick={() => setQuickTxType("adjustment")}
                  className={`py-2 text-[10px] font-extrabold uppercase tracking-wider rounded-md transition cursor-pointer ${
                    quickTxType === "adjustment"
                      ? "bg-amber-600 text-white shadow-md"
                      : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/50"
                  }`}
                >
                  İskonto
                </button>
              </div>

              {/* Special options for Adjustment / Discount */}
              {quickTxType === "adjustment" && (
                <div className="p-3 bg-[#090d16] rounded-xl border border-amber-500/30 space-y-3">
                  <div className="text-[10px] font-extrabold text-amber-400 uppercase tracking-wider">
                    Düzeltme Yönü / İşlem Tipi
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setAdjustmentDirection("discount")}
                      className={`p-2 rounded-lg text-[10px] font-bold border text-left transition cursor-pointer ${
                        adjustmentDirection === "discount"
                          ? "bg-amber-500/20 border-amber-500 text-amber-300"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div className="font-extrabold text-amber-400">İskonto / Borç Düş</div>
                      <div className="text-[8px] text-slate-400 leading-tight mt-0.5">Müşteri alacaklanır (borcu azalır)</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdjustmentDirection("debit_note")}
                      className={`p-2 rounded-lg text-[10px] font-bold border text-left transition cursor-pointer ${
                        adjustmentDirection === "debit_note"
                          ? "bg-amber-500/20 border-amber-500 text-amber-300"
                          : "bg-slate-900 border-slate-800 text-slate-400 hover:border-slate-700"
                      }`}
                    >
                      <div className="font-extrabold text-amber-400">Borç Ekle / Dekont</div>
                      <div className="text-[8px] text-slate-400 leading-tight mt-0.5">Müşteri borçlanır (borcu artar)</div>
                    </button>
                  </div>

                  {/* Preset description chips */}
                  <div className="space-y-1 pt-1">
                    <label className="text-[9px] font-extrabold text-slate-400 uppercase tracking-wider block">
                      Hızlı Sebep Seçimi
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {adjustmentDirection === "discount" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Sezon Sonu İskontosu")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Sezon İskontosu
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Kuruş Bakiye Düzeltmesi")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Kuruş Düzeltme
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Fatura Altı Özel İskonto")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Fatura İskontosu
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Bakiye Sıfırlama Yuvarlama")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Yuvarlama
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Vade Farkı Yansıtma")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Vade Farkı
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Nakliye / Kargo Masrafı")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Kargo Yansıtma
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Gecikme / Hizmet Bedeli")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Hizmet Bedeli
                          </button>
                          <button
                            type="button"
                            onClick={() => setQuickTxDescription("Manuel Borç Düzeltmesi")}
                            className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[9px] font-semibold rounded border border-slate-700 cursor-pointer"
                          >
                            Borç Düzeltme
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Quick Transaction Form */}
              <form onSubmit={handleSaveQuickTx} className="space-y-3.5">
                {quickTxError && (
                  <div className="p-2.5 bg-rose-500/20 border border-rose-500/40 text-rose-300 rounded-lg text-xs font-bold">
                    {quickTxError}
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-200">
                      {amountInputMode === "direct"
                        ? `İşlem Tutarı (${currentCari.currency || "TRY"})`
                        : `Hedef Kalan Bakiye (${currentCari.currency || "TRY"})`}
                    </label>
                    <div className="flex bg-[#090d16] p-0.5 rounded-md border border-slate-700/80 text-[9px] font-bold">
                      <button
                        type="button"
                        onClick={() => setAmountInputMode("direct")}
                        className={`px-2 py-0.5 rounded cursor-pointer transition ${
                          amountInputMode === "direct"
                            ? "bg-slate-700 text-teal-300 font-extrabold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Tutar Gir
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAmountInputMode("target_balance");
                          if (targetBalanceInput === "") setTargetBalanceInput("0");
                        }}
                        className={`px-2 py-0.5 rounded cursor-pointer transition ${
                          amountInputMode === "target_balance"
                            ? "bg-amber-600 text-white font-extrabold"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        Hedef Bakiye Gir
                      </button>
                    </div>
                  </div>

                  {amountInputMode === "direct" ? (
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      placeholder="0.00"
                      value={quickTxAmount}
                      onChange={(e) => setQuickTxAmount(e.target.value)}
                      className="w-full bg-[#090d16] text-white placeholder-slate-500 border border-slate-700 focus:border-teal-500 rounded-lg p-2.5 text-sm font-mono font-bold outline-none"
                    />
                  ) : (
                    <div className="space-y-2">
                      <div className="relative">
                        <input
                          type="number"
                          step="0.01"
                          required
                          placeholder="Örn: 0 veya 10000"
                          value={targetBalanceInput}
                          onChange={(e) => setTargetBalanceInput(e.target.value)}
                          className="w-full bg-[#090d16] text-amber-300 placeholder-slate-500 border border-amber-500/50 focus:border-amber-400 rounded-lg p-2.5 text-sm font-mono font-bold outline-none pr-28"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setTargetBalanceInput("0");
                            setQuickTxDescription("Bakiye Sıfırlama Düzeltmesi");
                          }}
                          className="absolute right-1.5 top-1.5 bottom-1.5 px-2 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[9px] font-extrabold uppercase rounded border border-amber-500/40 cursor-pointer transition active:scale-95"
                        >
                          ⚡ 0 ₺ (Sıfırla)
                        </button>
                      </div>

                      {/* Dynamic calculation preview card */}
                      {(() => {
                        const targetVal = parseFloat(targetBalanceInput);
                        if (isNaN(targetVal)) return null;

                        const diff = currentNetBalance - targetVal;
                        const computedAmt = Math.abs(diff);

                        return (
                          <div className="p-2.5 bg-[#090d16] rounded-xl border border-slate-700/80 text-[10px] space-y-1.5 font-sans shadow-inner">
                            <div className="flex justify-between text-slate-400 font-mono">
                              <span>Mevcut Bakiye:</span>
                              <span className={currentNetBalance > 0 ? "text-rose-400 font-bold" : currentNetBalance < 0 ? "text-teal-400 font-bold" : "text-slate-300"}>
                                {currentNetBalance.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ {currentNetBalance > 0 ? "(Borçlu)" : currentNetBalance < 0 ? "(Alacaklı)" : ""}
                              </span>
                            </div>
                            <div className="flex justify-between text-slate-400 font-mono">
                              <span>Hedef Kalan Bakiye:</span>
                              <span className="text-amber-300 font-extrabold">
                                {targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                              </span>
                            </div>
                            <div className="flex justify-between pt-1.5 border-t border-slate-800 font-mono text-xs">
                              <span className="text-slate-200 font-bold">Hesaplanan Düzeltme Tutarı:</span>
                              <span className="text-teal-300 font-black">
                                {computedAmt.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺
                              </span>
                            </div>
                            <div className="text-[9px] font-semibold pt-0.5 leading-relaxed">
                              {diff > 0 ? (
                                <span className="text-teal-400">
                                  ⬇️ {computedAmt.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ alacak işlenerek borç {targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ seviyesine düşürülecektir.
                                </span>
                              ) : diff < 0 ? (
                                <span className="text-amber-400">
                                  ⬆️ {computedAmt.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ borç dekontu işlenerek bakiye {targetVal.toLocaleString('tr-TR', { minimumFractionDigits: 2 })} ₺ seviyesine çıkarılacaktır.
                                </span>
                              ) : (
                                <span className="text-emerald-400">
                                  ✅ Mevcut bakiye zaten hedef tutarla aynı. Düzeltme yapılmasına gerek yoktur.
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-200 mb-1">
                    Tarih
                  </label>
                  <input
                    type="date"
                    required
                    value={quickTxDate}
                    onChange={(e) => setQuickTxDate(e.target.value)}
                    className="w-full bg-[#090d16] text-white border border-slate-700 focus:border-teal-500 rounded-lg p-2.5 text-xs font-medium outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-200 mb-1">
                    Evrak / Dekont / Fiş No
                  </label>
                  <input
                    type="text"
                    placeholder="Opsiyonel (Örn: DKN-2026-001)"
                    value={quickTxInvoiceNo}
                    onChange={(e) => setQuickTxInvoiceNo(e.target.value)}
                    className="w-full bg-[#090d16] text-white placeholder-slate-500 border border-slate-700 focus:border-teal-500 rounded-lg p-2.5 text-xs font-medium outline-none"
                  />
                </div>

                {quickTxType !== "adjustment" && (
                  <>
                    <div>
                      <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-200 mb-1">
                        Hesap / Kasa
                      </label>
                      <select
                        value={quickTxAccount}
                        onChange={(e) => setQuickTxAccount(e.target.value as any)}
                        className="w-full bg-[#090d16] text-white border border-slate-700 focus:border-teal-500 rounded-lg p-2.5 text-xs font-medium outline-none cursor-pointer"
                      >
                        <option value="cash" className="bg-slate-900 text-white">Nakit (Kasa)</option>
                        <option value="bank" className="bg-slate-900 text-white">Banka Transferi / EFT</option>
                        <option value="pos" className="bg-slate-900 text-white">Kredi Kartı (POS)</option>
                      </select>
                    </div>

                    {quickTxAccount !== "" && filteredAccountsForQuick.length > 0 && (
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-200 mb-1">
                          Alt Hesap Seçimi
                        </label>
                        <select
                          value={quickTxBankAccountId}
                          onChange={(e) => setQuickTxBankAccountId(e.target.value)}
                          className="w-full bg-[#090d16] text-white border border-slate-700 focus:border-teal-500 rounded-lg p-2.5 text-xs font-medium outline-none cursor-pointer"
                        >
                          {filteredAccountsForQuick.map((acc) => (
                            <option key={acc.id} value={acc.id} className="bg-slate-900 text-white">
                              {acc.name} ({acc.currency})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </>
                )}

                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-200 mb-1">
                    Açıklama
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="İşlem açıklaması..."
                    value={quickTxDescription}
                    onChange={(e) => setQuickTxDescription(e.target.value)}
                    className="w-full bg-[#090d16] text-white placeholder-slate-500 border border-slate-700 focus:border-teal-500 rounded-lg p-2.5 text-xs font-medium outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSavingQuickTx}
                  className={`w-full py-3 mt-4 rounded-lg text-xs font-extrabold uppercase tracking-widest transition cursor-pointer shadow-lg active:scale-98 flex items-center justify-center gap-2 ${
                    quickTxType === "collection"
                      ? "bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/30"
                      : quickTxType === "payment"
                        ? "bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30"
                        : "bg-amber-600 hover:bg-amber-500 text-white shadow-amber-600/30"
                  }`}
                >
                  {isSavingQuickTx
                    ? "Kaydediliyor..."
                    : amountInputMode === "target_balance"
                      ? "Bakiyeyi Düzelt ve Kaydet"
                      : quickTxType === "adjustment"
                        ? (adjustmentDirection === "discount" ? "İskontoyu Kaydet" : "Borç Dekontunu Kaydet")
                        : quickTxType === "collection"
                          ? "Tahsilatı Kaydet"
                          : "Ödemeyi Kaydet"}
                </button>
              </form>
            </div>
            
          </div>}
        </div>
      </div>
      {sharing && <ShareControls cariId={currentCari.id} name={currentCari.name} onClose={() => setSharing(false)} />}
      {collecting && <QuickCollectionSheet cari={currentCari} balance={currentNetBalance} hidden={balanceHidden} accounts={bankAccounts}
        onClose={() => setCollecting(false)} onSaved={() => { setCollecting(false); setCollectionSaved(true); }} />}
      {isStatementPdfOpen && (
        <StatementPdfModal
          cari={currentCari}
          islemler={islemler}
          startDate={startDate || undefined}
          endDate={endDate || undefined}
          onClose={() => setIsStatementPdfOpen(false)}
        />
      )}
      {editingTx && (
        <IslemModal
          isOpen
          onClose={() => setEditingTx(null)}
          modalType={editingTx.type as EditableType}
          editingTransaction={editingTx}
          preselectedCariId={currentCari.id}
          cariler={cariler && cariler.length ? cariler : [currentCari]}
          stoklar={stoklar}
          bankAccounts={bankAccounts}
          islemler={islemler}
        />
      )}
      <PinPromptModal
        isOpen={!!pendingEditTx}
        escalationPin={escalationPin}
        onSuccess={() => {
          setEditingTx(pendingEditTx);
          setPendingEditTx(null);
        }}
        onCancel={() => setPendingEditTx(null)}
      />
      <PinPromptModal
        isOpen={!!pendingDeleteTx}
        escalationPin={escalationPin}
        onSuccess={() => {
          if (pendingDeleteTx) void confirmDeleteRow(pendingDeleteTx);
          setPendingDeleteTx(null);
        }}
        onCancel={() => setPendingDeleteTx(null)}
      />
    </>
  );
}
