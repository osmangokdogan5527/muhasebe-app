import { effectiveExpiry } from './licensePolicy';
/**
 * Firma kaydı (firmalar/{firmaKodu}): sistem kurucusunun firmaları görebilmesi, dondurabilmesi,
 * yıllık lisans süresini yönetebilmesi ve silebilmesi için. Firma tarafı burada:
 *  - Her girişte kendi kaydını günceller (ad, son giriş, sürüm, cihaz, şifre kasası kopyası).
 *  - Yeni oluşturulan kayda otomatik 1 yıllık başlangıç lisansı ekler.
 *  - Girişte ve çalışırken durumunu ve lisans süresini denetler:
 *      • Dondurulmuş/silinmiş firma uygulamaya giremez.
 *      • Süresi dolmuş firma kilit ekranına düşer ve kurucu paneline yenileme talebi gönderebilir.
 *
 * Firestore kuralları: firma kendi kaydını okuyup temel giriş bilgilerini yazabilir ama
 * "status" ve "licenseExpiresAt" alanlarını değiştiremez; yalnızca kurucu hesabı değiştirebilir.
 */
import { serverTimestamp, updateDoc, Timestamp, doc, runTransaction, getDocFromServer, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { APP_VERSION } from '../constants';
import { currentDevice } from '../users/activityTypes';
import { logError } from '../utils/errorLogger';
import { sealPassword } from './passwordVault';
import {
  FirmLicenseState,
  cacheFirmLicense,
  createInitialOneYearDate,
  evaluateFirmLicense,
  parseFirestoreDateMs,
  readCachedFirmLicense,
} from './licenseService';

export const FIRM_REGISTRY_COLL = 'firmalar';

export type FirmStatus = 'active' | 'suspended' | 'deleted';

export const FIRM_BLOCKED_MESSAGES: Record<Exclude<FirmStatus, 'active'>, string> = {
  suspended: 'Bu firma hesabı geçici olarak durdurulmuştur. Lütfen sistem yöneticinizle iletişime geçin.',
  deleted: 'Bu firma hesabı kapatılmıştır. Lütfen sistem yöneticinizle iletişime geçin.',
};

const isPermissionError = (err: unknown) => /permission|insufficient/i.test(String((err as any)?.code || (err as any)?.message || ''));

function logQuiet(err: unknown, context: string) {
  // Kurallar henüz yüklenmediyse izin hatası beklenen durumdur; günlüğü doldurmaz
  if (isPermissionError(err)) return;
  logError(err instanceof Error ? err : new Error(String(err)), context);
}

export function normalizeFirmStatus(value: unknown): FirmStatus {
  return value === 'suspended' || value === 'deleted' ? value : 'active';
}

/**
 * Girişten hemen sonra: firma dondurulmuş/silinmişse kullanıcıya gösterilecek mesaj, değilse null.
 * Lisans süresi dolmuş firmalar burada çıkış yaptırılmaz; kilit ekranında yenileme talebi gönderebilmeleri
 * için kısıtlı oturumda kalır (muhasebe verileri Firestore kurallarıyla kapalıdır).
 */
export async function checkFirmBlocked(code: string): Promise<string | null> {
  try {
    const snap = await Promise.race([
      getDocFromServer(doc(db, FIRM_REGISTRY_COLL, code)),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 5000)),
    ]);
    if (!snap || !snap.exists()) return null;
    const data = snap.data() as Record<string, any>;
    const status = normalizeFirmStatus(data?.status);
    if (status !== 'active') return FIRM_BLOCKED_MESSAGES[status];
    return null;
  } catch (err) {
    logQuiet(err, 'firmRegistry.checkFirmBlocked');
    return null;
  }
}

/** Giriş/kayıt/şifre değişiminde firma kaydını günceller (beklemez; hata girişi etkilemez) */
export async function recordFirmLogin(code: string, name: string, password?: string): Promise<void> {
  try {
    const ref = doc(db, FIRM_REGISTRY_COLL, code);
    const now = new Date().toISOString();
    const sealed = password ? await sealPassword(password) : null;
    const data: Record<string, any> = {
      code,
      name: (name || code).slice(0, 120),
      lastLoginAt: now,
      lastDevice: currentDevice(),
      appVersion: APP_VERSION,
    };
    if (sealed) data.sealedPassword = sealed;
    await runTransaction(db, async tx => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        data.createdAt = now;
        data.status = 'active';
        data.licenseExpiresAt = Timestamp.fromDate(createInitialOneYearDate());
      }
      tx.set(ref, data, { merge: true });
    });
  } catch (err) {
    logQuiet(err, 'firmRegistry.recordFirmLogin');
  }
}

