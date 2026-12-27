/**
 * Kurucu Paneli > Lisans Yenileme Talepleri bölümü.
 * Firmaların kilit ekranından veya son 30 gün uyarı bandından gönderdiği talepleri listeler;
 * tek tıkla +1 yıl uzatıp onaylama, özel tarih belirleme veya not ile kapatma işlemlerini sunar.
 */
import React, { useState } from 'react';
import { Calendar, Check, CheckCircle2, Clock, Loader2, X } from 'lucide-react';
import { logError } from '../utils/errorLogger';
import {
  FirmRecord,
  approveRenewalRequestAndExtend,
  dismissRenewalRequest,
} from './founderAuth';
import {
  LicenseRequestRecord,
  addOneYearEndOfDay,
  formatLicenseDate,
  fromDateInputValue,
  toDateInputValue,
} from './licenseService';

interface RenewalRequestsSectionProps {
  requests: LicenseRequestRecord[];
  firms: FirmRecord[];
  isLight: boolean;
  onUpdated: (notice: string) => Promise<void>;
  onError: (message: string) => void;
}

type ActionMode = { firmCode: string; kind: 'custom' | 'dismiss'; dateStr: string; note: string };

const toErr = (err: unknown) => (err instanceof Error ? err : new Error(String(err)));

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${d.toLocaleDateString('tr-TR')} ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}`;
}

export const RenewalRequestsSection: React.FC<RenewalRequestsSectionProps> = ({
  requests,
  firms,
  isLight,
  onUpdated,
  onError,
}) => {
  const [filter, setFilter] = useState<'pending' | 'all'>('pending');
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<ActionMode | null>(null);

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const visible = filter === 'pending' ? requests.filter((r) => r.status === 'pending') : requests;

  if (requests.length === 0) return null;

  const card = isLight ? 'bg-white border border-slate-200' : 'bg-white/5 border border-white/10';
  const divider = isLight ? 'border-slate-200' : 'border-white/10';
  const text = isLight ? 'text-slate-900' : 'text-white';
  const sub = isLight ? 'text-slate-500' : 'text-white/60';
  const input = `w-full px-3 py-2 rounded-xl text-xs outline-none transition ${
    isLight
      ? 'bg-slate-50 border border-slate-300 focus:border-teal-600 text-slate-900'
      : 'bg-black/30 border border-white/15 focus:border-teal-500 text-white'
  }`;
  const btn = 'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0';
  const btnGhost = `${btn} ${
    isLight
      ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
      : 'bg-white/10 hover:bg-white/15 text-white/85'
  }`;

  const getFirmExpiry = (firmCode: string): number | null =>
    firms.find((f) => f.code === firmCode)?.licenseExpiresAtMs ?? null;

  const handleQuickApprove = async (req: LicenseRequestRecord) => {
    setBusyCode(req.firmCode);
    try {
      const nextDate = await approveRenewalRequestAndExtend(req, getFirmExpiry(req.firmCode));
      setActionMode(null);
      await onUpdated(`${req.firmName} lisansı ${formatLicenseDate(nextDate ? nextDate.getTime() : null)} tarihine uzatıldı.`);
    } catch (err) {
      logError(toErr(err), 'RenewalRequestsSection.quickApprove');
      onError(`Talep onaylanamadı: ${toErr(err).message}`);
    } finally {
      setBusyCode(null);
    }
  };

  const handleCustomApprove = async (req: LicenseRequestRecord) => {
    if (!actionMode || actionMode.firmCode !== req.firmCode) return;
    const targetDate = fromDateInputValue(actionMode.dateStr);
    if (!targetDate) {
      onError('Lütfen geçerli bir bitiş tarihi seçin.');
      return;
    }
    setBusyCode(req.firmCode);
    try {
      await approveRenewalRequestAndExtend(req, getFirmExpiry(req.firmCode), {
        customDate: targetDate,
        founderNote: actionMode.note,
      });
      setActionMode(null);
      await onUpdated(`${req.firmName} lisansı ${formatLicenseDate(targetDate.getTime())} tarihine ayarlandı.`);
    } catch (err) {
      logError(toErr(err), 'RenewalRequestsSection.customApprove');
      onError(`Talep onaylanamadı: ${toErr(err).message}`);
    } finally {
      setBusyCode(null);
    }
  };

  const handleDismiss = async (req: LicenseRequestRecord) => {
    if (!actionMode || actionMode.firmCode !== req.firmCode) return;
    setBusyCode(req.firmCode);
    try {
      await dismissRenewalRequest(req, actionMode.note);
      setActionMode(null);
      await onUpdated(`${req.firmName} yenileme talebi kapatıldı.`);
    } catch (err) {
      logError(toErr(err), 'RenewalRequestsSection.dismiss');
      onError(`Talep kapatılamadı: ${toErr(err).message}`);
    } finally {
      setBusyCode(null);
    }
  };

  return (
    <div className={`rounded-2xl p-4 ${card}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock size={16} className="text-amber-600 dark:text-amber-400 shrink-0" />
          <h4 className={`text-sm font-bold ${text}`}>
            Lisans Yenileme Talepleri
            {pendingCount > 0 && (
              <span className="ml-2 rounded-full bg-red-600 px-2 py-1 text-xs font-bold text-white tabular-nums">
                ({pendingCount} bekliyor)
              </span>
            )}
          </h4>
        </div>

        <div className={`inline-flex items-center gap-1 p-1 rounded-lg ${isLight ? 'bg-slate-100' : 'bg-white/5'}`}>
          <button
            type="button"
            onClick={() => setFilter('pending')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              filter === 'pending'
                ? isLight ? 'bg-white text-slate-900 shadow-xs' : 'bg-white/15 text-white'
                : sub
            }`}
          >
            Bekleyenler ({pendingCount})
          </button>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
              filter === 'all'
                ? isLight ? 'bg-white text-slate-900 shadow-xs' : 'bg-white/15 text-white'
                : sub
            }`}
          >
            Tümü ({requests.length})
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className={`mt-3 pt-3 border-t ${divider} text-xs ${sub}`}>
          Bekleyen lisans yenileme talebi yok.
        </div>
      ) : (
        <div className={`mt-3 divide-y ${isLight ? 'divide-slate-200' : 'divide-white/10'}`}>
          {visible.map((req) => {
            const currentExpiry = getFirmExpiry(req.firmCode);
            const busy = busyCode === req.firmCode;
            const isEditing = actionMode?.firmCode === req.firmCode;
            const statusText =
              req.status === 'pending'
                ? 'Bekliyor'
                : req.status === 'approved'
                  ? 'Onaylandı'
                  : 'Kapatıldı';
            const statusCls =
              req.status === 'pending'
                ? 'text-amber-600 dark:text-amber-400'
                : req.status === 'approved'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : sub;

            return (
              <div key={req.firmCode} className="py-3 first:pt-2 last:pb-0">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                      <span className={`text-sm font-bold ${text}`}>{req.firmName}</span>
                      <span aria-hidden="true" className={sub}>·</span>
                      <span className={`font-mono ${sub}`}>{req.firmCode}</span>
                      <span aria-hidden="true" className={sub}>·</span>
                      <span className={`font-semibold ${statusCls}`}>{statusText}</span>
                      <span aria-hidden="true" className={sub}>·</span>
                      <span className={sub}>Mevcut bitiş: {formatLicenseDate(currentExpiry)}</span>
                    </div>

                    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs ${sub} tabular-nums`}>
                      <span className={text}>{req.contactName}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-mono ${text}`}>{req.contactInfo}</span>
                      <span aria-hidden="true">·</span>
                      <span>Talep: {formatDateTime(req.requestedAt)}</span>
                    </div>

                    {req.message && (
                      <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-700' : 'text-white/80'}`}>
                        “{req.message}”
                      </p>
                    )}

                    {req.founderNote && req.status !== 'pending' && (
                      <p className={`text-[11px] ${sub}`}>
                        Kurucu notu: {req.founderNote} {req.resolvedAt ? `· ${formatDateTime(req.resolvedAt)}` : ''}
                      </p>
                    )}
                  </div>

                  {req.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleQuickApprove(req)}
                        className={`${btn} bg-teal-600 hover:bg-teal-700 text-white`}
                      >
                        {busy ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                        +1 Yıl Uzat & Onayla
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setActionMode(
                            isEditing && actionMode.kind === 'custom'
                              ? null
                              : {
                                  firmCode: req.firmCode,
                                  kind: 'custom',
                                  dateStr: toDateInputValue(addOneYearEndOfDay(currentExpiry).getTime()),
                                  note: '',
                                },
                          )
                        }
                        className={btnGhost}
                      >
                        <Calendar size={13} /> Özel Tarih
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setActionMode(
                            isEditing && actionMode.kind === 'dismiss'
                              ? null
                              : {
                                  firmCode: req.firmCode,
                                  kind: 'dismiss',
                                  dateStr: '',
                                  note: '',
                                },
                          )
                        }
                        className={`${btn} bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20`}
                      >
                        <X size={13} /> Kapat
                      </button>
                    </div>
                  )}
                </div>

                {isEditing && actionMode && (
                  <div className={`mt-3 pt-3 border-t ${divider} flex flex-col sm:flex-row items-stretch sm:items-end gap-2`}>
                    {actionMode.kind === 'custom' && (
                      <div className="sm:w-44 shrink-0">
                        <label className={`block text-[11px] font-medium mb-1 ${sub}`}>Yeni Bitiş Tarihi</label>
                        <input
                          type="date"
                          value={actionMode.dateStr}
                          onChange={(e) => setActionMode({ ...actionMode, dateStr: e.target.value })}
                          className={input}
                        />
                      </div>
                    )}
                    <div className="flex-1">
                      <label className={`block text-[11px] font-medium mb-1 ${sub}`}>
                        {actionMode.kind === 'custom' ? 'Kurucu Notu (İsteğe Bağlı)' : 'Kapatma Notu (Kullanıcıya görünür, isteğe bağlı)'}
                      </label>
                      <input
                        type="text"
                        maxLength={300}
                        value={actionMode.note}
                        onChange={(e) => setActionMode({ ...actionMode, note: e.target.value })}
                        placeholder={actionMode.kind === 'custom' ? 'Örn. 2027 yıllık yenileme' : 'Örn. Ödeme dekontunu iletmeniz bekleniyor'}
                        className={input}
                      />
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button type="button" onClick={() => setActionMode(null)} className={btnGhost}>
                        Vazgeç
                      </button>
                      {actionMode.kind === 'custom' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCustomApprove(req)}
                          className={`${btn} bg-teal-600 hover:bg-teal-700 text-white`}
                        >
                          {busy ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
                          Kaydet & Onayla
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleDismiss(req)}
                          className={`${btn} bg-red-600 hover:bg-red-700 text-white`}
                        >
                          {busy ? <Loader2 size={13} className="animate-spin" /> : <X size={13} />}
                          Talebi Kapat
                        </button>
                      )}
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
