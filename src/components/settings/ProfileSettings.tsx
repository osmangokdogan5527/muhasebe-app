import React, { useState } from 'react';
import { User, ShieldCheck, Download, Upload, FolderOpen, RotateCcw, Shield, CalendarCheck } from 'lucide-react';
import { FirmLicenseState, formatLicenseDate } from '../../admin/licenseService';
import { warningTone } from '../../admin/licensePolicy';

export interface ProfileSettingsProps {
  profileName: string;
  setProfileName: (name: string) => void;
  profilePhoto: string;
  setProfilePhoto: (photo: string) => void;
  profilePassword: string;
  setProfilePassword: (password: string) => void;
  settingsPasswordSuccess: string | null;
  settingsPasswordError: string | null;
  handleProfileUpdate: (currentPassword?: string) => void;
  handleManualBackup: () => void;
  handleRestoreBackup: () => void;
  isBackupLoading: boolean;
  toggleAutoBackup: () => void;
  autoBackupEnabled: boolean;
  handleOpenBackupFolder: () => void;
  backupMessage: { text: string; type: 'success' | 'error' } | null;
  setResetModalOpen: (open: boolean) => void;
  onOpenBackupWizard?: () => void;
  firmLicense?: FirmLicenseState | null;
  firmCode?: string;
}

