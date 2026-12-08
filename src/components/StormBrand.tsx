import React from 'react';
import { StormLogo } from '../constants';

export interface StormBrandProps {
  activeLogoTheme: string;
  activeTheme: string;
  designStyle: string;
}

export function StormBrand({ activeLogoTheme, activeTheme, designStyle }: StormBrandProps) {
  return (
    <div className="pusula-brand flex items-center gap-3 w-full min-w-0">
      <div className="w-10 h-10 rounded-xl overflow-hidden shrink-0 shadow-[0_6px_16px_-6px_var(--accent-500)]" aria-hidden="true">
        <StormLogo logoTheme={activeLogoTheme} theme={activeTheme} sidebarPattern="none" sidebarPatternOpacity={0} designStyle={designStyle} onlySvg />
      </div>
      <div className="min-w-0 leading-tight">
        <div className="pusula-brand-title text-[15px] font-extrabold tracking-tight">Storm</div>
        <div className="pusula-brand-sub text-[10.5px] font-medium">Ön Muhasebe</div>
      </div>
    </div>
  );
}
