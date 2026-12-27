import rulesTemplate from '../../firestore.rules?raw';
import { effectiveExpiry, LEGACY_END } from './licensePolicy';
/**
 * Sistem kurucusu (yazılım sahibi) hesabı, firma yönetimi ve lisans kontrolü.
 *
 * Kurucu, Firebase'de ayrı bir hesapla (kurucu.panel@storm.com) oturum açar. Bu oturum ayrı bir
 * Firebase uygulama örneğinde tutulur: firmaların oturumunu hiç etkilemez. Firestore kuralları
 * yalnızca bu hesabın kimliğine (UID) firmaları listeleme, dondurma, lisans uzatma, yenileme
 * taleplerini yönetme ve silme izni verir.
 *
 * Firma e-postaları "kod@storm.com" biçimindedir ve kodda nokta olamaz; kurucu e-postası
 * bu yüzden hiçbir firma koduyla çakışmaz.
 */
import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import {
  Auth,
  createUserWithEmailAndPassword,
  getAuth,
  inMemoryPersistence,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  Firestore, arrayUnion, onSnapshot, runTransaction,
  Timestamp,
  collection,
  doc,
  getDocs,
  initializeFirestore,
  setDoc,
  updateDoc,
  writeBatch,
  limit,
  query,
} from 'firebase/firestore';
import { FIRESTORE_DATABASE_ID, TENANT_COLLECTIONS, firebaseConfig } from '../firebase';
import { getTenantEmail, validateTenantCode, MIN_PASSWORD_LENGTH } from '../utils/tenantAuth';
import { logError } from '../utils/errorLogger';
import { FIRM_REGISTRY_COLL, FirmStatus, normalizeFirmStatus } from './firmRegistry';
import { SealedPassword, sealPassword } from './passwordVault';
import {
  LICENSE_REQUESTS_COLL,
  LicenseRequestRecord,
  addOneYearEndOfDay,
  normalizeLicenseRequest,
  parseFirestoreDateMs,
} from './licenseService';

export const FOUNDER_EMAIL = 'kurucu.panel@storm.com';
export const MIN_FOUNDER_PASSWORD_LENGTH = 8;

const FOUNDER_APP = 'storm-kurucu';
const CREATOR_APP = 'storm-kurucu-firma-olustur';

function getOrInitApp(name: string): FirebaseApp {
  return getApps().find((a) => a.name === name) || initializeApp(firebaseConfig, name);
}

let founderAuthInstance: Auth | null = null;
let founderDbInstance: Firestore | null = null;

export function founderAuth(): Auth {
  if (!founderAuthInstance) founderAuthInstance = getAuth(getOrInitApp(FOUNDER_APP));
  return founderAuthInstance;
}

function founderDb(): Firestore {
  // Önbellek yok: kurucu her zaman sunucudaki güncel listeyi görür
  if (!founderDbInstance) founderDbInstance = initializeFirestore(getOrInitApp(FOUNDER_APP), {}, FIRESTORE_DATABASE_ID);
  return founderDbInstance;
}

const toErr = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

function describeFounderError(err: any): string {
  const code = String(err?.code || '');
  if (/wrong-password|invalid-credential|invalid-login|user-not-found/.test(code)) return 'Kurucu şifresi hatalı ya da kurucu hesabı henüz oluşturulmamış.';
  if (/email-already-in-use/.test(code)) return 'Kurucu hesabı zaten oluşturulmuş. Şifrenizle giriş yapın.';
  if (/too-many-requests/.test(code)) return 'Çok fazla hatalı deneme. Biraz bekleyip tekrar deneyin.';
  if (/network/.test(code)) return 'İnternet bağlantısı yok.';
  if (/permission|insufficient/i.test(code + String(err?.message || ''))) return 'İzin yok: Firebase kuralları henüz yüklenmemiş ya da kurucu kimliği kurallarla eşleşmiyor.';
  return err?.message || String(err);
}

export function isPermissionDenied(err: unknown): boolean {
  return /permission|insufficient/i.test(String((err as any)?.code || '') + String((err as any)?.message || ''));
}