export const ProfileSettings: React.FC<ProfileSettingsProps> = ({
  profileName,
  setProfileName,
  profilePhoto,
  setProfilePhoto,
  profilePassword,
  setProfilePassword,
  settingsPasswordSuccess,
  settingsPasswordError,
  handleProfileUpdate,
  handleManualBackup,
  handleRestoreBackup,
  isBackupLoading,
  toggleAutoBackup,
  autoBackupEnabled,
  handleOpenBackupFolder,
  backupMessage,
  setResetModalOpen,
  onOpenBackupWizard,
  firmLicense,
  firmCode,
}) => {
  const [currentPassword, setCurrentPassword] = useState('');

  const licenseBadge = (() => {
    if (!firmLicense) {
      return {
        label: 'Doğrulanıyor',
        toneCls: 'text-white/70 bg-white/10 border-white/15',
        iconCls: 'bg-white/10 text-white/70',
      };
    }
    if (firmLicense.status === 'unlimited') {
      return {
        label: 'Süresiz Lisans',
        toneCls: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
        iconCls: 'bg-emerald-500/10 text-emerald-500',
      };
    }
    if (firmLicense.status === 'expired') {
      return {
        label: 'Süresi Doldu',
        toneCls: 'text-rose-400 bg-rose-500/10 border-rose-500/25',
        iconCls: 'bg-rose-500/10 text-rose-500',
      };
    }
    if (firmLicense.status === 'expiring_soon' && firmLicense.daysRemaining !== null) {
      const tone = warningTone(firmLicense.daysRemaining);
      if (tone === 'red') {
        return {
          label: `Son ${firmLicense.daysRemaining} gün`,
          toneCls: 'text-rose-400 bg-rose-500/10 border-rose-500/25',
          iconCls: 'bg-rose-500/10 text-rose-500',
        };
      }
      if (tone === 'orange') {
        return {
          label: `Son ${firmLicense.daysRemaining} gün`,
          toneCls: 'text-orange-400 bg-orange-500/10 border-orange-500/25',
          iconCls: 'bg-orange-500/10 text-orange-500',
        };
      }
      return {
        label: `Son ${firmLicense.daysRemaining} gün`,
        toneCls: 'text-amber-400 bg-amber-500/10 border-amber-500/25',
        iconCls: 'bg-amber-500/10 text-amber-500',
      };
    }
    return {
      label: 'Aktif',
      toneCls: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/25',
      iconCls: 'bg-emerald-500/10 text-emerald-500',
    };
  })();

  return (
<div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-fade-in">
            {/* Lisans Bilgisi */}
            <div className="bg-white/5 p-6 rounded-2xl border border-white/10 shadow-sm md:col-span-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${licenseBadge.iconCls}`}>
                    <CalendarCheck size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">Lisans Bilgisi</h3>
                    <p className="text-xs text-white/50 mt-0.5">Firmanızın yıllık kullanım süresi ve erişim durumu</p>
                  </div>
                </div>
                <span className={`px-3 py-1 rounded-lg border text-xs font-bold tabular-nums ${licenseBadge.toneCls}`}>
                  {licenseBadge.label}
                </span>
              </div>

              <div className="mt-4 pt-4 border-t border-white/10 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-white/80 tabular-nums">
                {firmLicense ? (
                  <>
                    <span>
                      <span className="text-white/50">Bitiş: </span>
                      <strong className="font-bold text-white">{formatLicenseDate(firmLicense.expiresAtMs)}</strong>
                    </span>
                    {firmLicense.status !== 'unlimited' && firmLicense.daysRemaining !== null && (
                      <>
                        <span aria-hidden="true" className="text-white/30">·</span>
                        <span>
                          <span className="text-white/50">Kalan süre: </span>
                          <strong className="font-bold text-white">{firmLicense.daysRemaining} gün</strong>
                        </span>
                      </>
                    )}
                  </>
                ) : (
                  <span className="text-white/60">Lisans bilgisi sunucudan doğrulanıyor…</span>
                )}
                {firmCode && (
                  <>
                    <span aria-hidden="true" className="text-white/30">·</span>
                    <span>
                      <span className="text-white/50">Firma kodu: </span>
                      <strong className="font-semibold text-white/90">{firmCode}</strong>
                    </span>
                  </>
                )}
              </div>

              {firmLicense?.licenseNote && (
                <p className="mt-2.5 text-xs text-white/60">
                  <span className="text-white/40">Not: </span>
                  {firmLicense.licenseNote}
                </p>
              )}
            </div>

            {/* Card 5: Kullanıcı Profil Ayarları */}
            <div className="bg-white/5 p-6 rounded-2xl border border-white/10 shadow-sm flex flex-col justify-between md:col-span-2">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-teal-500/10 text-teal-600 flex items-center justify-center">
                    <User size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white uppercase tracking-wider">Profil Ayarları</h3>
                    <p className="text-xs text-white/50 mt-0.5">Uygulama üzerindeki profil isminizi, resminizi ve şifrenizi (6 haneli PIN) değiştirin</p>
                  </div>
                </div>
                
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider">Firma / Kullanıcı Adı</label>
                    <input
                      type="text"
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      placeholder="Adınızı girin..."
                      className="w-full bg-white/5 border border-white/10 focus:border-teal-500 rounded-xl px-4 py-2 text-sm text-white transition outline-none font-semibold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider">Profil Resmi (URL)</label>
                    <input
                      type="text"
                      value={profilePhoto}
                      onChange={(e) => setProfilePhoto(e.target.value)}
                      placeholder="https://... (Resim bağlantısı)"
                      className="w-full bg-white/5 border border-white/10 focus:border-teal-500 rounded-xl px-4 py-2 text-sm text-white transition outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider">Yeni Firma Şifresi</label>
                    <input
                      type="password"
                      value={profilePassword}
                      onChange={(e) => setProfilePassword(e.target.value)}
                      placeholder="Değiştirmek istemiyorsanız boş bırakın"
                      className="w-full bg-white/5 border border-white/10 focus:border-teal-500 rounded-xl px-4 py-2 text-sm text-white transition outline-none font-semibold"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-white/80 uppercase tracking-wider">Mevcut Şifre</label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      placeholder="Şifre değiştirirken gerekli"
                      className="w-full bg-white/5 border border-white/10 focus:border-teal-500 rounded-xl px-4 py-2 text-sm text-white transition outline-none font-semibold"
                    />
                  </div>
                </div>
                
                {settingsPasswordSuccess && (
                  <div className="mt-4 p-3 bg-teal-50 border border-teal-200 text-teal-700 rounded-lg text-xs font-bold">
                    {settingsPasswordSuccess}
                  </div>
                )}
                {settingsPasswordError && (
                  <div className="mt-4 p-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-bold">
                    {settingsPasswordError}
                  </div>
                )}
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex justify-end">
                <button
                  onClick={() => { handleProfileUpdate(currentPassword); setCurrentPassword(''); }}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition cursor-pointer shadow-md hover:shadow-lg active:scale-98"
                >
                  <span>Bilgileri Güncelle</span>
                </button>
              </div>
            </div>
            
            {/* Card: Veri Güvenliği ve Yedekleme Yönetimi */}
            <div className="bg-white/5 p-6 rounded-2xl border border-white/10 shadow-sm flex flex-col md:col-span-2">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white uppercase tracking-wider">Veri Güvenliği ve Yedekleme Yönetimi</h3>
                  <p className="text-xs text-white/50 mt-0.5">Veritabanı dosyalarınızı yedekleyin veya eski yedekten verilerinizi geri yükleyin</p>
                </div>
              </div>

              {onOpenBackupWizard && (
                <div className="mb-6 p-5 rounded-xl border border-teal-500/20 bg-teal-500/5 hover:bg-teal-500/10 transition flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-teal-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Shield size={16} />
                      Önerilen Yedekleme Sistemi
                    </span>
                    <p className="text-sm font-bold text-white">Otomatik Veri Sağlığı & Yedekleme Sihirbazı</p>
                    <p className="text-xs text-white/60">Tüm veritabanı kayıtlarınızı tek tıkla analiz edin, sağlık skorunuzu test edin ve şifreli .storm yedek paketi oluşturun.</p>
                  </div>
                  <button
                    onClick={onOpenBackupWizard}
                    className="w-full sm:w-auto px-5 py-2.5 bg-teal-600 hover:bg-teal-500 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition cursor-pointer shadow-md active:scale-98 shrink-0"
                  >
                    Sihirbazı Başlat
                  </button>
                </div>
              )}
              
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <button
                  onClick={handleManualBackup}
                  disabled={isBackupLoading}
                  className="flex flex-col items-center justify-center p-5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 hover:border-white/20 transition group cursor-pointer disabled:opacity-50"
                >
                  <Download className="text-blue-500 mb-2 group-hover:scale-110 transition-transform" size={24} />
                  <span className="text-xs font-bold text-white/80 uppercase tracking-wider mb-1">{isBackupLoading ? 'Yedek alınıyor…' : 'Şimdi Yedek Al'}</span>
                  <span className="text-[10px] text-white/50 text-center">Tüm veriler .storm dosyası olarak alınır (bilgisayarda yedek klasörüne kaydedilir, telefonda indirilir)</span>
                </button>
                
                <button
                  onClick={handleRestoreBackup}
                  disabled={isBackupLoading}
                  className="flex flex-col items-center justify-center p-5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 hover:border-rose-300 transition group cursor-pointer disabled:opacity-50"
                >
                  <Upload className="text-rose-500 mb-2 group-hover:scale-110 transition-transform" size={24} />
                  <span className="text-xs font-bold text-rose-700 uppercase tracking-wider mb-1">Yedekten Geri Yükle</span>
                  <span className="text-[10px] text-rose-600 font-bold text-center">Yedek Sihirbazı açılır. Dikkat: mevcut veriler yedektekiyle değiştirilir</span>
                </button>
              </div>

              <div className="mt-6 pt-5 border-t border-white/5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="relative inline-flex items-center cursor-pointer" onClick={toggleAutoBackup}>
                    <input type="checkbox" className="sr-only peer" checked={autoBackupEnabled} readOnly />
                    <div className="w-11 h-6 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-white/20 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                  </div>
                  <div>
                    <span className="text-sm font-bold text-white/90">Otomatik Yedekleme</span>
                    <p className="text-[10px] text-white/50">Bilgisayarda seçilen sıklıkta (varsayılan haftalık) tüm veriler kendiliğinden yedeklenir; son 8 yedek tutulur</p>
                  </div>
                </div>
                
                <button
                  onClick={handleOpenBackupFolder}
                  className="flex items-center gap-2 px-4 py-2 bg-white/10 hover:bg-slate-200 text-white/80 rounded-lg text-xs font-bold transition"
                >
                  <FolderOpen size={16} />
                  Otomatik Yedek Klasörünü Aç
                </button>
              </div>
              
              {backupMessage && (
                <div className={`mt-4 p-3 rounded-lg text-xs font-bold whitespace-pre-wrap ${
                  backupMessage.type === 'success' ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-rose-50 text-rose-700 border border-rose-200'
                }`}>
                  {backupMessage.text}
                </div>
              )}
            </div>

            {/* Card 2: Verileri Sıfırlama */}
            <div className="bg-white/5 p-6 rounded-2xl border border-rose-500/20 shadow-sm flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-8 h-8 rounded-lg bg-rose-500/10 text-rose-600 flex items-center justify-center">
                    <RotateCcw size={18} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-rose-600 uppercase tracking-wider">Sistem Verilerini Sıfırla</h3>
                    <p className="text-xs text-white/50 mt-0.5">Tüm kayıtlı cari hesapları, stokları ve hareketleri temizleyin</p>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed mt-4 bg-rose-500/5 border border-rose-500/10 p-3.5 rounded-xl">
                  Bu işlem STORM MUHASEBE üzerindeki tüm cari hesapları, stok durumlarını, finansal hareketleri ve çek/senet verilerini tamamen temizler. 
                  <strong className="block text-rose-600 mt-1 uppercase font-bold">Bu işlem geri alınamaz!</strong>
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-white/5 flex justify-end">
                <button
                  id="reset-database-btn-settings"
                  onClick={() => setResetModalOpen(true)}
                  className="flex items-center justify-center gap-2 px-5 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-extrabold uppercase tracking-wider transition cursor-pointer shadow-md hover:shadow-lg active:scale-98"
                >
                  <RotateCcw size={14} />
                  <span>Veritabanını Sıfırla</span>
                </button>
              </div>
            </div>
          </div>

  );
};
