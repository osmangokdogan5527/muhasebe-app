import { warningTone } from '../admin/licensePolicy';
/**
 * Lisans bitimine 30 gün ve daha az kaldığında çalışma alanı üstünde gösterilen
 * kompakt uyarı bandı ve kurucuya hızlı yenileme talebi modalı.
 */
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, Send, X } from 'lucide-react';
import {
  FirmLicenseState,
  LicenseRequestRecord,
  formatLicenseDate,
  submitLicenseRenewalRequest,
  subscribeMyLicenseRequest,
} from '../admin/licenseService';
import { logError } from '../utils/errorLogger';

interface LicenseExpiryBannerProps {
  firmCode: string;
  firmName: string;
  license: FirmLicenseState;
  isLight: boolean;
  showToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const LicenseExpiryBanner: React.FC<LicenseExpiryBannerProps> = ({
  firmCode,
  firmName,
  license,
  isLight,
  showToast,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [existingRequest, setExistingRequest] = useState<LicenseRequestRecord | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!firmCode || license.status !== 'expiring_soon') return;
    return subscribeMyLicenseRequest(firmCode, (req) => {
      setExistingRequest(req);
      if (req && !contactName && !contactInfo) {
        setContactName(req.contactName);
        setContactInfo(req.contactInfo);
        setMessage(req.message);
      }
    });
  }, [firmCode, license.status]);

  if (license.status !== 'expiring_soon' || license.daysRemaining === null) {
    return null;
  }

  const isPending = existingRequest?.status === 'pending';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await submitLicenseRenewalRequest({
        firmCode,
        firmName,
        contactName,
        contactInfo,
        message,
      });
      if ('message' in res) {
        setError(res.message);
        return;
      }
      setModalOpen(false);
      showToast?.('Lisans yenileme talebiniz kurucu paneline iletildi.', 'success');
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), 'LicenseExpiryBanner.submit');
      setError('Talep gönderilemedi. Lütfen tekrar deneyin.');
    } finally {
      setSubmitting(false);
    }
  };

  const tone = warningTone(license.daysRemaining);
  const bannerCls = tone === 'red' ? 'bg-red-100 border border-red-400 text-red-950'
    : tone === 'orange' ? 'bg-orange-100 border border-orange-400 text-orange-950'
    : isLight
    ? 'bg-amber-50 border border-amber-200 text-amber-950'
    : 'bg-amber-500/10 border border-amber-500/30 text-amber-100';
  const modalSurface = isLight
    ? 'bg-white border border-slate-200 text-slate-900'
    : 'bg-slate-900 border border-slate-800 text-slate-100';
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  const inputCls = `w-full px-3.5 py-2.5 rounded-xl text-sm outline-none transition ${
    isLight
      ? 'bg-slate-50 border border-slate-300 text-slate-900 focus:border-teal-600 focus:bg-white'
      : 'bg-slate-950 border border-slate-700 text-slate-100 focus:border-teal-500'
  }`;

  return (
    <>
      <div className={`mb-4 max-w-7xl mx-auto rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${bannerCls}`}>
        <div className="flex items-center gap-2.5 min-w-0 text-xs sm:text-sm">
          <Clock size={16} className="text-current shrink-0" />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
            <span className="font-semibold">
              Lisans bitimine {license.daysRemaining} gün kaldı
            </span>
            <span aria-hidden="true" className="opacity-50">·</span>
            <span className="opacity-80">Bitiş: {formatLicenseDate(license.expiresAtMs)}</span>
            {isPending && (
              <>
                <span aria-hidden="true" className="opacity-50">·</span>
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 size={13} /> Talep iletildi
                </span>
              </>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => { setError(null); setModalOpen(true); }}
          className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-700 text-white transition cursor-pointer whitespace-nowrap shrink-0"
        >
          {isPending ? 'Talebi Güncelle' : 'Süre Uzatma Talebi Gönder'}
        </button>
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <div
            className={`w-full max-w-lg rounded-2xl p-6 ${modalSurface}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold">Lisans Süre Uzatma Talebi</h2>
                <p className={`mt-1 text-xs ${muted} tabular-nums`}>
                  {firmName} · Mevcut bitiş: {formatLicenseDate(license.expiresAtMs)} ({license.daysRemaining} gün kaldı)
                </p>
              </div>
              <button
                type="button"
                onClick={() => !submitting && setModalOpen(false)}
                className={`p-1.5 rounded-lg transition cursor-pointer ${muted} hover:opacity-100`}
                aria-label="Kapat"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
              {error && (
                <div className="flex items-start gap-2 p-3 rounded-xl text-xs font-medium bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400">
                  <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="banner-contact-name" className={`block text-xs font-medium mb-1 ${muted}`}>
                    Yetkili Ad Soyad
                  </label>
                  <input
                    id="banner-contact-name"
                    type="text"
                    required
                    maxLength={100}
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Örn. Ahmet Yılmaz"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="banner-contact-info" className={`block text-xs font-medium mb-1 ${muted}`}>
                    Telefon veya E-posta
                  </label>
                  <input
                    id="banner-contact-info"
                    type="text"
                    required
                    maxLength={120}
                    value={contactInfo}
                    onChange={(e) => setContactInfo(e.target.value)}
                    placeholder="05XX XXX XX XX"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="banner-contact-msg" className={`block text-xs font-medium mb-1 ${muted}`}>
                  Not (İsteğe Bağlı)
                </label>
                <textarea
                  id="banner-contact-msg"
                  rows={3}
                  maxLength={500}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Kurucuya iletmek istediğiniz notu yazabilirsiniz..."
                  className={inputCls}
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setModalOpen(false)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    isLight ? 'bg-slate-100 hover:bg-slate-200 text-slate-700' : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                  }`}
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                  {submitting ? 'Gönderiliyor…' : 'Talebi Gönder'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