/** Kurucu oturumu açık mı (sayfa yenilense de hatırlanır) */
export function watchFounder(callback: (user: User | null) => void): () => void {
  try {
    return onAuthStateChanged(founderAuth(), callback);
  } catch (err) {
    logError(toErr(err), 'founderAuth.watch');
    callback(null);
    return () => undefined;
  }
}

export async function signInFounder(password: string): Promise<{ ok: true; user: User } | { ok: false; message: string }> {
  try {
    const cred = await signInWithEmailAndPassword(founderAuth(), FOUNDER_EMAIL, password);
    return { ok: true, user: cred.user };
  } catch (err) {
    logError(toErr(err), 'founderAuth.signIn');
    return { ok: false, message: describeFounderError(err) };
  }
}

export async function createFounderAccount(password: string): Promise<{ ok: true; user: User } | { ok: false; message: string }> {
  if ((password || '').length < MIN_FOUNDER_PASSWORD_LENGTH) return { ok: false, message: `Kurucu şifresi en az ${MIN_FOUNDER_PASSWORD_LENGTH} karakter olmalıdır.` };
  try {
    const cred = await createUserWithEmailAndPassword(founderAuth(), FOUNDER_EMAIL, password);
    await updateProfile(cred.user, { displayName: 'Sistem Kurucusu' });
    return { ok: true, user: cred.user };
  } catch (err) {
    logError(toErr(err), 'founderAuth.create');
    return { ok: false, message: describeFounderError(err) };
  }
}

export async function signOutFounder(): Promise<void> {
  try {
    await signOut(founderAuth());
  } catch (err) {
    logError(toErr(err), 'founderAuth.signOut');
  }
}

// ---------------- Firmalar ----------------

export interface FirmRecord {
  code: string;
  name: string;
  status: FirmStatus;
  createdAt?: string;
  lastLoginAt?: string;
  lastDevice?: string;
  appVersion?: string;
  statusChangedAt?: string;
  sealedPassword?: SealedPassword;
  licenseExpiresAtMs: number | null;
  legacy: boolean;
  history: string[];
  licenseUpdatedAt?: string;
  licenseNote?: string;
}

export async function listFirms(): Promise<FirmRecord[]> {
  const snap = await getDocs(collection(founderDb(), FIRM_REGISTRY_COLL));
  const list: FirmRecord[] = [];
  snap.forEach((d) => {
    const data = d.data() as Record<string, any>;
    list.push({
      code: d.id,
      name: typeof data.name === 'string' && data.name ? data.name : d.id,
      status: normalizeFirmStatus(data.status),
      createdAt: data.createdAt,
      lastLoginAt: data.lastLoginAt,
      lastDevice: data.lastDevice,
      appVersion: data.appVersion,
      statusChangedAt: data.statusChangedAt,
      sealedPassword: data.sealedPassword && typeof data.sealedPassword.data === 'string' ? data.sealedPassword : undefined,
      licenseExpiresAtMs: effectiveExpiry(data, parseFirestoreDateMs),
      legacy: !('licenseExpiresAt' in data),
      history: Array.isArray(data.licenseHistory) ? data.licenseHistory.filter((x: unknown) => typeof x === 'string').reverse() : [],
      licenseUpdatedAt: typeof data.licenseUpdatedAt === 'string' ? data.licenseUpdatedAt : undefined,
      licenseNote: typeof data.licenseNote === 'string' ? data.licenseNote : undefined,
    });
  });
  // Silinenler sona, diğerleri son girişe göre
  return list.sort((a, b) => {
    if ((a.status === 'deleted') !== (b.status === 'deleted')) return a.status === 'deleted' ? 1 : -1;
    return String(b.lastLoginAt || b.createdAt || '').localeCompare(String(a.lastLoginAt || a.createdAt || ''));
  });
}

export async function setFirmStatus(code: string, status: Exclude<FirmStatus, 'deleted'>): Promise<void> {
  await updateDoc(doc(founderDb(), FIRM_REGISTRY_COLL, code), { status, statusChangedAt: new Date().toISOString() });
}


function historyLine(date: Date | null, action: string) {
  const format = (value: Date) => value.toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
  return new Date().toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) +
    ' · ' + action + ' → ' + (date ? format(date) : 'Süresiz');
}

