/**
 * Yönetim Paneli > Firmalar (yalnızca sistem kurucusu).
 *
 * Kurucu hesabıyla girilir; firmalar listelenir, yıllık lisans süreleri yönetilir,
 * kullanıcılardan gelen yenileme talepleri onaylanır, şifre kasasındaki şifre gösterilir,
 * firma dondurulur / yeniden başlatılır, silinir ya da yeni firma kurulur.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle, Building2, Calendar, CalendarPlus, Check, CheckCircle2, Copy, Eye, EyeOff,
  KeyRound, Loader2, LogOut, Pause, Play, Plus, RefreshCw, ShieldCheck, Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { logError } from '../utils/errorLogger';
import { suggestTenantCode } from '../utils/tenantAuth';
import {
  FirmRecord, MIN_FOUNDER_PASSWORD_LENGTH, assignDefaultOneYearToExistingFirms,
  buildFirestoreRules, createFirmFromPanel, createFounderAccount, deleteFirm,
  extendFirmLicenseOneYear, isPermissionDenied, listFirms, watchRequests,
  setFirmLicenseExpiry, setFirmStatus, signInFounder, signOutFounder, watchFounder,
} from './founderAuth';
import {
  LicenseRequestRecord, addOneYearEndOfDay, evaluateFirmLicense,
  formatLicenseDate, fromDateInputValue, toDateInputValue,
} from './licenseService';
import { RenewalRequestsSection } from './RenewalRequestsSection';
import { openSealedPassword, unlockVault } from './passwordVault';

interface FirmsPanelProps {
  /** Panele girilen ana kod (şifre kasasını açmak için; yalnızca bellekte) */
  masterCode: string;
  isLight: boolean;
}

type View = 'loading' | 'login' | 'create' | 'setup' | 'list';

interface LicenseEditState {
  code: string;
  dateStr: string;
  unlimited: boolean;
  note: string;
}

const toErr = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('tr-TR')} ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
}

const STATUS_LABEL: Record<FirmRecord['status'], string> = { active: 'Aktif', suspended: 'Durduruldu', deleted: 'Silindi' };

