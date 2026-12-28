import React from 'react';
import { FileText, Wallet, Smartphone, ShieldCheck } from 'lucide-react';
import { StormLogo, APP_VERSION } from '../../constants';
import { YilbasiScene } from '../YilbasiDecor';

interface PusulaAuthHeroProps {
  activeLogoTheme: string;
  activeTheme: string;
  designStyle: string;
}

const FEATURES = [
  { icon: <FileText size={16} />, title: 'Fatura, makbuz ve ekstre', text: 'Tek tıkla PDF; WhatsApp ve e-posta ile paylaşım.' },
  { icon: <Wallet size={16} />, title: 'Kasa, banka ve cari takibi', text: 'Bakiyeler her işlemde anında güncellenir.' },
  { icon: <Smartphone size={16} />, title: 'Masaüstü ve telefon', text: 'Aynı firma verisi tüm cihazlarda, internetsiz de çalışır.' },
  { icon: <ShieldCheck size={16} />, title: 'Güvenli bulut yedeği', text: 'Veriler firmanıza özel, şifreli oturumla korunur.' },
];

/**
 * Pusula ve Yılbaşı açık tasarım stillerinde giriş ekranının marka paneli.
 * Geniş ekranda solda tam boy panel (formlar sağda); telefonda formun üstünde
 * kompakt bir bant (özellik listesi gizlenir).
 */
export const PusulaAuthHero: React.FC<PusulaAuthHeroProps> = ({ activeLogoTheme, activeTheme, designStyle }) => {
  const isYilbasi = designStyle === 'yilbasi';

  return (
    <div className="pusula-auth-hero">
      <div className="pusula-auth-hero-inner">
        <div className="pusula-auth-hero-brand">
          <div className="pusula-auth-hero-logo">
            <StormLogo className="w-full h-full" logoTheme={activeLogoTheme} theme={activeTheme} sidebarPattern="none" sidebarPatternOpacity={0} designStyle={designStyle} onlySvg={true} />
          </div>
          <div>
            <div className="pusula-auth-hero-name">Storm</div>
            <div className="pusula-auth-hero-sub">Ön Muhasebe</div>
          </div>
        </div>

        <div className="pusula-auth-hero-copy">
          {isYilbasi ? (
            <>
              <span className="yilbasi-hero-pill">Mutlu Yıllar!</span>
              <h1>Yeni yıla<br />bereketle.</h1>
              <p>Cari, stok, kasa ve faturalar kar beyazı ferah bir çalışma alanında. Yeni yılın her adımını güvenle yönetin.</p>
            </>
          ) : (
            <>
              <h1>İşletmenizin<br />pusulası.</h1>
              <p>Cari, stok, kasa ve faturalar tek ekranda. Nerede olduğunuzu her an bilin, sonraki adımı güvenle atın.</p>
            </>
          )}
        </div>

        {isYilbasi && (
          <div className="yilbasi-hero-scene-card" aria-hidden="true">
            <YilbasiScene variant="hero" />
          </div>
        )}

        <ul className="pusula-auth-hero-features">
          {FEATURES.map((f) => (
            <li key={f.title}>
              <span className="pusula-auth-hero-icon">{f.icon}</span>
              <span>
                <strong>{f.title}</strong>
                <small>{f.text}</small>
              </span>
            </li>
          ))}
        </ul>

        <div className="pusula-auth-hero-foot">Sürüm {APP_VERSION}</div>
      </div>
    </div>
  );
};