async function changeLicense(code: string, action: string, date?: Date | null, note?: string, req?: LicenseRequestRecord) {
  const db = founderDb();
  const ref = doc(db, FIRM_REGISTRY_COLL, code);
  const request = doc(db, LICENSE_REQUESTS_COLL, code);
  return runTransaction(db, async tx => {
    const data = (await tx.get(ref)).data();
    if (!data || normalizeFirmStatus(data.status) !== 'active') throw new Error('Firma aktif değil.');
    if (req) {
      const current = (await tx.get(request)).data();
      if (current?.status !== 'pending' || current.requestedAt !== req.requestedAt)
        throw new Error('Talep değişti. Listeyi yenileyin.');
    }
    const expiry = date === undefined ? addOneYearEndOfDay(effectiveExpiry(data, parseFirestoreDateMs)) : date;
    const now = new Date().toISOString();
    tx.update(ref, {
      licenseExpiresAt: expiry ? Timestamp.fromDate(expiry) : null,
      licenseUpdatedAt: now,
      licenseHistory: arrayUnion(historyLine(expiry, action)),
      ...(note !== undefined ? { licenseNote: note.trim().slice(0, 200) } : {}),
    });
    if (req) tx.update(request, { status: 'approved', resolvedAt: now, founderNote: note?.trim().slice(0, 300) || '' });
    return expiry;
  });
}

export async function setFirmLicenseExpiry(code: string, date: Date | null, note?: string) {
  await changeLicense(code, 'Özel süre', date, note);
}

export async function extendFirmLicenseOneYear(firm: FirmRecord, note?: string): Promise<Date> {
  return (await changeLicense(firm.code, '+1 yıl', undefined, note))!;
}

export async function assignDefaultOneYearToExistingFirms(firms: FirmRecord[]) {
  const db = founderDb();
  const targets = firms.filter(f => f.status === 'active' && f.legacy);
  let total = 0;
  for (let i = 0; i < targets.length; i += 100) {
    const refs = targets.slice(i, i + 100).map(f => doc(db, FIRM_REGISTRY_COLL, f.code));
    total += await runTransaction(db, async tx => {
      const snapshots = await Promise.all(refs.map(ref => tx.get(ref)));
      let count = 0;
      for (const snap of snapshots) {
        const data = snap.data();
        if (!data || normalizeFirmStatus(data.status) !== 'active' || 'licenseExpiresAt' in data) continue;
        tx.update(snap.ref, {
          licenseExpiresAt: Timestamp.fromMillis(LEGACY_END),
          licenseUpdatedAt: new Date().toISOString(),
          licenseHistory: arrayUnion(historyLine(new Date(LEGACY_END), 'İlk yıllık lisans')),
        });
        count++;
      }
      return count;
    });
  }
  return total;
}

export function watchRequests(change: (requests: LicenseRequestRecord[]) => void, fail: () => void) {
  return onSnapshot(collection(founderDb(), LICENSE_REQUESTS_COLL), snap => {
    change(snap.docs.map(d => normalizeLicenseRequest(d.id, d.data()))
      .sort((a,b) => b.requestedAt.localeCompare(a.requestedAt)));
  }, err => {
    logError(err, 'founderAuth.watchRequests');
    fail();
  });
}

export function approveRenewalRequestAndExtend(
  req: LicenseRequestRecord, _current: number | null,
  options?: { customDate?: Date | null; founderNote?: string },
) {
  return changeLicense(req.firmCode, 'Yenileme onayı', options?.customDate, options?.founderNote, req);
}

export async function dismissRenewalRequest(req: LicenseRequestRecord, note?: string) {
  const db = founderDb();
  const ref = doc(db, LICENSE_REQUESTS_COLL, req.firmCode);
  await runTransaction(db, async tx => {
    const current = (await tx.get(ref)).data();
    if (current?.status !== 'pending' || current.requestedAt !== req.requestedAt)
      throw new Error('Talep değişti. Listeyi yenileyin.');
    tx.update(ref, { status: 'dismissed', resolvedAt: new Date().toISOString(), founderNote: note?.trim().slice(0,300) || '' });
  });
}