export const FirmsPanel: React.FC<FirmsPanelProps> = ({ masterCode, isLight }) => {
  const [view, setView] = useState<View>('loading');
  const [founder, setFounder] = useState<User | null>(null);
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [busy, setBusy] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [firms, setFirms] = useState<FirmRecord[]>([]);
  const [requests, setRequests] = useState<LicenseRequestRecord[]>([]);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealing, setRevealing] = useState<string | null>(null);
  const [rowBusy, setRowBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<{ code: string; typed: string; progress: number | null } | null>(null);
  const [editingLicense, setEditingLicense] = useState<LicenseEditState | null>(null);
  const [newFirm, setNewFirm] = useState<{
    name: string;
    code: string;
    password: string;
    codeTouched: boolean;
    licenseDateStr: string;
    unlimited: boolean;
  } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const vaultKeyRef = useRef<Promise<CryptoKey> | null>(null);
  const hideTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const card = isLight ? 'bg-slate-50 border border-slate-200' : 'bg-white/5 border border-white/10';
  const text = isLight ? 'text-slate-800' : 'text-white';
  const sub = isLight ? 'text-slate-500' : 'text-white/55';
  const divider = isLight ? 'border-slate-200' : 'border-white/10';
  const input = `w-full px-3 py-2.5 rounded-xl text-sm outline-none transition ${isLight ? 'bg-white border border-slate-300 focus:border-teal-500 text-slate-800' : 'bg-white/5 border border-white/10 focus:border-teal-500 text-white'}`;
  const btn = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0';
  const btnGhost = `${btn} ${isLight ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100' : 'bg-white/5 border border-white/10 text-white/80 hover:bg-white/10'}`;
  const btnPrimary = `${btn} bg-teal-600 hover:bg-teal-700 text-white`;

  const flashNotice = useCallback((msg: string) => {
    setNotice(msg);
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    noticeTimerRef.current = setTimeout(() => setNotice(null), 4500);
  }, []);

  useEffect(() => {
    if (!founder || view !== 'list') return;
    return watchRequests(setRequests, () => setError('Yenileme talepleri okunamadı. Kurallar bölümünden Firebase izinlerini kontrol edin.'));
  }, [founder, view]);

  const loadFirms = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      setFirms(await listFirms());
      setView('list');
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.loadFirms');
      if (isPermissionDenied(err)) {
        setError('Firmalar okunamadı: Firebase kuralları henüz yüklenmemiş. Aşağıdaki adımları izleyin.');
        setView('setup');
      } else {
        setError(`Firmalar okunamadı: ${toErr(err).message}`);
        setView('list');
      }
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let first = true;
    const unsub = watchFounder((user) => {
      setFounder(user);
      if (first) {
        first = false;
        if (user) loadFirms();
        else setView('login');
      } else if (!user) {
        setView('login');
      }
    });
    const timers = hideTimers.current;
    return () => {
      unsub();
      Object.values(timers).forEach(clearTimeout);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    };
  }, [loadFirms]);

  const handleLogin = async () => {
    setBusy(true);
    setError(null);
    const res = await signInFounder(password);
    setBusy(false);
    if ('message' in res) return setError(res.message);
    setPassword('');
    loadFirms();
  };

  const handleCreateFounder = async () => {
    setError(null);
    if (password.length < MIN_FOUNDER_PASSWORD_LENGTH) return setError(`Kurucu şifresi en az ${MIN_FOUNDER_PASSWORD_LENGTH} karakter olmalıdır.`);
    if (password !== password2) return setError('Şifreler eşleşmiyor.');
    setBusy(true);
    const res = await createFounderAccount(password);
    setBusy(false);
    if ('message' in res) return setError(res.message);
    setPassword('');
    setPassword2('');
    setView('setup');
  };

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 1500);
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.copy');
    }
  };

  const revealPassword = async (firm: FirmRecord) => {
    if (revealed[firm.code]) {
      setRevealed((r) => { const n = { ...r }; delete n[firm.code]; return n; });
      return;
    }
    if (!firm.sealedPassword) return;
    setRevealing(firm.code);
    setError(null);
    try {
      if (!vaultKeyRef.current) vaultKeyRef.current = unlockVault(masterCode);
      const key = await vaultKeyRef.current;
      const value = await openSealedPassword(firm.sealedPassword, key);
      setRevealed((r) => ({ ...r, [firm.code]: value }));
      clearTimeout(hideTimers.current[firm.code]);
      // Ekranda açık kalmasın: 30 sn sonra gizlenir
      hideTimers.current[firm.code] = setTimeout(() => {
        setRevealed((r) => { const n = { ...r }; delete n[firm.code]; return n; });
      }, 30_000);
    } catch (err) {
      vaultKeyRef.current = null;
      logError(toErr(err), 'FirmsPanel.revealPassword');
      setError('Şifre açılamadı. Şifre kasası bu ana kodla eşleşmiyor ya da kayıt bozuk.');
    } finally {
      setRevealing(null);
    }
  };

  const toggleStatus = async (firm: FirmRecord) => {
    setRowBusy(firm.code);
    setError(null);
    try {
      await setFirmStatus(firm.code, firm.status === 'active' ? 'suspended' : 'active');
      await loadFirms();
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.toggleStatus');
      setError(`Durum değiştirilemedi: ${toErr(err).message}`);
    } finally {
      setRowBusy(null);
    }
  };

  const handleQuickExtend = async (firm: FirmRecord) => {
    setRowBusy(firm.code);
    setError(null);
    try {
      const nextDate = await extendFirmLicenseOneYear(firm);
      await loadFirms();
      flashNotice(`${firm.name} lisansı ${formatLicenseDate(nextDate.getTime())} tarihine (+1 yıl) uzatıldı.`);
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.extendOneYear');
      setError(`Lisans uzatılamadı: ${toErr(err).message}`);
    } finally {
      setRowBusy(null);
    }
  };

  const handleSaveCustomLicense = async () => {
    if (!editingLicense) return;
    let targetDate: Date | null = null;
    if (!editingLicense.unlimited) {
      targetDate = fromDateInputValue(editingLicense.dateStr);
      if (!targetDate) {
        setError('Lütfen geçerli bir bitiş tarihi seçin.');
        return;
      }
    }
    setRowBusy(editingLicense.code);
    setError(null);
    try {
      await setFirmLicenseExpiry(editingLicense.code, targetDate, editingLicense.note);
      const savedLabel = targetDate ? formatLicenseDate(targetDate.getTime()) : 'Süresiz';
      const targetCode = editingLicense.code;
      setEditingLicense(null);
      await loadFirms();
      flashNotice(`${targetCode} lisans süresi güncellendi (${savedLabel}).`);
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.saveCustomLicense');
      setError(`Lisans tarihi güncellenemedi: ${toErr(err).message}`);
    } finally {
      setRowBusy(null);
    }
  };

  const handleBulkAssignOneYear = async () => {
    setBulkBusy(true);
    setError(null);
    try {
      const count = await assignDefaultOneYearToExistingFirms(firms);
      await loadFirms();
      if (count > 0) {
        flashNotice(`${count} aktif firmaya 28.12.2027 tarihine kadar lisans atandı.`);
      }
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.bulkAssignOneYear');
      setError(`Toplu lisans ataması başarısız: ${toErr(err).message}`);
    } finally {
      setBulkBusy(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting || deleting.typed.trim() !== deleting.code) return;
    const code = deleting.code;
    setDeleting({ ...deleting, progress: 0 });
    setError(null);
    try {
      await deleteFirm(code, (n) => setDeleting((d) => (d ? { ...d, progress: n } : d)));
      setDeleting(null);
      await loadFirms();
    } catch (err) {
      logError(toErr(err), 'FirmsPanel.deleteFirm');
      setError(`Silme yarıda kaldı: ${toErr(err).message}. Tekrar deneyebilirsiniz.`);
      setDeleting((d) => (d ? { ...d, progress: null } : d));
    }
  };

  const handleCreateFirm = async () => {
    if (!newFirm) return;
    let expiryDate: Date | null = null;
    if (!newFirm.unlimited) {
      expiryDate = fromDateInputValue(newFirm.licenseDateStr);
      if (!expiryDate) {
        setError('Lütfen yeni firma için geçerli bir lisans bitiş tarihi seçin.');
        return;
      }
    }
    setBusy(true);
    setError(null);
    const res = await createFirmFromPanel(newFirm.name, newFirm.code, newFirm.password, expiryDate);
    setBusy(false);
    if ('message' in res) return setError(res.message);
    setNewFirm(null);
    await loadFirms();
    flashNotice('Yeni firma oluşturuldu ve lisans süresi tanımlandı.');
  };

  const errorBox = error && (
    <div className="mb-4 flex items-start gap-2 p-3 rounded-xl text-xs font-bold bg-rose-500/10 border border-rose-500/25 text-rose-500">
      <AlertTriangle size={14} className="shrink-0 mt-0.5" /> <span>{error}</span>
    </div>
  );

  const noticeBox = notice && (
    <div className="mb-4 flex items-start gap-2 p-3 rounded-xl text-xs font-semibold bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400">
      <CheckCircle2 size={14} className="shrink-0 mt-0.5" /> <span>{notice}</span>
    </div>
  );

  if (view === 'loading') {
    return <div className={`flex items-center justify-center gap-2 py-12 text-sm ${sub}`}><Loader2 size={16} className="animate-spin" /> Yükleniyor…</div>;
  }

  if (view === 'login' || view === 'create') {
    const creating = view === 'create';
    return (
      <div className="max-w-md mx-auto py-6">
        <div className={`p-5 rounded-2xl ${card}`}>
          <div className="flex items-center gap-2 mb-1">
            <ShieldCheck size={18} className="text-teal-500" />
            <h3 className={`text-sm font-extrabold ${text}`}>{creating ? 'Kurucu Hesabı Oluştur' : 'Kurucu Girişi'}</h3>
          </div>
          <p className={`text-xs mb-4 ${sub}`}>
            {creating
              ? 'Firmaları yönetmek için size özel bir hesap açılır. Bu şifreyi kimseyle paylaşmayın; ana koddan farklı ve en az 8 karakter olsun.'
              : 'Firmaları görmek ve yönetmek için kurucu şifrenizi girin.'}
          </p>
          {errorBox}
          <input id="founder-password" type="password" autoComplete="off" className={input} placeholder="Kurucu şifresi" value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !creating) handleLogin(); }} />
          {creating && (
            <input id="founder-password2" type="password" autoComplete="off" className={`${input} mt-2`} placeholder="Şifre tekrar" value={password2} onChange={(e) => setPassword2(e.target.value)} />
          )}
          <div className="mt-4 flex items-center justify-between gap-2">
            <button type="button" className={`text-xs font-bold underline underline-offset-2 cursor-pointer ${sub}`} onClick={() => { setError(null); setView(creating ? 'login' : 'create'); }}>
              {creating ? 'Hesabım var, giriş yap' : 'İlk kez mi? Kurucu hesabı oluştur'}
            </button>
            <button id="founder-submit" type="button" disabled={busy || !password} onClick={creating ? handleCreateFounder : handleLogin} className={btnPrimary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {creating ? 'Oluştur' : 'Giriş'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (view === 'setup') {
    const uid = founder?.uid || '';
    const rules = uid ? buildFirestoreRules(uid) : '';
    return (
      <div className="space-y-4">
        {errorBox}
        <div className={`p-5 rounded-2xl ${card}`}>
          <h3 className={`text-sm font-extrabold mb-1 ${text}`}>Son adım: Firebase güvenlik kuralları (bir kerelik)</h3>
          <p className={`text-xs mb-3 ${sub}`}>Bu kurallar firmaları yalnızca sizin hesabınızın yönetmesini, lisans süresi dolan veya durdurulan firmanın veriye erişememesini sunucu tarafında garanti eder.</p>
          <ol className={`text-xs space-y-1.5 list-decimal pl-5 mb-4 ${text}`}>
            <li><b>console.firebase.google.com</b> adresinde projenizi açın (aesthetic-light-cw2h4).</li>
            <li>Sol menüden <b>Firestore Database</b>'e girin; üstteki veritabanı seçicisinde <b>ai-studio-…</b> veritabanının seçili olduğundan emin olun.</li>
            <li><b>Kurallar (Rules)</b> sekmesini açın, mevcut kuralları yedekleyin ve uygulamaya özel ek kurallar varsa karşılaştırın.</li>
            <li>Aşağıdaki <b>Kuralları Kopyala</b> düğmesine basıp oraya yapıştırın ve <b>Yayınla (Publish)</b> deyin.</li>
            <li>Buraya dönüp <b>Firmaları Göster</b>'e basın.</li>
          </ol>
          <div className={`flex flex-wrap items-center gap-2 mb-2 text-xs ${sub}`}>
            <span>Kurucu kimliğiniz (UID):</span>
            <code id="founder-uid" className={`px-2 py-1 rounded-lg font-mono ${isLight ? 'bg-white border border-slate-200 text-slate-800' : 'bg-black/40 text-white'}`}>{uid}</code>
          </div>
          <textarea readOnly value={rules} rows={10} className={`${input} font-mono text-[11px] leading-snug`} />
          <div className="mt-3 flex flex-wrap gap-2 justify-end">
            <button type="button" className={btnGhost} onClick={() => copy('rules', rules)}>
              {copied === 'rules' ? <Check size={14} /> : <Copy size={14} />} {copied === 'rules' ? 'Kopyalandı' : 'Kuralları Kopyala'}
            </button>
            <button id="founder-show-firms" type="button" className={btnPrimary} disabled={busy} onClick={loadFirms}>
              {busy && <Loader2 size={14} className="animate-spin" />} Firmaları Göster
            </button>
          </div>
        </div>
      </div>
    );
  }

  const unlicensedActiveCount = firms.filter((f) => f.status === 'active' && f.legacy).length;

  // Liste
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className={`text-sm font-extrabold ${text}`}>Firmalar ({firms.filter((f) => f.status !== 'deleted').length})</h3>
          <p className={`text-[11px] ${sub}`}>Aktif firmaların yıllık lisans sürelerini buradan takip edip uzatabilirsiniz.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btnGhost} onClick={loadFirms} disabled={busy}><RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Yenile</button>
          <button
            id="firm-new"
            type="button"
            className={btnPrimary}
            onClick={() =>
              setNewFirm({
                name: '',
                code: '',
                password: '',
                codeTouched: false,
                licenseDateStr: toDateInputValue(addOneYearEndOfDay().getTime()),
                unlimited: false,
              })
            }
          >
            <Plus size={14} /> Yeni Firma
          </button>
          <button type="button" className={btnGhost} onClick={() => setView('setup')}><KeyRound size={14} /> Kurallar</button>
          <button type="button" className={btnGhost} onClick={() => signOutFounder()}><LogOut size={14} /> Kurucu Çıkışı</button>
        </div>
      </div>

      {errorBox}
      {noticeBox}

      {/* Mevcut aktif firmalara tek tıkla 1 yıl atama şeridi */}
      {unlicensedActiveCount > 0 && (
        <div className={`p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 ${
          isLight ? 'bg-amber-50 border border-amber-200' : 'bg-amber-500/10 border border-amber-500/30'
        }`}>
          <div className="min-w-0">
            <p className={`text-xs font-bold ${isLight ? 'text-amber-950' : 'text-amber-200'} tabular-nums`}>
              Geçiş tarihini kullanan {unlicensedActiveCount} aktif firma var.
            </p>
            <p className={`text-[11px] mt-0.5 ${isLight ? 'text-amber-800' : 'text-amber-200/75'}`}>
              Bu firmalar 28.12.2027 sonuna kadar kullanabilir. Tarihi firma kayıtlarına işleyebilirsiniz.
            </p>
          </div>
          <button
            type="button"
            disabled={bulkBusy}
            onClick={handleBulkAssignOneYear}
            className={`${btn} bg-amber-600 hover:bg-amber-700 text-white`}
          >
            {bulkBusy ? <Loader2 size={14} className="animate-spin" /> : <CalendarPlus size={14} />}
            İlk Yılı Kaydet ({unlicensedActiveCount})
          </button>
        </div>
      )}

      {/* Firmalardan gelen yenileme talepleri */}
      <RenewalRequestsSection
        requests={requests}
        firms={firms}
        isLight={isLight}
        onUpdated={async (msg) => {
          await loadFirms();
          flashNotice(msg);
        }}
        onError={(msg) => setError(msg)}
      />

      {newFirm && (
        <div className={`p-4 rounded-2xl ${card}`}>
          <h4 className={`text-xs font-bold mb-3 ${text}`}>Yeni Firma Kur</h4>
          <div className="grid sm:grid-cols-3 gap-2">
            <input id="new-firm-name" className={input} placeholder="Firma adı" value={newFirm.name} onChange={(e) => setNewFirm({ ...newFirm, name: e.target.value, code: newFirm.codeTouched ? newFirm.code : suggestTenantCode(e.target.value) })} />
            <input id="new-firm-code" className={`${input} font-mono`} placeholder="firma_kodu" value={newFirm.code} onChange={(e) => setNewFirm({ ...newFirm, code: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''), codeTouched: true })} />
            <input id="new-firm-password" className={input} placeholder="Şifre (en az 6)" value={newFirm.password} onChange={(e) => setNewFirm({ ...newFirm, password: e.target.value })} />
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <span className={`text-xs font-medium ${sub}`}>Lisans bitişi:</span>
                <input
                  type="date"
                  disabled={newFirm.unlimited}
                  value={newFirm.licenseDateStr}
                  onChange={(e) => setNewFirm({ ...newFirm, licenseDateStr: e.target.value })}
                  className={`px-2.5 py-1.5 rounded-lg text-xs outline-none disabled:opacity-40 ${
                    isLight ? 'bg-white border border-slate-300 text-slate-800' : 'bg-black/30 border border-white/15 text-white'
                  }`}
                />
              </div>
              <label className={`inline-flex items-center gap-1.5 text-xs cursor-pointer ${sub}`}>
                <input
                  type="checkbox"
                  checked={newFirm.unlimited}
                  onChange={(e) => setNewFirm({ ...newFirm, unlimited: e.target.checked })}
                />
                Süresiz
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" className={btnGhost} onClick={() => setNewFirm(null)}>Vazgeç</button>
              <button id="new-firm-save" type="button" className={btnPrimary} disabled={busy} onClick={handleCreateFirm}>{busy && <Loader2 size={14} className="animate-spin" />} Firmayı Kur</button>
            </div>
          </div>
        </div>
      )}

      {firms.length === 0 ? (
        <div className={`text-center py-10 text-sm ${sub}`}>
          <Building2 size={36} className="mx-auto mb-3 opacity-50" />
          Henüz kayıtlı firma yok. Firmalar bu sürümle giriş yaptıkça burada görünür.
        </div>
      ) : (
        <div className="space-y-2">
          {firms.map((firm) => {
            const deleted = firm.status === 'deleted';
            const pw = revealed[firm.code];
            const licenseEval = evaluateFirmLicense(firm.licenseExpiresAtMs);
            const isEditingLic = editingLicense?.code === firm.code;

            const statusColor =
              firm.status === 'suspended'
                ? 'text-amber-600 dark:text-amber-400'
                : firm.status === 'deleted'
                  ? sub
                  : licenseEval.status === 'expired'
                    ? 'text-red-600 dark:text-red-400'
                    : licenseEval.status === 'expiring_soon'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400';

            const licenseSummary =
              firm.status !== 'active'
                ? STATUS_LABEL[firm.status]
                : licenseEval.status === 'unlimited'
                  ? 'Aktif · Lisans: Süresiz'
                  : licenseEval.status === 'expired'
                    ? `Süresi Doldu · Bitiş: ${formatLicenseDate(firm.licenseExpiresAtMs)}`
                    : licenseEval.status === 'expiring_soon'
                      ? `Son ${licenseEval.daysRemaining} gün · Bitiş: ${formatLicenseDate(firm.licenseExpiresAtMs)}`
                      : `Aktif · Bitiş: ${formatLicenseDate(firm.licenseExpiresAtMs)} (${licenseEval.daysRemaining} gün)`;

            return (
              <div key={firm.code} id={`firm-row-${firm.code}`} className={`p-4 rounded-2xl ${card} ${deleted ? 'opacity-60' : ''}`}>
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span className={`text-sm font-extrabold ${text}`}>{firm.name}</span>
                      <span aria-hidden="true" className={sub}>·</span>
                      <span className={`text-xs font-semibold ${statusColor}`}>{licenseSummary}</span>
                    </div>
                    <div className={`mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-mono tabular-nums ${sub}`}>
                      <span>Kod: {firm.code}</span>
                      <span aria-hidden="true">·</span>
                      <span>Kuruluş: {formatDateTime(firm.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>Son giriş: {formatDateTime(firm.lastLoginAt)}{firm.lastDevice ? ` (${firm.lastDevice})` : ''}</span>
                      {firm.appVersion && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>v{firm.appVersion}</span>
                        </>
                      )}
                    </div>
                    {firm.history.length > 0 && (
                      <details className={`mt-2 text-xs ${sub}`}>
                        <summary className="cursor-pointer font-bold">Lisans geçmişi ({firm.history.length})</summary>
                        {firm.history.map((entry, i) => <p className="mt-1" key={i}>{entry}</p>)}
                      </details>
                    )}
                    {firm.licenseNote && (
                      <p className={`mt-1 text-[11px] ${sub}`}>Lisans notu: {firm.licenseNote}</p>
                    )}
                    {pw && (
                      <div className="mt-2 inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-teal-500/10 border border-teal-500/25">
                        <span className="text-[11px] font-bold text-teal-500">Şifre:</span>
                        <code className={`text-sm font-mono ${text}`} data-firm-password={firm.code}>{pw}</code>
                        <button type="button" className="text-teal-500 cursor-pointer" title="Kopyala" onClick={() => copy(firm.code, pw)}>{copied === firm.code ? <Check size={14} /> : <Copy size={14} />}</button>
                      </div>
                    )}
                  </div>
                  {!deleted && (
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        data-action="extend-year"
                        className={btnPrimary}
                        disabled={rowBusy === firm.code}
                        onClick={() => handleQuickExtend(firm)}
                      >
                        {rowBusy === firm.code ? <Loader2 size={14} className="animate-spin" /> : <CalendarPlus size={14} />}
                        +1 Yıl Uzat
                      </button>
                      <button
                        type="button"
                        data-action="edit-license"
                        className={btnGhost}
                        disabled={rowBusy === firm.code}
                        onClick={() =>
                          setEditingLicense(
                            isEditingLic
                              ? null
                              : {
                                  code: firm.code,
                                  dateStr: toDateInputValue(firm.licenseExpiresAtMs),
                                  unlimited: firm.licenseExpiresAtMs === null,
                                  note: firm.licenseNote || '',
                                },
                          )
                        }
                      >
                        <Calendar size={14} /> Süre Düzenle
                      </button>
                      <button
                        type="button"
                        data-action="reveal"
                        className={btnGhost}
                        disabled={!firm.sealedPassword || revealing === firm.code}
                        title={firm.sealedPassword ? '' : 'Şifre kasada yok: firma bu sürümle bir kez giriş yapınca görünür'}
                        onClick={() => revealPassword(firm)}
                      >
                        {revealing === firm.code ? <Loader2 size={14} className="animate-spin" /> : pw ? <EyeOff size={14} /> : <Eye size={14} />}
                        {firm.sealedPassword ? (pw ? 'Gizle' : 'Şifre') : 'Şifre yok'}
                      </button>
                      <button type="button" data-action="toggle" className={btnGhost} disabled={rowBusy === firm.code} onClick={() => toggleStatus(firm)}>
                        {rowBusy === firm.code ? <Loader2 size={14} className="animate-spin" /> : firm.status === 'active' ? <Pause size={14} /> : <Play size={14} />}
                        {firm.status === 'active' ? 'Durdur' : 'Başlat'}
                      </button>
                      <button type="button" data-action="delete" className={`${btn} bg-rose-500/10 text-rose-500 hover:bg-rose-500/20`} onClick={() => setDeleting({ code: firm.code, typed: '', progress: null })}>
                        <Trash2 size={14} /> Sil
                      </button>
                    </div>
                  )}
                </div>

                {/* Özel Lisans Süresi Düzenleyici */}
                {isEditingLic && editingLicense && (
                  <div className={`mt-3 pt-3 border-t ${divider} flex flex-col sm:flex-row sm:items-end gap-2.5`}>
                    <div className="sm:w-44 shrink-0">
                      <label className={`block text-[11px] font-medium mb-1 ${sub}`}>Lisans Bitiş Tarihi</label>
                      <input
                        type="date"
                        disabled={editingLicense.unlimited}
                        value={editingLicense.dateStr}
                        onChange={(e) => setEditingLicense({ ...editingLicense, dateStr: e.target.value })}
                        className={`${input} py-2 text-xs disabled:opacity-40`}
                      />
                    </div>
                    <div className="flex-1">
                      <label className={`block text-[11px] font-medium mb-1 ${sub}`}>Lisans Notu (İsteğe Bağlı)</label>
                      <input
                        type="text"
                        maxLength={200}
                        placeholder="Örn. 2027 yıllık abonelik"
                        value={editingLicense.note}
                        onChange={(e) => setEditingLicense({ ...editingLicense, note: e.target.value })}
                        className={`${input} py-2 text-xs`}
                      />
                    </div>
                    <label className={`inline-flex items-center gap-1.5 text-xs pb-2 cursor-pointer whitespace-nowrap ${sub}`}>
                      <input
                        type="checkbox"
                        checked={editingLicense.unlimited}
                        onChange={(e) => setEditingLicense({ ...editingLicense, unlimited: e.target.checked })}
                      />
                      Süresiz
                    </label>
                    <div className="flex gap-2 shrink-0">
                      <button type="button" className={btnGhost} onClick={() => setEditingLicense(null)}>Vazgeç</button>
                      <button
                        type="button"
                        disabled={rowBusy === firm.code}
                        onClick={handleSaveCustomLicense}
                        className={btnPrimary}
                      >
                        {rowBusy === firm.code ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        Kaydet
                      </button>
                    </div>
                  </div>
                )}

                {deleting?.code === firm.code && (
                  <div className="mt-3 p-3 rounded-xl bg-rose-500/10 border border-rose-500/25">
                    <p className="text-xs font-bold text-rose-500 mb-2">
                      Firmanın bütün verisi (cariler, stoklar, işlemler, ayarlar, kullanıcılar) kalıcı olarak silinir ve firma bir daha giriş yapamaz. Geri alınamaz.
                      Onaylamak için firma kodunu yazın: <code className="font-mono">{firm.code}</code>
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input data-delete-confirm={firm.code} className={`${input} font-mono`} value={deleting.typed} onChange={(e) => setDeleting({ ...deleting, typed: e.target.value })} disabled={deleting.progress !== null} />
                      <div className="flex gap-2 shrink-0">
                        <button type="button" className={btnGhost} onClick={() => setDeleting(null)} disabled={deleting.progress !== null}>Vazgeç</button>
                        <button type="button" data-delete-go={firm.code} className={`${btn} bg-rose-600 hover:bg-rose-700 text-white`} disabled={deleting.typed.trim() !== firm.code || deleting.progress !== null} onClick={confirmDelete}>
                          {deleting.progress !== null ? <><Loader2 size={14} className="animate-spin" /> {deleting.progress} kayıt silindi…</> : <><Trash2 size={14} /> Kalıcı Olarak Sil</>}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
