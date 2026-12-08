declare global {
  interface Window {
    electronAPI?: {
      copyStatementLink?: (link: string) => Promise<boolean>;
      onUpdateAvailable: (callback: () => void) => () => void;
      onUpdateDownloaded: (callback: () => void) => () => void;
      restartApp: () => void;
      downloadUpdate?: () => void;
      openAutoBackupFolder?: () => Promise<{success: boolean, error?: string}>;
      saveAutoBackup?: (content: string, fileName: string) => Promise<{success: boolean, path?: string, error?: string}>;
      onDownloadProgress?: (callback: (percent: number) => void) => () => void;
    };
  }
}

export interface CollectionPromise {
  revision: string;
  trackingId?: string; // Sabit söz kimliği. Düzenlerken sürüm değişse de tahsilat bağlantıları korunur.
  date: string;
  amount: number;
  currency: string;
  remind: boolean;
  notified: boolean;
  receiptId?: string;
}

export interface Cari {
  collectionPromise?: CollectionPromise | null;
  id: string;
  name: string;
  code: string;
  type: "customer" | "supplier" | "both";
  phone: string;
  email: string;
  address: string;
  balance: number; // positive = customer owes us, negative = we owe supplier
  openingBalance: number;
  createdAt: string;
  isActive?: boolean;
  currency?: "TRY" | "USD" | "EUR";
  taxOffice?: string;
  taxNo?: string;
  imageUrl?: string; // Profil/Logo resmi
  notes?: string;
  /** Veresiye (açık hesap) limiti; 0 ya da tanımsız = sınırsız. Carinin para biriminde. */
  creditLimit?: number;
}

export interface Stock {
  id: string;
  name: string;
  code: string;
  unit: "Adet" | "KG" | "Litre" | "Metre" | "Kutu" | "Hizmet";
  purchasePrice: number;
  salesPrice: number;
  /** Satış fiyatı KDV dahil mi? Alan yoksa (eski kayıt) dahil kabul edilir — bkz. utils/stockPricing */
  salesPriceIncludesTax?: boolean;
  taxRate: number; // e.g., 0, 1, 10, 20 (%)
  quantity: number;
  minQuantity: number;
  barcode?: string; // Optional barcode support
  imageUrl?: string; // Product image
  category?: string; // Product category
  brand?: string; // Product brand
  createdAt: string;
}

export interface InvoiceItem {
  stockId: string;
  stockName: string;
  quantity: number;
  unit: string;
  price: number; // unit price (excluding tax)
  taxRate: number; // percentage (e.g. 20)
  total: number; // including tax (quantity * price * (1 + taxRate/100))
}

export interface Transaction {
  id: string;
  invoiceNo?: string; // Optional, only for sales/purchases
  type: "sale" | "purchase" | "collection" | "payment" | "sale_return" | "purchase_return";
  cariId: string;
  cariName: string;
  date: string; // YYYY-MM-DD
  amount: number; // grand total or receipt amount
  account: "cash" | "bank" | "pos" | ""; // Kasa, Banka, POS, or empty for unpaid/partially paid
  bankAccountId?: string; // Links to the specific bank account if account is "cash" or "bank"
  description: string;
  items?: InvoiceItem[]; // only populated for sale / purchase
  createdAt: string;
  currency?: "TRY" | "USD" | "EUR";
  exchangeRate?: number; // Manual exchange rate for multi-currency transactions
  convertedAmount?: number; // Amount after applying exchange rate to modify Cari's native balance
  collectionPromiseId?: string; // Tahsilatın açıkça eşleştirildiği söz
  linkedInvoiceId?: string; // Faturayla birlikte otomatik oluşan tahsilat/ödemede bağlı faturanın id'si
  linkedReceiptIds?: string[]; // Faturada, onunla birlikte oluşturulan tahsilat/ödeme kayıtlarının id'leri
  isOpeningBalance?: boolean; // Excel içe aktarmada açılış bakiyesi için oluşturulan kayıt (gerçek satış/alış değil)
  createdBy?: RecordActorStamp; // Kullanıcı sistemi açıkken kaydı oluşturan kişi
  updatedBy?: RecordActorStamp; // Son düzenleyen kişi
}

/** Kaydı oluşturan/düzenleyen kişi (firma içi kullanıcı sistemi) */
export interface RecordActorStamp {
  id: string;
  name: string;
  at: string;
}

// Fatura kaydedilirken aynı anda oluşturulacak tahsilat/ödeme (peşin veya POS satışı)
export interface LinkedReceiptInput {
  amount: number;
  account: "cash" | "bank" | "pos" | "";
  bankAccountId?: string;
  description?: string;
}

export interface DashboardStats {
  totalSales: number;
  totalPurchases: number;
  totalCollections: number;
  totalPayments: number;
  netProfit: number;
  monthlySales: number;
  monthlyPurchases: number;
  monthlyExpenses: number;
  monthlySalaries: number;
  monthlyNetProfit: number;
  totalReceivables: number; // ne kadar alacağımız var (positive cari balances sum)
  totalPayables: number; // ne kadar borcumuz var (negative cari balances sum)
  cashBalance: number;
  bankBalance: number;
  posBalance: number;
  stockValue: number; // calculated as sum of (quantity * purchasePrice)
}