/**
 * Firmanın bütün verisini siler ve kaydı "silindi" olarak işaretler (firma bir daha giremez).
 * Firebase'deki giriş hesabı tarayıcıdan silinemez; kod bu yüzden tekrar kullanılamaz.
 */
export async function deleteFirm(code: string, onProgress?: (deleted: number) => void): Promise<number> {
  const firestore = founderDb();
  let total = 0;
  for (const name of TENANT_COLLECTIONS) {
    // Parça parça: her turda en çok 400 belge okunup silinir
    for (;;) {
      const snap = await getDocs(query(collection(firestore, 'users', code, name), limit(400)));
      if (snap.empty) break;
      const batch = writeBatch(firestore);
      snap.forEach((d) => batch.delete(d.ref));
      await batch.commit();
      total += snap.size;
      onProgress?.(total);
      if (snap.size < 400) break;
    }
  }
  await setDoc(doc(firestore, FIRM_REGISTRY_COLL, code), {
    status: 'deleted',
    statusChangedAt: new Date().toISOString(),
    sealedPassword: null,
  }, { merge: true });
  return total;
}

/**
 * Panelden yeni firma kurar. Varsayılan olarak bugünden itibaren 1 yıllık lisans atanır.
 * Firma hesabı ayrı bir uygulama örneğinde açılır ve hemen kapatılır;
 * kurucu oturumu ve cihazdaki firma oturumu etkilenmez. Kayıt kurucu tarafından yazılır.
 */
export async function createFirmFromPanel(
  name: string,
  code: string,
  password: string,
  licenseExpiresDate?: Date | null,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const trimmedName = (name || '').trim();
  if (!trimmedName) return { ok: false, message: 'Firma adını yazın.' };
  const codeError = validateTenantCode(code);
  if (codeError) return { ok: false, message: codeError };
  if ((password || '').length < MIN_PASSWORD_LENGTH) return { ok: false, message: `Şifre en az ${MIN_PASSWORD_LENGTH} karakter olmalıdır.` };
  const creatorAuth = getAuth(getOrInitApp(CREATOR_APP));
  try {
    await setPersistence(creatorAuth, inMemoryPersistence);
    const cred = await createUserWithEmailAndPassword(creatorAuth, getTenantEmail(code), password);
    await updateProfile(cred.user, { displayName: trimmedName });
  } catch (err: any) {
    logError(toErr(err), 'founderAuth.createFirm');
    if (/email-already-in-use/.test(String(err?.code || ''))) return { ok: false, message: 'Bu firma kodu zaten kullanılıyor. Başka bir kod seçin.' };
    return { ok: false, message: describeFounderError(err) };
  } finally {
    try { await signOut(creatorAuth); } catch { /* oturum zaten kapalı */ }
  }
  try {
    const now = new Date().toISOString();
    const sealed = await sealPassword(password);
    const expiryDate = licenseExpiresDate === undefined ? addOneYearEndOfDay() : licenseExpiresDate;
    await setDoc(doc(founderDb(), FIRM_REGISTRY_COLL, code), {
      code,
      name: trimmedName.slice(0, 120),
      status: 'active',
      createdAt: now,
      createdBy: 'kurucu',
      licenseExpiresAt: expiryDate ? Timestamp.fromDate(expiryDate) : null,
      licenseUpdatedAt: now,
      licenseHistory: [historyLine(expiryDate, "Firma açılışı")],
      ...(sealed ? { sealedPassword: sealed } : {}),
    });
    return { ok: true };
  } catch (err) {
    logError(toErr(err), 'founderAuth.createFirmRecord');
    return { ok: false, message: `Firma hesabı açıldı ama kayıt yazılamadı: ${describeFounderError(err)}` };
  }
}

// ---------------- Firestore kuralları ----------------

/** Firebase Console > Firestore > Kurallar bölümüne yapıştırılacak metin */
export function buildFirestoreRules(founderUid: string): string {
  if (!/^[a-zA-Z0-9_-]+$/.test(founderUid)) throw new Error('Kurucu kimliği geçersiz.');
  return rulesTemplate.replace(/request.auth.uid == '[^']+'/, () => `request.auth.uid == '${founderUid}'`);
}