/** Çalışırken durum değişirse (kurucu dondurdu/sildi) bildirir */
export function subscribeFirmStatus(code: string, onBlocked: (message: string) => void): () => void {
  return subscribeFirmAccess(code, { onBlocked });
}

/**
 * Firma erişim durumunu ve lisans süresini gerçek zamanlı izler.
 *  - Dondurulma/silinme -> onBlocked (anında çıkış)
 *  - Süre dolumu veya son 30 gün -> onLicenseChange (kilit ekranı / uyarı bandı)
 *  - Kurucu süreyi uzattığında kilit ekranı şifre yeniden girmeden otomatik açılır.
 */
export function subscribeFirmAccess(
  code: string,
  callbacks: {
    onBlocked?: (message: string) => void;
    onLicenseChange?: (license: FirmLicenseState | null) => void;
  },
): () => void {
  const ref = doc(db, FIRM_REGISTRY_COLL, code);
  let stopped = false;
  let syncing = false;
  let lastSync = -Infinity;
  let serverNow = 0;
  let localNow = Date.now();
  let lastTick = performance.now();
  let elapsed = 0;
  let expiryTimer: ReturnType<typeof setTimeout> | undefined;

  function refresh() {
    const tick = performance.now();
    const wall = Date.now();
    elapsed += Math.max(0, tick - lastTick, wall - localNow);
    lastTick = tick;
    localNow = wall;
    const now = serverNow ? serverNow + elapsed : wall;
    callbacks.onLicenseChange?.(readCachedFirmLicense(code, now));
    if (tick - lastSync >= 6 * 3600000 || elapsed >= 6 * 3600000) void verify();
  }

  async function verify() {
    if (syncing || stopped || !navigator.onLine) return;
    syncing = true;
    try {
      await updateDoc(ref, { licenseCheckedAt: serverTimestamp() });
      const snap = await getDocFromServer(ref);
      if (stopped || !snap.exists() || snap.metadata.hasPendingWrites) return;
      const data = snap.data();
      const status = normalizeFirmStatus(data.status);
      if (status !== 'active') {
        callbacks.onBlocked?.(FIRM_BLOCKED_MESSAGES[status]);
        return;
      }
      const verified = parseFirestoreDateMs(data.licenseCheckedAt);
      if (!verified) return;
      serverNow = verified;
      lastTick = lastSync = performance.now();
      localNow = Date.now();
      elapsed = 0;
      const expiry = effectiveExpiry(data, parseFirestoreDateMs);
      cacheFirmLicense(code, expiry, verified, data.licenseNote);
      clearTimeout(expiryTimer);
      if (expiry && expiry > verified && expiry - verified <= 86400000) {
        expiryTimer = setTimeout(refresh, expiry - verified + 10);
      }
      callbacks.onLicenseChange?.(evaluateFirmLicense(expiry, { nowMs: verified, licenseNote: data.licenseNote }));
    } catch (err) {
      logQuiet(err, 'firmRegistry.verify');
    } finally {
      syncing = false;
    }
  }

  callbacks.onLicenseChange?.(readCachedFirmLicense(code));
  let previous = '';
  let bootstrapAttempted = false;
  async function bootstrapMissingFirm() {
    if (bootstrapAttempted || stopped || !navigator.onLine) return;
    bootstrapAttempted = true;
    try {
      const current = auth.currentUser;
      const fallbackName = (current?.displayName || '').trim() || code;
      await recordFirmLogin(code, fallbackName);
      if (!stopped) void verify();
    } catch (err) {
      logQuiet(err, 'firmRegistry.bootstrapMissingFirm');
    }
  }
  const unsub = onSnapshot(ref, { includeMetadataChanges: true }, snap => {
    if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
    if (!snap.exists()) {
      callbacks.onLicenseChange?.(null);
      void bootstrapMissingFirm();
      return;
    }
    const data = snap.data();
    const status = normalizeFirmStatus(data.status);
    if (status !== 'active') {
      callbacks.onBlocked?.(FIRM_BLOCKED_MESSAGES[status]);
      return;
    }
    const signature = JSON.stringify([effectiveExpiry(data, parseFirestoreDateMs), data.licenseUpdatedAt]);
    if (previous !== signature) {
      previous = signature;
      void verify();
    }
  }, err => logQuiet(err, 'firmRegistry.subscribeFirmAccess'));
  const timer = setInterval(refresh, 60000);
  window.addEventListener('online', verify);
  window.addEventListener('focus', refresh);
  return () => {
    stopped = true;
    clearInterval(timer);
    clearTimeout(expiryTimer);
    window.removeEventListener('online', verify);
    window.removeEventListener('focus', refresh);
    unsub();
  };
}