export interface CekSenet {
  id: string;
  type: "receivable" | "payable"; // Alınan / Verilen
  docType: "cheque" | "note"; // Çek / Senet
  portfolioNo: string; // Portföy No
  serialNo: string; // Seri/Çek No
  debtor: string; // Borçlu / Ödeyecek Kişi
  cariId: string; // Kimden alındı / Kime verildi
  cariName: string; // Cari Adı
  amount: number; // Tutar
  currency: "TRY" | "USD" | "EUR";
  issueDate: string; // Düzenleme Tarihi (YYYY-MM-DD)
  dueDate: string; // Vade Tarihi (YYYY-MM-DD)
  bankName?: string; // Banka Adı
  bankBranch?: string; // Şube
  accountNo?: string; // Hesap No
  status: "portfolio" | "collected" | "paid" | "endorsed" | "unpaid"; // Durum
  description?: string; // Açıklama
  createdAt: string;
  exchangeRate?: number; // Manual exchange rate for multi-currency checks
  /**
   * Girişte cari bakiyesine işlendi mi? (alınan çekte cari alacaklandı / verilen çekte borcumuz düştü)
   * İşlendiyse tahsil/ödeme anında yalnızca kasa/banka hareketi yazılır, cari ikinci kez etkilenmez.
   * Alan yoksa (eski kayıt) işlendi kabul edilir; giriş formunda bu seçenek varsayılan olarak açıktı.
   */
  cariBalanceApplied?: boolean;
  /** Durum değişikliğinde oluşan cari işleminin id'si (ciro, karşılıksız borç dekontu, cariye işlenen tahsilat) */
  settlementTransactionId?: string;
  /** Durum değişikliğinde oluşan kasa/banka hareketinin id'si (tahsil / banka ödemesi) */
  settlementAccountTxId?: string;
  convertedAmount?: number; // Amount after applying exchange rate to modify Cari's native balance
}

export interface Expense {
  id: string;
  title: string;
  category:
    | "Elektrik"
    | "Su"
    | "Doğalgaz"
    | "Kira"
    | "Muhasebe Gideri"
    | "Maaş/Personel"
    | "Yemek/Mutfak"
    | "Ulaşım/Yakıt"
    | "İnternet/Telefon"
    | "Personel Maaş/Avans"
    | "Vergi/SGK"
    | "Banka/POS Komisyonu"
    | "Diğer";
  amount: number;
  date: string; // YYYY-MM-DD
  account: "cash" | "bank" | "pos"; // Kasa / Banka / POS
  bankAccountId?: string;
  description?: string;
  currency: "TRY" | "USD" | "EUR";
  createdAt: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  phone?: string;
  email?: string;
  hireDate: string;
  baseSalary: number;
  currency: "TRY" | "USD" | "EUR";
  isActive: boolean;
  createdAt: string;
}

export interface Credit {
  id: string;
  bank: string;
  name: string;
  totalAmount: number;
  remainingInstallments: number;
  monthlyPayment: number;
  status: "active" | "closed";
  createdAt: string;
}

export interface EmployeeTransaction {
  id: string;
  employeeId: string;
  employeeName: string;
  type: "accrual" | "payment" | "advance"; // Hak ediş, Ödeme, Avans
  amount: number;
  currency: "TRY" | "USD" | "EUR";
  date: string;
  account: "cash" | "bank" | "pos" | "cek_portfoy" | "cek_firma" | ""; // Ödeme kaynağı (hak ediş için boş kalabilir)
  bankAccountId?: string;
  description?: string;
  createdAt: string;
}

export interface BankAccount {
  id: string;
  /** Hesabın kısa adı (ör. "Ticari", "Maaş", "Mağaza Kasası") */
  name: string;
  type: "kasa" | "banka" | "pos";
  currency: "TRY" | "USD" | "EUR";
  initialBalance: number;
  createdAt: string;
  /** Sistemin oluşturduğu merkez hesap (silinemez) */
  isDefault?: boolean;
  /** Banka / POS için banka adı (ör. "Ziraat Bankası") */
  bankName?: string;
  /** Banka hesabı IBAN'ı (boşluksuz) */
  iban?: string;
  /** Hesap belirtilmeyen yeni kayıtların yazılacağı hesap (tür başına bir tane) */
  isPrimary?: boolean;
  /** POS'un parasının geçtiği banka hesabı */
  linkedBankAccountId?: string;
  /** POS aktarımında son kullanılan komisyon oranı (%) */
  lastCommissionRate?: number;
  /** Kullanılmayan hesap: listede gizlenir, seçim listelerinde çıkmaz */
  archived?: boolean;
}

export interface AccountTransaction {
  id: string;
  accountId: string;
  type: "giris" | "cikis" | "transfer_out" | "transfer_in";
  amount: number;
  date: string;
  description: string;
  targetAccountId?: string;
  createdAt: string;
}

export interface KeyboardShortcut {
  id: string;
  name: string;
  category: string;
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

export interface RecurringTransaction {
  id: string;
  title: string; // e.g., "Ofis Kirası", "Mali Müşavir Ücreti", "Türk Telekom Fiber"
  type: "expense" | "income"; // Gider / Gelir
  category: Expense['category'];
  amount: number;
  currency: "TRY" | "USD" | "EUR";
  account: "cash" | "bank" | "pos";
  bankAccountId?: string;
  cariId?: string;
  cariName?: string;
  frequency: "monthly" | "weekly" | "yearly"; // Periyot
  dayOfMonth: number; // 1-31
  startDate: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  lastProcessedDate?: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM-DD
  autoApprove?: boolean; // false = onay bekler, true = otomatik onay
  status: "active" | "paused"; // Aktif / Durduruldu
  description?: string;
  createdAt: string;
}

