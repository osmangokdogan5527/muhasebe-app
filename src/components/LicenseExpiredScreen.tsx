/**
 * Lisans süresi dolduğunda firmanın çalışma alanını kilitleyen ve
 * doğrudan Kurucu Paneline düşen yenileme talebi formunu sunan tam ekran görünüm.
 */
import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2, Lock, LogOut, Send } from 'lucide-react';
import {
  FirmLicenseState,
  LicenseRequestRecord,
  formatLicenseDate,
  submitLicenseRenewalRequest,
  subscribeMyLicenseRequest,
} from '../admin/licenseService';
import { logError } from '../utils/errorLogger';

interface LicenseExpiredScreenProps {
  firmCode: string;
  firmName: string;
  license: FirmLicenseState;
  isLight: boolean;
  onSignOut: () => void;
}

function formatRequestTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('tr-TR')} ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
}

export const LicenseExpiredScreen: React.FC<LicenseExpiredScreenProps> = ({
  firmCode,
  firmName,
  license,
  isLight,
  onSignOut,
}) => {
  const [existingRequest, setExistingRequest] = useState<LicenseRequestRecord | null>(null);
  const [editing, setEditing] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  useEffect(() => {
    if (!firmCode) return;
    return subscribeMyLicenseRequest(firmCode, (req) => {
      setExistingRequest(req);
      if (req && !contactName && !contactInfo) {
        setContactName(req.contactName);
        setContactInfo(req.contactInfo);
        setMessage(req.message);
      }
    });
  }, [firmCode]);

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
      setEditing(false);
      setJustSubmitted(true);
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), 'LicenseExpiredScreen.submit');
      setError('Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.');
    } finally {
      setSubmitting(false);
    }
  };

  const pageBg = isLight ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-slate-100';
  const surface = isLight
    ? 'bg-white border border-slate-200'
    : 'bg-slate-900 border border-slate-800';
  const muted = isLight ? 'text-slate-500' : 'text-slate-400';
  const divider = isLight ? 'border-slate-200' : 'border-slate-800';
  const inputCls = `w-full px-3.5 py-2.5 rounded-xl text-sm outline-none transition ${
    isLight
      ? 'bg-slate-50 border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white'
      : 'bg-slate-950 border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:border-teal-500'
  }`;

  const isPending = existingRequest?.status === 'pending' && !editing;

  return (
    <div className={`min-h-screen w-full flex items-center justify-center p-4 sm:p-8 ${pageBg}`}>
      <div className={`w-full max-w-xl rounded-2xl p-6 sm:p-8 ${surface}`}>
        {/* Başlık */}
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-red-500/10 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <Lock size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold tracking-tight">
              {license.clockTampered ? 'Cihaz Saati Doğrulanamadı' : 'Lisans Süresi Doldu'}
            </h1>
            <p className={`mt-1 text-sm leading-relaxed ${muted}`}>
              {license.clockTampered
                ? 'Cihazınızın tarih veya saat ayarı son çevrimiçi oturumdan daha geri görünüyor. Tarih/saati düzeltip internete bağlanarak devam edebilir veya yenileme talebi gönderebilirsiniz.'
                : 'Firmanızın yıllık kullanım süresi sona erdi. Muhasebe verileriniz güvende tutuluyor; erişimi açmak için kurucuya yenileme talebi gönderebilirsiniz.'}
            </p>
          </div>
        </div>

        {/* Firma & Lisans Metadata (kutusuz, sade satır içi metin) */}
        <div className={`mt-5 pt-4 border-t ${divider} flex flex-wrap items-center gap-x-3 gap-y-1 text-xs ${muted} tabular-nums`}>
          <span className={isLight ? 'font-semibold text-slate-800' : 'font-semibold text-slate-200'}>{firmName}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{firmCode}</span>
          <span aria-hidden="true">·</span>
          <span>Bitiş: {formatLicenseDate(license.expiresAtMs)}</span>
        </div>

        {/* Kurucu notu (önceki talep kapatıldıysa) */}
        {existingRequest?.status === 'dismissed' && existingRequest.founderNote && !isPending && (
          <div className={`mt-5 p-3.5 rounded-xl border text-xs leading-relaxed ${
            isLight ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-amber-500/10 border-amber-500/25 text-amber-200'
          }`}>
            <span className="font-semibold">Kurucu notu: </span>
            {existingRequest.founderNote}
          </div>
        )}

        {/* Gönderilmiş bekleyen talep durumu */}
        {isPending ? (
          <div className={`mt-6 pt-6 border-t ${divider} space-y-4`}>
            <div className="flex items-start gap-3">
              <CheckCircle2 size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-sm">
                <p className="font-semibold">
                  {justSubmitted ? 'Yenileme talebiniz kurucu paneline iletildi.' : 'Bekleyen yenileme talebiniz bulunuyor.'}
                </p>
                <p className={`mt-1 text-xs leading-relaxed ${muted}`}>
                  Kurucu lisans sürenizi uzattığında bu ekran otomatik olarak açılacaktır; tekrar şifre girmeniz gerekmez.
                </p>
              </div>
            </div>

            <div className={`pt-4 border-t ${divider} space-y-1.5 text-xs ${muted} tabular-nums`}>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                <span>Durum: <strong className="text-amber-600 dark:text-amber-400">İnceleniyor</strong></span>
                <span aria-hidden="true">·</span>
                <span>Gönderim: {formatRequestTime(existingRequest.requestedAt)}</span>
              </div>
              <div>
                İletişim: <span className={isLight ? 'text-slate-800' : 'text-slate-200'}>{existingRequest.contactName} · {existingRequest.contactInfo}</span>
              </div>
              {existingRequest.message && (
                <div>
                  Not: <span className={isLight ? 'text-slate-800' : 'text-slate-200'}>{existingRequest.message}</span>
                </div>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setEditing(true)}
                className={`px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  isLight
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                }`}
              >
                Talep Bilgilerini Güncelle
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${muted} hover:text-red-500`}
              >
                <LogOut size={14} /> Farklı Firmayla Giriş Yap
              </button>
            </div>
          </div>
        ) : (
          /* Talep Gönderme Formu */
          <form onSubmit={handleSubmit} className={`mt-6 pt-6 border-t ${divider} space-y-4`}>
            <div>
              <h2 className="text-sm font-semibold">Kurucuya Yenileme Talebi Gönder</h2>
              <p className={`mt-0.5 text-xs ${muted}`}>
                İletişim bilginizi bırakın; talebiniz doğrudan kurucunun yönetim paneline düşer.
              </p>
            </div>

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl text-xs font-medium bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="license-contact-name" className={`block text-xs font-medium mb-1.5 ${muted}`}>
                  Yetkili Ad Soyad
                </label>
                <input
                  id="license-contact-name"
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
                <label htmlFor="license-contact-info" className={`block text-xs font-medium mb-1.5 ${muted}`}>
                  Telefon veya E-posta
                </label>
                <input
                  id="license-contact-info"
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
              <label htmlFor="license-contact-msg" className={`block text-xs font-medium mb-1.5 ${muted}`}>
                Not (İsteğe Bağlı)
              </label>
              <textarea
                id="license-contact-msg"
                rows={3}
                maxLength={500}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="1 yıllık lisans uzatma talebi veya ödeme bilginizi yazabilirsiniz..."
                className={inputCls}
              />
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                {editing && (
                  <button
                    type="button"
                    onClick={() => { setEditing(false); setError(null); }}
                    className={`px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${muted}`}
                  >
                    Vazgeç
                  </button>
                )}
                <button
                  type="button"
                  onClick={onSignOut}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${muted} hover:text-red-500`}
                >
                  <LogOut size={14} /> Çıkış Yap
                </button>
              </div>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                {submitting ? 'Gönderiliyor…' : 'Yenileme Talebi Gönder'}
              </button>
            </div>
          </form>
        )}

        <div className={`mt-6 pt-4 border-t ${divider} flex items-center gap-2 text-[11px] ${muted}`}>
          <Clock size={13} className="shrink-0" />
          <span>Kurucu süreyi uzattığında erişiminiz otomatik olarak açılır.</span>
        </div>
      </div>
    </div>
  );
};
