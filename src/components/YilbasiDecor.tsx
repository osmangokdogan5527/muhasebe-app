import React from 'react';
import { logError } from '../utils/errorLogger';
import yilbasiHeroImg from '../assets/images/yilbasi_hero_scene_1798494097605.jpg';

interface YilbasiSceneProps {
  /** 'sidebar': yan menüdeki kompakt kar küresi kartı; 'hero': giriş ekranı büyük sahnesi */
  variant?: 'sidebar' | 'hero';
}

/**
 * 3 boyutlu Kardan Noel Baba ve süslü Yılbaşı Ağacı sahnesi.
 * Giriş ekranında ve masaüstü yan menüde tam çerçeve yüksek kaliteli görsel olarak kullanılır.
 */
export const YilbasiScene: React.FC<YilbasiSceneProps> = ({ variant = 'sidebar' }) => {
  try {
    const isHero = variant === 'hero';
    return (
      <img
        src={yilbasiHeroImg}
        alt="Karlı Yılbaşı Ağacı ve Kardan Noel Baba"
        loading={isHero ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        className={
          isHero
            ? 'w-full aspect-[16/9] object-cover object-center block select-none'
            : 'w-full aspect-[16/8.8] object-cover object-center block select-none'
        }
      />
    );
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'YilbasiDecor.render');
    return null;
  }
};

export const YilbasiSidebarScene: React.FC = () => {
  try {
    return (
      <div className="yilbasi-sidebar-scene" aria-hidden="true">
        <span className="yilbasi-sidebar-scene-badge">Mutlu Yıllar!</span>
        <YilbasiScene variant="sidebar" />
      </div>
    );
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'YilbasiSidebarScene.render');
    return null;
  }
};
