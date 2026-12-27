import { nextYear, offlineAllowed } from './licensePolicy';
/**
 * Storm Ön Muhasebe - Yıllık Firma Lisans & Yenileme Talebi Servisi
 *
 * Lisans bitiş tarihi Firestore'da Timestamp olarak tutulur ve sunucu güvenlik kuralları
 * (request.time) ile doğrulanır. İstemci tarafı:
 *  - Kalan gün hesabını ve son 30 gün uyarı / kilit durumunu yönetir.
 *  - Çevrimdışı çalışma için son doğrulanmış sunucu bilgisini yerel olarak önbellekler.
 *  - Firmanın kurucu paneline yenileme talebi göndermesini ve kendi talep durumunu
 *    gerçek zamanlı izlemesini sağlar.
 */
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { logError } from '../utils/errorLogger';

export const LICENSE_REQUESTS_COLL = 'licenseRequests';
export const LICENSE_WARNING_DAYS = 30;
export const DEFAULT_LICENSE_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;


export type LicenseStatus = 'active' | 'expiring_soon' | 'expired' | 'unlimited';
export type LicenseRequestStatus = 'pending' | 'approved' | 'dismissed';

export interface FirmLicenseState {
  checked: boolean;
  status: LicenseStatus;
  expiresAtMs: number | null;
  daysRemaining: number | null;
  licenseNote?: string;
  clockTampered?: boolean;
}

export interface LicenseRequestRecord {
  firmCode: string;
  firmName: string;
  contactName: string;
  contactInfo: string;
  message: string;
  status: LicenseRequestStatus;
  requestedAt: string;
  resolvedAt?: string | null;
  founderNote?: string | null;
}

interface CachedLicenseInfo {
  expiresAtMs: number | null;
  lastVerifiedAtMs: number;
  licenseNote?: string;
}

const toErr = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));
const isPermissionError = (err: unknown) =>
  /permission|insufficient/i.test(String((err as any)?.code || (err as any)?.message || ''));

