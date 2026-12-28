import React from 'react';
import { Check, Sparkles, RotateCcw } from 'lucide-react';
import { logError } from '../../utils/errorLogger';
import yilbasiTreeLogoImg from '../../assets/images/yilbasi_tree_logo_1798494098081.jpg';

interface YilbasiThemeSwitchCardProps {
  designStyle: string;
  onSelectDesignStyle: (style: string) => void;
}

/**
 * Giriş ekranındaki "Sürüm Notları & Güncellemeler" panelinde,
 * "Güncellemeleri Denetle" kutusunun hemen altında görünen tek tıkla
 * Yılbaşı arayüzü duyuru ve geçiş kartı.
 */
export const YilbasiThemeSwitchCard: React.FC<YilbasiThemeSwitchCardProps> = ({
  designStyle,
  onSelectDesignStyle,
}) => {
  const isYilbasi = designStyle === 'yilbasi';

  const handleSwitch = (targetStyle: 'yilbasi' | 'pusula') => {
    try {
      onSelectDesignStyle(targetStyle);
      localStorage.setItem('storm_muhasebe_design_style', targetStyle);
    } catch (err) {
      logError(err instanceof Error ? err : new Error(String(err)), 'YilbasiThemeSwitchCard.handleSwitch');
    }
  };

  return (
    <div
      className="yilbasi-promo-card mb-6 p-3.5 rounded-xl border transition-all"
      style={{
        background: isYilbasi
          ? 'linear-gradient(135deg, #ecfdf5 0%, #ffffff 55%, #fff1f2 100%)'
          : 'linear-gradient(135deg, #f0fdf4 0%, #ffffff 55%, #fff1f2 100%)',
        borderColor: isYilbasi ? '#86efac' : '#fecdd3',
      }}
    >
      <div className="flex items-center gap-3 mb-2.5">
        <div
          className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border shadow-sm bg-white"
          style={{ borderColor: '#d1fae5' }}
          aria-hidden="true"
        >
          <img
            src={yilbasiTreeLogoImg}
            alt=""
            className="w-full h-full object-cover scale-[1.18]"
            draggable={false}
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-xs font-extrabold tracking-tight" style={{ color: '#0f241b' }}>
              Yılbaşı Arayüzü
            </span>
            {isYilbasi ? (
              <span
                className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                style={{ backgroundColor: '#dcfce7', color: '#047857', border: '1px solid #86efac' }}
              >
                <Check size={10} strokeWidth={3} />
                Aktif
              </span>
            ) : (
              <span
                className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                style={{ backgroundColor: '#ffe4e6', color: '#e11d48', border: '1px solid #fecdd3' }}
              >
                Yeni Arayüz
              </span>
            )}
          </div>
          <p className="text-[11px] leading-snug mt-0.5" style={{ color: '#475569' }}>
            {isYilbasi
              ? 'Kar beyazı, açık yeşil ve kırmızı yeni yıl teması şu an aktif.'
              : 'Kar beyazı, açık yeşil ve kırmızı yeni yıl teması geldi. Tek tıkla dene!'}
          </p>
        </div>
      </div>

      {isYilbasi ? (
        <button
          type="button"
          onClick={() => handleSwitch('pusula')}
          className="w-full py-2 px-3 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 bg-white hover:bg-slate-50 border"
          style={{ color: '#334155', borderColor: '#cbd5e1' }}
        >
          <RotateCcw size={12} />
          Pusula Arayüzüne Dön
        </button>
      ) : (
        <button
          type="button"
          onClick={() => handleSwitch('yilbasi')}
          className="w-full py-2 px-3 rounded-lg text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer flex items-center justify-center gap-1.5 bg-rose-600 hover:bg-rose-700 text-white shadow-sm"
        >
          <Sparkles size={12} />
          Yılbaşı Arayüzünü Seç
        </button>
      )}
    </div>
  );
};