/** Firestore Timestamp, ISO metin, Date veya sayısal ms değerini epoch milisaniyesine çevirir. */
export function parseFirestoreDateMs(value: unknown): number | null {
  if (value == null) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) {
    const t = value.getTime();
    return Number.isNaN(t) ? null : t;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, any>;
    if (typeof obj.toMillis === 'function') {
      const t = obj.toMillis();
      return Number.isFinite(t) ? t : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const nanos = typeof obj.nanoseconds === 'number' ? obj.nanoseconds : 0;
      return obj.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  if (typeof value === 'string' && value.trim()) {
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? null : t;
  }
  return null;
}

/** Verilen tarihe (yoksa bugüne) 1 yıl ekler ve gün sonuna (23:59:59) sabitler. */
export function addOneYearEndOfDay(baseMs?: number | null): Date {
  return nextYear(baseMs ?? null, Date.now());
}

/** İlk firma oluşturma için sunucu kuralı sınırına (<= 366 gün) uyan 1 yıllık tarih üretir. */
export function createInitialOneYearDate(): Date {
  return new Date(Date.now() + DEFAULT_LICENSE_DAYS * DAY_MS);
}

/** Epoch ms değerini Türkçe tarih formatına (GG.AA.YYYY) çevirir. */
export function formatLicenseDate(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return 'Süresiz';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** `<input type="date">` için YYYY-MM-DD metni üretir. */
export function toDateInputValue(ms: number | null): string {
  const d = ms && Number.isFinite(ms) ? new Date(ms) : addOneYearEndOfDay();
  return new Date(d.getTime() + 10800000).toISOString().slice(0, 10);
}

/** `<input type="date">` değerini yerel gün sonu Date nesnesine çevirir. */
export function fromDateInputValue(ymd: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 20, 59, 59, 999));
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Lisans bitiş tarihine göre mevcut erişim durumunu hesaplar. */
export function evaluateFirmLicense(
  expiresAtMs: number | null,
  options?: { nowMs?: number; licenseNote?: string; clockTampered?: boolean },
): FirmLicenseState {
  const nowMs = options?.nowMs ?? Date.now();
  const licenseNote = options?.licenseNote;
  const clockTampered = Boolean(options?.clockTampered);

  if (expiresAtMs === null) {
    return {
      checked: true,
      status: 'unlimited',
      expiresAtMs: null,
      daysRemaining: null,
      licenseNote,
    };
  }

  const diffMs = expiresAtMs - nowMs;
  if (clockTampered || diffMs <= 0) {
    return {
      checked: true,
      status: 'expired',
      expiresAtMs,
      daysRemaining: 0,
      licenseNote,
      clockTampered,
    };
  }

  const daysRemaining = Math.max(1, Math.ceil(diffMs / DAY_MS));
  return {
    checked: true,
    status: daysRemaining <= LICENSE_WARNING_DAYS ? 'expiring_soon' : 'active',
    expiresAtMs,
    daysRemaining,
    licenseNote,
  };
}

function cacheKey(firmCode: string): string {
  return `storm_license_v258_${firmCode}`;
}

/** Çevrimdışı açılış ve saat geri alma koruması için son lisans bilgisini önbellekler. */
export function cacheFirmLicense(firmCode: string, expiresAtMs: number | null, verifiedAt: number, licenseNote?: string): void {
  try {
    const payload: CachedLicenseInfo = {
      expiresAtMs,
      lastVerifiedAtMs: verifiedAt,
      ...(licenseNote ? { licenseNote } : {}),
    };
    localStorage.setItem(cacheKey(firmCode), JSON.stringify(payload));
  } catch (err) {
    logError(toErr(err), 'licenseService.cacheFirmLicense');
  }
}

/** Önbellekteki lisans bilgisini okur; cihaz saati son çevrimiçi zamandan geri alınmışsa işaretler. */
export function readCachedFirmLicense(firmCode: string, now = Date.now()): FirmLicenseState | null {
  try {
    const raw = localStorage.getItem(cacheKey(firmCode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedLicenseInfo;
    const expiresAtMs = typeof parsed.expiresAtMs === 'number' ? parsed.expiresAtMs : null;
    const lastVerifiedAtMs = typeof parsed.lastVerifiedAtMs === 'number' ? parsed.lastVerifiedAtMs : 0;
    if (!offlineAllowed(lastVerifiedAtMs, now) || parsed.expiresAtMs !== expiresAtMs) return null;
    return evaluateFirmLicense(expiresAtMs, {
      nowMs: now,
      licenseNote: parsed.licenseNote,
    });
  } catch (err) {
    logError(toErr(err), 'licenseService.readCachedFirmLicense');
    return null;
  }
}

/** Firma kullanıcısının kurucu paneline lisans yenileme talebi göndermesini sağlar. */
export async function submitLicenseRenewalRequest(params: {
  firmCode: string;
  firmName: string;
  contactName: string;
  contactInfo: string;
  message: string;
}): Promise<{ ok: true } | { ok: false; message: string }> {
  const firmCode = (params.firmCode || '').trim();
  const firmName = (params.firmName || firmCode).trim().slice(0, 120);
  const contactName = (params.contactName || '').trim().slice(0, 100);
  const contactInfo = (params.contactInfo || '').trim().slice(0, 120);
  const message = (params.message || '').trim().slice(0, 500);

  if (!firmCode) return { ok: false, message: 'Firma bilgisi bulunamadı.' };
  if (contactName.length < 2) return { ok: false, message: 'Lütfen adınızı ve soyadınızı yazın.' };
  if (contactInfo.length < 3) return { ok: false, message: 'Lütfen ulaşabileceğimiz bir telefon numarası veya e-posta yazın.' };

  try {
    await setDoc(doc(db, LICENSE_REQUESTS_COLL, firmCode), {
      firmCode,
      firmName: firmName || firmCode,
      contactName,
      contactInfo,
      message,
      status: 'pending',
      requestedAt: new Date().toISOString(),
    });
    return { ok: true };
  } catch (err: any) {
    logError(toErr(err), 'licenseService.submitLicenseRenewalRequest');
    if (isPermissionError(err)) {
      return { ok: false, message: 'Talep gönderilemedi: sunucu izinleri doğrulanamadı. Lütfen daha sonra tekrar deneyin.' };
    }
    return { ok: false, message: 'Talep gönderilemedi. İnternet bağlantınızı kontrol edip tekrar deneyin.' };
  }
}

export function normalizeLicenseRequest(id: string, data: Record<string, any>): LicenseRequestRecord {
  const rawStatus = data.status;
  const status: LicenseRequestStatus =
    rawStatus === 'approved' || rawStatus === 'dismissed' ? rawStatus : 'pending';
  return {
    firmCode: typeof data.firmCode === 'string' && data.firmCode ? data.firmCode : id,
    firmName: typeof data.firmName === 'string' && data.firmName ? data.firmName : id,
    contactName: typeof data.contactName === 'string' ? data.contactName : '',
    contactInfo: typeof data.contactInfo === 'string' ? data.contactInfo : '',
    message: typeof data.message === 'string' ? data.message : '',
    status,
    requestedAt: typeof data.requestedAt === 'string' ? data.requestedAt : '',
    resolvedAt: typeof data.resolvedAt === 'string' ? data.resolvedAt : null,
    founderNote: typeof data.founderNote === 'string' ? data.founderNote : null,
  };
}

/** Firmanın kendi yenileme talebini gerçek zamanlı izler. */
export function subscribeMyLicenseRequest(
  firmCode: string,
  onChange: (request: LicenseRequestRecord | null) => void,
): () => void {
  try {
    return onSnapshot(
      doc(db, LICENSE_REQUESTS_COLL, firmCode),
      (snap) => {
        if (!snap.exists()) {
          onChange(null);
          return;
        }
        onChange(normalizeLicenseRequest(snap.id, snap.data() as Record<string, any>));
      },
      (err) => {
        if (!isPermissionError(err)) {
          logError(toErr(err), 'licenseService.subscribeMyLicenseRequest');
        }
      },
    );
  } catch (err) {
    logError(toErr(err), 'licenseService.subscribeMyLicenseRequest');
    return () => undefined;
  }
}
