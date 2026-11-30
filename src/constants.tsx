import React from "react";
import { LayoutDashboard, Users, Package, Receipt, Briefcase, Wallet, DollarSign, Landmark, BarChart3, Settings, ShoppingCart } from "lucide-react";
import { KeyboardShortcut } from "./types";
export const StormLogo = ({ 
  className = "", 
  style = {}, 
  logoTheme, 
  theme,
  sidebarPattern,
  sidebarPatternOpacity,
  designStyle,
  width = "100%",
  height = "100%",
  downloadMode = false,
  sidebarBg,
  onlySvg = false
}: { 
  className?: string; 
  style?: React.CSSProperties; 
  logoTheme?: string; 
  theme?: string;
  sidebarPattern?: string;
  sidebarPatternOpacity?: number;
  designStyle?: string;
  width?: string | number;
  height?: string | number;
  downloadMode?: boolean;
  sidebarBg?: string;
  onlySvg?: boolean;
}) => {
  const currentDesignStyle = designStyle || (typeof document !== 'undefined' && document.documentElement.getAttribute('data-design-style')) || localStorage.getItem('storm_muhasebe_design_style') || 'fluid-mesh';
  const isFluidMesh = currentDesignStyle === 'fluid-mesh';
  const isPusula = currentDesignStyle === 'pusula';

  // Strip any shadow filters and transition effects to keep the logo perfectly flat and net
  const cleanedStyle = { ...style };
  if (cleanedStyle.filter) {
    delete cleanedStyle.filter;
  }

  const currentLogoTheme = logoTheme || localStorage.getItem('storm_muhasebe_logo_theme') || 'theme';
  const currentActiveTheme = theme || localStorage.getItem('kolay_hesap_accent_theme') || 'sky';

  const effectiveTheme = currentLogoTheme === 'theme' ? currentActiveTheme : currentLogoTheme;
  const preset = COLOR_PRESETS.find(p => p.id === effectiveTheme) || COLOR_PRESETS.find(p => p.id === 'sky') || COLOR_PRESETS[0];
  
  // Choose the background fill color
  let fillCol = '#0ea5e9'; // Default sky blue
  if (preset.id === 'sampi10-blue') {
    fillCol = '#22315b';
  } else if (preset.id !== 'sky') {
    fillCol = preset.preview || '#0ea5e9';
  }

  // Pusula: logonun zemini tema renginin açık-koyu tonlarından gradyan
  const presetColors = (preset as any).colors || {};
  const pusulaColors = {
    tint: presetColors['--accent-50'] || '#f0f9ff',
    pale: presetColors['--accent-300'] || fillCol,
    soft: presetColors['--accent-100'] || '#e0f2fe',
    light: presetColors['--accent-400'] || fillCol,
    mid: presetColors['--accent-600'] || fillCol,
    dark: presetColors['--accent-800'] || fillCol,
  };

  // Get active sidebar pattern details
  let currentPattern = sidebarPattern || localStorage.getItem('storm_muhasebe_sidebar_pattern') || 'crystal';
  if (currentPattern === 'circles') currentPattern = 'flame';
  if (currentPattern === 'waves') currentPattern = 'chain';
  const savedOpacity = sidebarPatternOpacity !== undefined ? sidebarPatternOpacity : parseFloat(localStorage.getItem('storm_muhasebe_sidebar_pattern_opacity') || '0.75');
  
  // Set texture opacity inside logo to be subtle but beautiful
  const opacity = Math.min(0.24, Math.max(0.08, savedOpacity * 5));

  // Generate safe dynamic unique ID for pattern reference
  const rawId = React.useId ? React.useId() : '0';
  const uId = rawId.replace(/:/g, '');
  const patternId = 'storm-logo-pattern-' + uId;

  // Dynamic colors for Fluid Mesh style logo based on current active theme preset!
  const getFluidMeshLogoColors = (themeId: string) => {
    switch (themeId) {
      case 'sky':
      case 'sampi10-blue':
        return {
          borderGrad: ['#f43f5e', '#8b5cf6', '#3b82f6', '#14b8a6'],
          boltGrad: ['#ffffff', '#38bdf8', '#ec4899'],
          glow1: '#ec4899',
          glow2: '#14b8a6',
          glow3: '#8b5cf6',
          dropShadow: '#ec4899'
        };
      case 'teal':
        return {
          borderGrad: ['#0d9488', '#14b8a6', '#2dd4bf', '#10b981'],
          boltGrad: ['#ffffff', '#2dd4bf', '#10b981'],
          glow1: '#14b8a6',
          glow2: '#10b981',
          glow3: '#0f766e',
          dropShadow: '#14b8a6'
        };
      case 'amber':
        return {
          borderGrad: ['#d97706', '#f59e0b', '#fbbf24', '#f97316'],
          boltGrad: ['#ffffff', '#fbbf24', '#f97316'],
          glow1: '#f59e0b',
          glow2: '#f97316',
          glow3: '#b45309',
          dropShadow: '#f59e0b'
        };
      case 'emerald':
        return {
          borderGrad: ['#059669', '#10b981', '#34d399', '#14b8a6'],
          boltGrad: ['#ffffff', '#34d399', '#14b8a6'],
          glow1: '#10b981',
          glow2: '#14b8a6',
          glow3: '#047857',
          dropShadow: '#10b981'
        };
      case 'red':
        return {
          borderGrad: ['#dc2626', '#ef4444', '#f87171', '#f43f5e'],
          boltGrad: ['#ffffff', '#f87171', '#f43f5e'],
          glow1: '#ef4444',
          glow2: '#f43f5e',
          glow3: '#b91c1c',
          dropShadow: '#ef4444'
        };
      case 'purple':
        return {
          borderGrad: ['#7c3aed', '#8b5cf6', '#a78bfa', '#ec4899'],
          boltGrad: ['#ffffff', '#a78bfa', '#ec4899'],
          glow1: '#8b5cf6',
          glow2: '#ec4899',
          glow3: '#6d28d9',
          dropShadow: '#8b5cf6'
        };
      default: // 'gray', etc.
        return {
          borderGrad: ['#4b5563', '#9ca3af', '#d1d5db', '#6b7280'],
          boltGrad: ['#ffffff', '#d1d5db', '#6b7280'],
          glow1: '#9ca3af',
          glow2: '#6b7280',
          glow3: '#374151',
          dropShadow: '#9ca3af'
        };
    }
  };
  const fluidColors = getFluidMeshLogoColors(effectiveTheme);

  let patternWidth = 120;
  let patternHeight = 104;
  let patternViewBox = "0 0 120 104";
  let patternContent = null;

  if (currentPattern === 'none') {
    patternContent = null;
  } else if (currentPattern === 'flame') {
    // Halftone Baklava Deseni
    patternWidth = 120;
    patternHeight = 120;
    patternViewBox = "0 0 120 120";
    patternContent = (
      <g fill="#ffffff" opacity={opacity}>
        <path d="M 0,-11 L 11,0 L 0,11 L -11,0 Z M 0,29 L 11,40 L 0,51 L -11,40 Z M 0,69 L 11,80 L 0,91 L -11,80 Z M 0,109 L 11,120 L 0,131 L -11,120 Z M 120,-11 L 131,0 L 120,11 L 109,0 Z M 120,29 L 131,40 L 120,51 L 109,40 Z M 120,69 L 131,80 L 120,91 L 109,80 Z M 120,109 L 131,120 L 120,131 L 109,120 Z" />
        <path d="M 20,12 L 28,20 L 20,28 L 12,20 Z M 20,52 L 28,60 L 20,68 L 12,60 Z M 20,92 L 28,100 L 20,108 L 12,100 Z M 100,12 L 108,20 L 100,28 L 92,20 Z M 100,52 L 108,60 L 100,68 L 92,60 Z M 100,92 L 108,100 L 100,108 L 92,100 Z" fillOpacity={0.75} />
        <path d="M 40,-5 L 45,0 L 40,5 L 35,0 Z M 40,35 L 45,40 L 40,45 L 35,40 Z M 40,75 L 45,80 L 40,85 L 35,80 Z M 40,115 L 45,120 L 40,125 L 35,120 Z M 80,-5 L 85,0 L 80,5 L 75,0 Z M 80,35 L 85,40 L 80,45 L 75,40 Z M 80,75 L 85,80 L 80,85 L 75,80 Z M 80,115 L 85,120 L 80,125 L 75,120 Z" fillOpacity={0.45} />
        <path d="M 60,17.5 L 62.5,20 L 60,22.5 L 57.5,20 Z M 60,57.5 L 62.5,60 L 60,62.5 L 57.5,60 Z M 60,97.5 L 62.5,100 L 60,102.5 L 57.5,100 Z" fillOpacity={0.25} />
      </g>
    );
  } else if (currentPattern === 'crystal') {
    // Kristal
    patternWidth = 120;
    patternHeight = 104;
    patternViewBox = "0 0 120 104";
    patternContent = (
      <g opacity={opacity * 1.5}>
        <polygon points="0,0 60,0 30,52" fill="#ffffff" fillOpacity="0.3" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="60,0 120,0 90,52" fill="#ffffff" fillOpacity="0.6" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="30,52 90,52 60,0" fill="#ffffff" fillOpacity="0.4" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="0,0 30,52 0,52" fill="#ffffff" fillOpacity="0.15" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="120,0 90,52 120,52" fill="#ffffff" fillOpacity="0.15" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="0,52 60,52 30,104" fill="#ffffff" fillOpacity="0.35" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="60,52 120,52 90,104" fill="#ffffff" fillOpacity="0.65" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="30,104 90,104 60,52" fill="#ffffff" fillOpacity="0.5" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="0,52 30,104 0,104" fill="#ffffff" fillOpacity="0.2" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
        <polygon points="120,52 90,104 120,104" fill="#ffffff" fillOpacity="0.2" stroke="#ffffff" strokeOpacity="0.15" strokeWidth="1"/>
      </g>
    );
  } else if (currentPattern === 'chain') {
    // Akışkan
    patternWidth = 120;
    patternHeight = 120;
    patternViewBox = "0 0 120 120";
    patternContent = (
      <g stroke="none" fill="#ffffff" opacity={opacity}>
        <path d="M 0,0 L 30,0 C 30,20 15,20 15,40 L 15,80 C 15,100 30,100 30,120 L 0,120 Z" fillOpacity={0.35} />
        <path d="M 70,0 L 100,0 C 100,20 115,30 115,50 L 115,70 C 115,90 70,95 70,110 L 70,120 L 120,120 L 120,0 Z" fillOpacity={0.35} />
        <path d="M 45,0 L 57,0 L 57,35 C 57,42 45,42 45,35 Z" fillOpacity={0.5} />
        <path d="M 45,120 L 57,120 L 57,85 C 57,78 45,78 45,85 Z" fillOpacity={0.5} />
        <rect x={38} y={47} width={12} height={30} rx={6} fillOpacity={0.2} />
        <rect x={98} y={15} width={12} height={40} rx={6} fillOpacity={0.2} />
        <rect x={98} y={65} width={12} height={45} rx={6} fillOpacity={0.2} />
        <rect x={15} y={-10} width={12} height={25} rx={6} fillOpacity={0.2} />
        <rect x={15} y={110} width={12} height={25} rx={6} fillOpacity={0.2} />
        <circle cx={28} cy={55} r={5} fillOpacity={0.25} />
        <circle cx={85} cy={35} r={5} fillOpacity={0.25} />
        <circle cx={85} cy={85} r={5} fillOpacity={0.25} />
      </g>
    );
  } else if (currentPattern === 'topography') {
    // Topografya
    patternWidth = 200;
    patternHeight = 200;
    patternViewBox = "0 0 200 200";
    patternContent = (
      <g stroke="#ffffff" strokeWidth="1.2" fill="none" strokeOpacity={opacity}>
        <path d="M0 50 Q 50 100 100 50 T 200 50 M0 70 Q 50 120 100 70 T 200 70 M0 90 Q 50 140 100 90 T 200 90 M0 110 Q 50 160 100 110 T 200 110 M0 130 Q 50 180 100 130 T 200 130 M0 150 Q 50 200 100 150 T 200 150" />
        <path d="M0 30 Q 50 80 100 30 T 200 30 M0 10 Q 50 60 100 10 T 200 10 M0 -10 Q 50 40 100 -10 T 200 -10" />
        <path d="M0 170 Q 50 220 100 170 T 200 170 M0 190 Q 50 240 100 190 T 200 190 M0 210 Q 50 260 100 210 T 200 210" />
      </g>
    );
  }

  // Pusula ve Sıvı Mesh (Gece): Storm şimşeği pusula halkasının içinde iğne gibi durur, üstte kuzey
  // işareti. Yazı içermez (marka adı logonun yanında yazılır); küçük boyutta da nettir.
  // Pusula: tema renginde gradyan karo, beyaz iğne. Gece: koyu lacivert karo, tema renginde halka/iğne.
  const isNight = isFluidMesh;
  const compassRing = isNight ? `url(#night-ring-${uId})` : '#ffffff';
  const pusulaSvg = (
    <svg className={isNight ? 'storm-logo-night' : 'storm-logo-pusula'} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width={width} height={height}>
      <defs>
        <linearGradient id={`pusula-tile-${uId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={isNight ? '#1c2a4a' : pusulaColors.light} />
          <stop offset="0.55" stopColor={isNight ? '#121c33' : pusulaColors.mid} />
          <stop offset="1" stopColor={isNight ? '#0a1120' : pusulaColors.dark} />
        </linearGradient>
        {/* Gece: ince RGB geçişleri (camgöbeği → mor → pembe) */}
        <linearGradient id={`night-needle-${uId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#a5f3fc" />
          <stop offset="1" stopColor="#c4b5fd" />
        </linearGradient>
        <linearGradient id={`night-ring-${uId}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#22d3ee" />
          <stop offset="0.4" stopColor="#818cf8" />
          <stop offset="0.75" stopColor="#e879f9" />
          <stop offset="1" stopColor="#34d399" />
        </linearGradient>
        <radialGradient id={`pusula-gloss-${uId}`} cx="0.3" cy="0.2" r="0.8">
          <stop offset="0" stopColor={isNight ? '#22d3ee' : '#ffffff'} stopOpacity={isNight ? 0.16 : 0.35} />
          <stop offset="0.6" stopColor="#ffffff" stopOpacity="0" />
        </radialGradient>
        <filter id={`pusula-needle-shadow-${uId}`} x="-30%" y="-30%" width="160%" height="160%">
          {isNight
            ? <feDropShadow dx="0" dy="0" stdDeviation="5" floodColor="#818cf8" floodOpacity="0.6" />
            : <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor={pusulaColors.dark} floodOpacity="0.45" />}
        </filter>
        <clipPath id={`pusula-clip-${uId}`}>
          <rect width="200" height="200" rx="46" />
        </clipPath>
      </defs>
      <g clipPath={`url(#pusula-clip-${uId})`}>
        <rect width="200" height="200" fill={`url(#pusula-tile-${uId})`} />
        <rect width="200" height="200" fill={`url(#pusula-gloss-${uId})`} />
        {isNight && <rect x="1.5" y="1.5" width="197" height="197" rx="45" fill="none" stroke="#ffffff" strokeOpacity="0.08" strokeWidth="3" />}
      </g>
      {/* Pusula halkası, kuzey işareti ve yön noktaları */}
      <circle cx="100" cy="100" r="70" fill="none" stroke={compassRing} strokeOpacity={isNight ? 0.85 : 0.26} strokeWidth={isNight ? 3 : 2.5} />
      <path d="M100 18 L107 30 L93 30 Z" fill={isNight ? '#22d3ee' : '#ffffff'} />
      <g fill={isNight ? '#a5b4fc' : compassRing} fillOpacity={isNight ? 0.8 : 0.6}>
        <circle cx="170" cy="100" r="4" />
        <circle cx="100" cy="170" r="4" />
        <circle cx="30" cy="100" r="4" />
      </g>
      {/* İğne: Storm şimşeği */}
      <g filter={`url(#pusula-needle-shadow-${uId})`}>
        <path d="M112 40 L66 108 L96 108 L84 160 L136 88 L106 88 Z" fill={isNight ? `url(#night-needle-${uId})` : '#ffffff'} />
        <path d="M136 88 L106 88 L112 40 L104 88 Z" fill={pusulaColors.dark} fillOpacity="0.14" />
      </g>
    </svg>
  );

  const svgElement = (isPusula || isFluidMesh) ? pusulaSvg : (
    <svg className={isFluidMesh ? 'storm-logo-fluid-mesh' : ''} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" width={width} height={height}>
        <defs>
          <clipPath id={`logo-clip-${uId}`}>
            <rect width="200" height="200" rx="48" />
          </clipPath>
          {patternContent && !isFluidMesh && currentDesignStyle !== 'pusula' && (
            <pattern 
              id={patternId} 
              width={patternWidth} 
              height={patternHeight} 
              patternUnits="userSpaceOnUse" 
              viewBox={patternViewBox}
              x={(200 - patternWidth) / 2}
              y={(200 - patternHeight) / 2}
            >
              {patternContent}
            </pattern>
          )}
          
          {/* Logo parlama gradyanı (Sıvı Mesh) */}
          <linearGradient id={`glass-logo-grad-${uId}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.45" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>

          {/* Fluid Mesh Theme Gradients */}
          <linearGradient id={`fluid-border-grad-${uId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={fluidColors.borderGrad[0]} />
            <stop offset="40%" stopColor={fluidColors.borderGrad[1]} />
            <stop offset="70%" stopColor={fluidColors.borderGrad[2]} />
            <stop offset="100%" stopColor={fluidColors.borderGrad[3]} />
          </linearGradient>
          <linearGradient id={`fluid-bolt-grad-${uId}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={fluidColors.boltGrad[0]} />
            <stop offset="40%" stopColor={fluidColors.boltGrad[1]} />
            <stop offset="100%" stopColor={fluidColors.boltGrad[2]} />
          </linearGradient>
          <radialGradient id={`fluid-bg-glow-1-${uId}`} cx="25%" cy="25%" r="65%">
            <stop offset="0%" stopColor={fluidColors.glow1} stopOpacity="0.45" />
            <stop offset="100%" stopColor={fluidColors.glow1} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`fluid-bg-glow-2-${uId}`} cx="75%" cy="75%" r="65%">
            <stop offset="0%" stopColor={fluidColors.glow2} stopOpacity="0.45" />
            <stop offset="100%" stopColor={fluidColors.glow2} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`fluid-bg-glow-3-${uId}`} cx="50%" cy="50%" r="55%">
            <stop offset="0%" stopColor={fluidColors.glow3} stopOpacity="0.35" />
            <stop offset="100%" stopColor={fluidColors.glow3} stopOpacity="0" />
          </radialGradient>
          <filter id={`fluid-logo-text-glow-${uId}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1" stdDeviation="2.5" floodColor={fluidColors.dropShadow} floodOpacity="0.65" />
          </filter>
          <filter id={`fluid-bolt-glow-${uId}`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="0" stdDeviation="4" floodColor={fluidColors.dropShadow} floodOpacity="0.5" />
          </filter>
          {!downloadMode && (
            <style>{`
              @keyframes mesh-logo-blob-1 {
                0% { transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
                50% { transform: translate3d(15px, -15px, 0) scale3d(1.15, 1.15, 1); }
                100% { transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
              }
              @keyframes mesh-logo-blob-2 {
                0% { transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
                50% { transform: translate3d(-15px, 15px, 0) scale3d(1.12, 1.12, 1); }
                100% { transform: translate3d(0, 0, 0) scale3d(1, 1, 1); }
              }
              .animate-mesh-logo-blob-1 {
                animation: mesh-logo-blob-1 12s infinite ease-in-out;
                transform-origin: 50px 50px;
                will-change: transform;
              }
              .animate-mesh-logo-blob-2 {
                animation: mesh-logo-blob-2 15s infinite ease-in-out;
                transform-origin: 150px 150px;
                will-change: transform;
              }
            `}</style>
          )}
        </defs>

        {isFluidMesh ? (
          <g clipPath={`url(#logo-clip-${uId})`}>
            {/* Base futuristic mesh canvas backing */}
            <rect width="200" height="200" fill="#04020a" />
            
            {/* Overlay orbiting colorful glowing blob waves */}
            <circle cx="50" cy="50" r="100" fill={`url(#fluid-bg-glow-1-${uId})`} className={!downloadMode ? "animate-mesh-logo-blob-1" : undefined} />
            <circle cx="150" cy="150" r="100" fill={`url(#fluid-bg-glow-2-${uId})`} className={!downloadMode ? "animate-mesh-logo-blob-2" : undefined} />
            <circle cx="100" cy="100" r="80" fill={`url(#fluid-bg-glow-3-${uId})`} />

            {/* Subtle frosted glass glare over the mesh */}
            <path d="M 0,0 L 200,0 L 200,95 Q 100,125 0,95 Z" fill={`url(#glass-logo-grad-${uId})`} />

            {/* Futuristic glowing multi-stop colorful border line */}
            <rect width="194" height="194" x="3" y="3" rx="45" fill="none" stroke={`url(#fluid-border-grad-${uId})`} strokeWidth="4.5" />
          </g>
        ) : (
          <rect width="200" height="200" rx="48" fill={fillCol} />
        )}

        {/* Textured overlay pattern inside the logo background */}
        {patternContent && !isFluidMesh && currentDesignStyle !== 'pusula' && (
          <rect width="200" height="200" rx="48" fill={`url(#${patternId})`} />
        )}

        {/* Modern Minimalist Lightning Bolt - Enlarged and centered */}
        <g transform="translate(63.75, 12) scale(1.45)">
          <path 
            d="M28 2 L8 38 L23 38 L15 66 L42 28 L28 28 Z" 
            fill={isFluidMesh ? `url(#fluid-bolt-grad-${uId})` : "#ffffff"} 
            filter={isFluidMesh ? `url(#fluid-bolt-glow-${uId})` : undefined}
          />
        </g>

        {/* Typography - Enlarged and high contrast for absolute sharpness */}
        <text 
          x="100" 
          y="139" 
          dx="2" 
          textAnchor="middle" 
          fontFamily="system-ui, -apple-system, sans-serif" 
          fontWeight="950" 
          fontSize="33" 
          fill="#ffffff" 
          letterSpacing="3.5" 
          filter={isFluidMesh ? `url(#fluid-logo-text-glow-${uId})` : undefined}
        >
          STORM
        </text>
        <text 
          x="100" 
          y="171" 
          dx="1" 
          textAnchor="middle" 
          fontFamily="system-ui, -apple-system, sans-serif" 
          fontWeight="900" 
          fontSize="19" 
          fill="#ffffff" 
          letterSpacing="2.5" 
          opacity="0.95" 
          filter={isFluidMesh ? `url(#fluid-logo-text-glow-${uId})` : undefined}
        >
          MUHASEBE
        </text>
      </svg>
  );

  if (onlySvg) {
    return svgElement;
  }

  return (
    <div className={className} style={{ ...cleanedStyle, willChange: 'transform', display: 'flex', alignItems: 'center', justifyContent: 'center', width: typeof width === 'number' ? `${width}px` : (width === '100%' ? undefined : width), height: typeof height === 'number' ? `${height}px` : (height === '100%' ? undefined : height) }}>
      {svgElement}
    </div>
  );
};

export const APP_VERSION = '2.0.0';

export const CHANGELOG = {
  version: APP_VERSION,
  features: [
    "Cari Hesaplar ekranında müşteriye tıklayınca özet ve detaylı ekstre uygulama penceresinin tamamında açılır."
  ],
  fixes: []
};

export const COLOR_PRESETS = [
  {
    id: 'navy-blue-00007f',
    name: 'Lacivert',
    preview: '#00007f',
    colors: {
      '--accent-50': '#f0f2ff',
      '--accent-100': '#e0e4ff',
      '--accent-200': '#c7ceff',
      '--accent-300': '#9faeff',
      '--accent-400': '#7084ff',
      '--accent-500': '#3f53ff',
      '--accent-600': '#1d2eff',
      '--accent-700': '#000ee6',
      '--accent-800': '#000cb5',
      '--accent-900': '#00007f',
      '--accent-950': '#00004c',
    }
  },
  {
    id: 'sampi10-blue',
    name: 'Sadece Mavi',
    preview: '#22315b',
    colors: {
      '--accent-50': '#f4f6fb',
      '--accent-100': '#e7ecf5',
      '--accent-200': '#ced9ea',
      '--accent-300': '#a5bdda',
      '--accent-400': '#779dc5',
      '--accent-500': '#5480b1',
      '--accent-600': '#406594',
      '--accent-700': '#345179',
      '--accent-800': '#2d4565',
      '--accent-900': '#22315b',
      '--accent-950': '#1a2240',
    }
  },
  {
    id: 'teal',
    name: 'Turkuaz',
    preview: '#14b8a6',
    colors: {
      '--accent-50': '#f0fdfa',
      '--accent-100': '#ccfbf1',
      '--accent-200': '#99f6e4',
      '--accent-300': '#5eead4',
      '--accent-400': '#2dd4bf',
      '--accent-500': '#14b8a6',
      '--accent-600': '#0d9488',
      '--accent-700': '#0f766e',
      '--accent-800': '#115e59',
      '--accent-900': '#134e4a',
      '--accent-950': '#042f2e',
    }
  },
  {
    id: 'amber',
    name: 'Kehribar',
    preview: '#f59e0b',
    colors: {
      '--accent-50': '#fffbeb',
      '--accent-100': '#fef3c7',
      '--accent-200': '#fde68a',
      '--accent-300': '#fcd34d',
      '--accent-400': '#fbbf24',
      '--accent-500': '#f59e0b',
      '--accent-600': '#d97706',
      '--accent-700': '#b45309',
      '--accent-800': '#92400e',
      '--accent-900': '#78350f',
      '--accent-950': '#451a03',
    }
  },
  {
    id: 'pro-red',
    name: 'Açık Kırmızı',
    preview: '#E63946',
    colors: {
      '--accent-50': '#fef2f2',
      '--accent-100': '#fee2e2',
      '--accent-200': '#fecaca',
      '--accent-300': '#fca5a5',
      '--accent-400': '#f87171',
      '--accent-500': '#E63946', // MuhasebePro red
      '--accent-600': '#DC2626',
      '--accent-700': '#B91C1C', 
      '--accent-800': '#991B1B',
      '--accent-900': '#7F1D1D',
      '--accent-950': '#450A0A',
    }
  },
  {
    id: 'red',
    name: 'Kırmızı',
    preview: '#b91c1c',
    colors: {
      '--accent-50': '#fef2f2',
      '--accent-100': '#fee2e2',
      '--accent-200': '#fecaca',
      '--accent-300': '#fca5a5',
      '--accent-400': '#f87171',
      '--accent-500': '#b91c1c', // storm logo red
      '--accent-600': '#991b1b',
      '--accent-700': '#7f1d1d', // storm logo dark red
      '--accent-800': '#450a0a',
      '--accent-900': '#3a0909',
      '--accent-950': '#2b0707',
    }
  },
  {
    id: 'sky',
    name: 'Mavi',
    preview: '#0ea5e9',
    colors: {
      '--accent-50': '#f0f9ff',
      '--accent-100': '#e0f2fe',
      '--accent-200': '#bae6fd',
      '--accent-300': '#7dd3fc',
      '--accent-400': '#38bdf8',
      '--accent-500': '#0ea5e9',
      '--accent-600': '#0284c7',
      '--accent-700': '#0369a1',
      '--accent-800': '#075985',
      '--accent-900': '#0c4a6e',
      '--accent-950': '#031b2c',
    }
  },
  {
    id: 'gray',
    name: 'Gri',
    preview: '#71717a',
    colors: {
      '--accent-50': '#fafafa',
      '--accent-100': '#f4f4f5',
      '--accent-200': '#e4e4e7',
      '--accent-300': '#d4d4d8',
      '--accent-400': '#a1a1aa',
      '--accent-500': '#71717a',
      '--accent-600': '#52525b',
      '--accent-700': '#3f3f46',
      '--accent-800': '#27272a',
      '--accent-900': '#18181b',
      '--accent-950': '#09090b',
    }
  },
  {
    id: 'indigo',
    name: 'İndigo',
    preview: '#6366f1',
    colors: {
      '--accent-50': '#eef2ff',
      '--accent-100': '#e0e7ff',
      '--accent-200': '#c7d2fe',
      '--accent-300': '#a5b4fc',
      '--accent-400': '#818cf8',
      '--accent-500': '#6366f1',
      '--accent-600': '#4f46e5',
      '--accent-700': '#4338ca',
      '--accent-800': '#3730a3',
      '--accent-900': '#312e81',
      '--accent-950': '#1e1b4b',
    }
  },
  {
    id: 'yellow',
    name: 'Sarı',
    preview: '#eab308',
    colors: {
      '--accent-50': '#fefce8',
      '--accent-100': '#fef9c3',
      '--accent-200': '#fef08a',
      '--accent-300': '#fde047',
      '--accent-400': '#facc15',
      '--accent-500': '#eab308',
      '--accent-600': '#ca8a04',
      '--accent-700': '#a16207',
      '--accent-800': '#854d0e',
      '--accent-900': '#713f12',
      '--accent-950': '#422006',
    }
  }
];

export const StormIconWrapper = ({ iconElement, isActive, designStyle }: { iconElement: React.ReactNode, isActive?: boolean, designStyle?: string }) => {
  return (
    <div 
      className={`storm-icon-wrapper ${isActive ? 'active-icon' : ''} relative flex items-center justify-center shrink-0 rounded-lg transition-all duration-200 w-8 h-8 text-white group-hover:scale-110`}
      style={{
        backgroundColor: isActive ? 'var(--accent-600)' : 'color-mix(in srgb, var(--accent-900) 40%, transparent)',
        boxShadow: isActive ? '0 0 10px color-mix(in srgb, var(--accent-500) 40%, transparent)' : 'none'
      }}
    >
      {/* Actual Icon */}
      <div className="relative z-10">
        {iconElement}
      </div>
    </div>
  );
};

export const TAB_DEFS: Record<string, { label: string; icon: React.ReactNode }> = {
  dashboard: { label: 'Gösterge Paneli', icon: <LayoutDashboard size={18} strokeWidth={2.4} /> },
  pos: { label: 'Hızlı Satış', icon: <ShoppingCart size={18} strokeWidth={2.4} /> },
  cariler: { label: 'Cari Hesaplar', icon: <Users size={18} strokeWidth={2.4} /> },
  stoklar: { label: 'Stok Durumu', icon: <Package size={18} strokeWidth={2.4} /> },
  islemler: { label: 'Finansal Hareketler', icon: <Receipt size={18} strokeWidth={2.4} /> },
  ceksenet: { label: 'Çek ve Senet Takibi', icon: <Briefcase size={18} strokeWidth={2.4} /> },
  masraflar: { label: 'Gider ve Masraflar', icon: <Wallet size={18} strokeWidth={2.4} /> },
  kasa: { label: 'Kasa & Banka Durumu', icon: <DollarSign size={18} strokeWidth={2.4} /> },
  krediler: { label: 'Kredi Takip Yönetimi', icon: <Landmark size={18} strokeWidth={2.4} /> },
  calisanlar: { label: 'Personel & Maaşlar', icon: <Users size={18} strokeWidth={2.4} /> },
  raporlar: { label: 'Raporlar ve Analiz', icon: <BarChart3 size={18} strokeWidth={2.4} /> },
  ayarlar: { label: 'Sistem Ayarları', icon: <Settings size={18} strokeWidth={2.4} /> }
};

export const SIDEBAR_BG_PRESETS = [
  { id: 'pure-white', name: 'Kar Beyaz (Beyaz)', value: '#ffffff', border: 'rgba(0,0,0,0.1)' },
  { id: 'pro-dark', name: 'Pro Koyu Gri', value: '#2b2d35', border: 'rgba(255,255,255,0.05)' },
  { id: 'slate-gray', name: 'Mika Grisi', value: '#1e293b', border: 'rgba(255,255,255,0.12)' },
  { id: 'royal-navy', name: 'Safir Mavisi (Lacivert)', value: '#1e3a8a', border: 'rgba(255,255,255,0.15)' },
  { id: 'sampi10-blue', name: 'Sadece Mavi', value: '#22315b', border: 'rgba(255,255,255,0.15)' },
  { id: 'vibrant-blue', name: 'Okyanus Mavisi (Mavi)', value: '#0284c7', border: 'rgba(255,255,255,0.15)' },
  { id: 'vibrant-amber', name: 'Altın Kehribar (Kehribar)', value: '#d97706', border: 'rgba(255,255,255,0.15)' },
  { id: 'forest-teal', name: 'Zümrüt Yeşili (Turkuaz)', value: '#0d9488', border: 'rgba(255,255,255,0.15)' },
  { id: 'storm-red', name: 'Kırmızı', value: '#b91c1c', border: 'rgba(255,255,255,0.15)' }
];

export const SIDEBAR_PATTERNS = [
  { id: 'none', name: 'Yok (Düz Renk)', svg: '', size: 'auto' },
  { id: 'geometric', name: 'Geometrik', svg: `url("data:image/svg+xml,%3Csvg width='60' height='104' viewBox='0 0 60 104' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 17.32 L30 0 L60 17.32 L60 51.96 L30 69.28 L0 51.96 Z M30 69.28 L30 34.64 L0 17.32 M30 34.64 L60 17.32 M0 69.28 L30 86.6 L60 69.28 M30 86.6 L30 104 M0 69.28 L30 104 M60 69.28 L30 104 M0 51.96 L0 69.28 M60 51.96 L60 69.28 M0 0 L0 17.32 M60 0 L60 17.32 M0 69.28 L0 104 M60 69.28 L60 104' fill='none' stroke='PATTERNCOLOR' stroke-width='1.5' stroke-opacity='OPACITY'/%3E%3C/svg%3E")`, size: '60px 104px' },
  { id: 'flame', name: 'Halftone Baklava', svg: `url("data:image/svg+xml,%3Csvg width='120' height='120' viewBox='0 0 120 120' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='PATTERNCOLOR' opacity='OPACITY'%3E%3Cpath d='M 0,-11 L 11,0 L 0,11 L -11,0 Z M 0,29 L 11,40 L 0,51 L -11,40 Z M 0,69 L 11,80 L 0,91 L -11,80 Z M 0,109 L 11,120 L 0,131 L -11,120 Z M 120,-11 L 131,0 L 120,11 L 109,0 Z M 120,29 L 131,40 L 120,51 L 109,40 Z M 120,69 L 131,80 L 120,91 L 109,80 Z M 120,109 L 131,120 L 120,131 L 109,120 Z' /%3E%3Cpath d='M 20,12 L 28,20 L 20,28 L 12,20 Z M 20,52 L 28,60 L 20,68 L 12,60 Z M 20,92 L 28,100 L 20,108 L 12,100 Z M 100,12 L 108,20 L 100,28 L 92,20 Z M 100,52 L 108,60 L 100,68 L 92,60 Z M 100,92 L 108,100 L 100,108 L 92,100 Z' opacity='0.75' /%3E%3Cpath d='M 40,-5 L 45,0 L 40,5 L 35,0 Z M 40,35 L 45,40 L 40,45 L 35,40 Z M 40,75 L 45,80 L 40,85 L 35,80 Z M 40,115 L 45,120 L 40,125 L 35,120 Z M 80,-5 L 85,0 L 80,5 L 75,0 Z M 80,35 L 85,40 L 80,45 L 75,40 Z M 80,75 L 85,80 L 80,85 L 75,80 Z M 80,115 L 85,120 L 80,125 L 75,120 Z' opacity='0.45' /%3E%3Cpath d='M 60,17.5 L 62.5,20 L 60,22.5 L 57.5,20 Z M 60,57.5 L 62.5,60 L 60,62.5 L 57.5,60 Z M 60,97.5 L 62.5,100 L 60,102.5 L 57.5,100 Z' opacity='0.25' /%3E%3C/g%3E%3C/svg%3E")`, size: '120px 120px' },
  { id: 'crystal', name: 'Kristal', svg: `url("data:image/svg+xml,%3Csvg width='120' height='104' viewBox='0 0 120 104' xmlns='http://www.w3.org/2000/svg'%3E%3Cg opacity='OPACITY'%3E%3Cpolygon points='0,0 60,0 30,52' fill='PATTERNCOLOR' fill-opacity='0.3' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='60,0 120,0 90,52' fill='PATTERNCOLOR' fill-opacity='0.6' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='30,52 90,52 60,0' fill='PATTERNCOLOR' fill-opacity='0.4' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='0,0 30,52 0,52' fill='PATTERNCOLOR' fill-opacity='0.15' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='120,0 90,52 120,52' fill='PATTERNCOLOR' fill-opacity='0.15' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='0,52 60,52 30,104' fill='PATTERNCOLOR' fill-opacity='0.35' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='60,52 120,52 90,104' fill='PATTERNCOLOR' fill-opacity='0.65' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='30,104 90,104 60,52' fill='PATTERNCOLOR' fill-opacity='0.5' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='0,52 30,104 0,104' fill='PATTERNCOLOR' fill-opacity='0.2' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3Cpolygon points='120,52 90,104 120,104' fill='PATTERNCOLOR' fill-opacity='0.2' stroke='PATTERNCOLOR' stroke-opacity='0.15' stroke-width='1'/%3E%3C/g%3E%3C/svg%3E")`, size: '120px 104px' },
  { id: 'chain', name: 'Akışkan', svg: `url("data:image/svg+xml,%3Csvg width='120' height='120' viewBox='0 0 120 120' xmlns='http://www.w3.org/2000/svg'%3E%3Cg stroke='none' fill='PATTERNCOLOR' opacity='OPACITY'%3E%3Cpath d='M 0,0 L 30,0 C 30,20 15,20 15,40 L 15,80 C 15,100 30,100 30,120 L 0,120 Z' fill-opacity='0.35'/%3E%3Cpath d='M 70,0 L 100,0 C 100,20 115,30 115,50 L 115,70 C 115,90 70,95 70,110 L 70,120 L 120,120 L 120,0 Z' fill-opacity='0.35'/%3E%3Cpath d='M 45,0 L 57,0 L 57,35 C 57,42 45,42 45,35 Z' fill-opacity='0.5'/%3E%3Cpath d='M 45,120 L 57,120 L 57,85 C 57,78 45,78 45,85 Z' fill-opacity='0.5'/%3E%3Crect x='38' y='47' width='12' height='30' rx='6' fill-opacity='0.2'/%3E%3Crect x='98' y='15' width='12' height='40' rx='6' fill-opacity='0.2'/%3E%3Crect x='98' y='65' width='12' height='45' rx='6' fill-opacity='0.2'/%3E%3Crect x='15' y='-10' width='12' height='25' rx='6' fill-opacity='0.2'/%3E%3Crect x='15' y='110' width='12' height='25' rx='6' fill-opacity='0.2'/%3E%3Ccircle cx='28' cy='55' r='5' fill-opacity='0.25'/%3E%3Ccircle cx='85' cy='35' r='5' fill-opacity='0.25'/%3E%3Ccircle cx='85' cy='85' r='5' fill-opacity='0.25'/%3E%3C/g%3E%3C/svg%3E")`, size: '120px 120px' },
  { id: 'topography', name: 'Topografya', svg: `url("data:image/svg+xml,%3Csvg width='200' height='200' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M0 50 Q 50 100 100 50 T 200 50 M0 70 Q 50 120 100 70 T 200 70 M0 90 Q 50 140 100 90 T 200 90 M0 110 Q 50 160 100 110 T 200 110 M0 130 Q 50 180 100 130 T 200 130 M0 150 Q 50 200 100 150 T 200 150' fill='none' stroke='PATTERNCOLOR' stroke-width='1' stroke-opacity='OPACITY'/%3E%3Cpath d='M0 30 Q 50 80 100 30 T 200 30 M0 10 Q 50 60 100 10 T 200 10 M0 -10 Q 50 40 100 -10 T 200 -10' fill='none' stroke='PATTERNCOLOR' stroke-width='1' stroke-opacity='OPACITY'/%3E%3Cpath d='M0 170 Q 50 220 100 170 T 200 170 M0 190 Q 50 240 100 190 T 200 190 M0 210 Q 50 260 100 210 T 200 210' fill='none' stroke='PATTERNCOLOR' stroke-width='1' stroke-opacity='OPACITY'/%3E%3C/svg%3E")`, size: '200px 200px' },
];

export const changelogData = [
  {
    version: "2.0.0",
    date: "30.11.2026",
    changes: ["Cari Hesaplar ekranında müşteriye tıklayınca özet ve detaylı ekstre uygulama penceresinin tamamında açılır."]
  },
  {
    version: "1.9.10",
    date: "13.11.2026",
    changes: [
      "Ekstreden Düzeltme: Cari ekstresinde her hareketin başındaki kalemle fatura, tahsilat, ödeme ve iadeler ekstreden çıkmadan düzeltilir; yetkisi olmayan çalışandan yönetici PIN'i istenir.",
    ]
  },
  {
    version: "1.9.9",
    date: "11.11.2026",
    changes: [
      "Hızlı Satış: Müşteri listesinde bakiye gösterilmiyor; seçili müşterinin bakiyesi, limiti ve veresiye sonrası bakiyesi gizli gelir, göz simgesiyle açılır (bilgisayar ve telefon).",
    ]
  },
  {
    version: "1.9.8",
    date: "11.11.2026",
    changes: [
      "Tutarları Gizle: Cari Hesaplar'da Veresiye Takibi'nin yanındaki butonla tüm bakiyeler gizlenir/gösterilir; Veresiye Takibi penceresinde de aynı seçenek var.",
      "Tek Cari Gizleme: Her carinin bakiyesinin yanındaki göz simgesiyle yalnızca o müşterinin tutarı gizlenir; tümü gizliyken tek bir müşteri geçici açılabilir.",
      "iPhone: Telefon ana menüsündeki STORM MUHASEBE kartı saat ve çentik bölgesinin altından başlıyor.",
    ]
  },
  {
    version: "1.9.7",
    date: "09.11.2026",
    changes: [
      "iPhone: Üst başlık artık saatin hemen altından başlıyor; saat ile MENÜ butonu arasındaki fazladan boşluk kaldırıldı.",
    ]
  },
  {
    version: "1.9.6",
    date: "09.11.2026",
    changes: [
      "iPhone: Ana ekrana eklenen uygulamada üst başlık (MENÜ / geri butonu) saat ve çentik bölgesinin altında kalıyor, dokunulamıyordu; artık saatin altından başlıyor.",
      "iPhone: Kasa hesap paneli, cari ekstre paneli ve alttan açılan pencereler (Kasa işlemleri, PDF önizleme, etiket) saat bölgesine taşmıyor.",
    ]
  },
  {
    version: "1.9.5",
    date: "05.11.2026",
    changes: [
      "Fiş Açıklaması: Hızlı satışta müşteri kutusunun altına yazılan açıklama fişe, A4/A5 faturaya ve satış kaydına yazılır; askıya alınan satışta korunur.",
      "Varsayılan Kağıt: Satış fişi/faturası ile makbuzlar A5, cari ekstresi ve raporlar A4 açılır. Ayarlar > Belge Görünümü'nden her biri ayrı değiştirilebilir; belge penceresinde o belge için ayrıca seçilebilir.",
      "Tek ortak 'son seçilen kağıt' artık tüm belgeleri etkilemiyor (A5 seçilen bir fatura ekstreyi de A5 yapıyordu).",
      "Pusula temasında belge seçenek düğmeleri (A4 / A5 / Fiş) ve Belge Görünümü kaydet çubuğu okunmuyordu.",
    ]
  },
  {
    version: "1.9.4",
    date: "05.11.2026",
    changes: [
      "Yeni Kasa & Banka: Hesaplar tek listede (Tümü / Banka / Kasa / POS), üstte toplam nakit varlık ve döviz hesapları; hesaba tıklayınca sağdan hesap detayı açılır (bakiye, hareketler, banka mutabakatı / kasa sayımı).",
      "POS'u Bankaya Aktar: Komisyon %, ₺ ya da 'bankaya geçen tutar' olarak girilir; POS sıfırlanır, bankaya net tutar geçer, komisyon gider olarak yazılır. POS'un bankası ve son oranı hatırlanır.",
      "Pratik Transfer ve Hızlı Para Çıkışı: Kasadan bankaya, bankadan kasaya, hesaplar arası tek pencerede; hiçbir şeye bağlamadan para girişi/çıkışı; her işlemden sonra 'Geri al'.",
      "Varsayılan Hesap (★) ve IBAN: Hesap seçilmeyen satış/tahsilat/masraf varsayılan hesaba yazılır; banka adı, kısa ad, IBAN ve arşiv. Hesabı belli olmayan eski hareketler için uyarı ve toplu atama.",
      "Etiket Yazıcısına Doğrudan Basım (masaüstü): Etiketler Windows penceresi açılmadan seçilen yazıcıya etiket ölçüsünde ve %100 ölçekle gider; gerekirse 90° döndürülür.",
      "Sahip İçin Yetki Seçimi: 'Tüm yetkiler' kapatılan sahibin ekran ve işlemleri çalışan gibi seçilir; sınırlı sahip kullanıcıları yönetemez ve PIN'i onay vermez.",
      "Hızlı kartlı satış (F3) parayı listedeki ilk hesaba (bazen banka hesabına) yazıyordu; artık varsayılan POS hesabına yazılır.",
      "Gösterge Paneli'nde para birimi seçimi çerçeveli; bölüm başlıkları kartlarla aynı hizada.",
      "Giriş ekranındaki sürüm notlarında yalnızca son 5 güncelleme gösterilir.",
    ]
  },
  {
    version: "1.9.3",
    date: "05.11.2026",
    changes: [
      "Gerçek Otomatik Yedek: Bilgisayarda bütün veriler (bulut dahil) haftada bir kendiliğinden yedek klasörüne kaydedilir, son 8 yedek saklanır; telefonda yedek zamanı gelince yetkiliye 'Şimdi Yedek İndir' hatırlatması çıkar. Yedeğe belge görünümü ve etiket ayarları da dahildir.",
      "Sahip Yetkileri: Çalışan Takibi ve Otomatik Yedek normalde yalnızca sahipte görünür; sahip Ayarlar > Kullanıcılar'dan istediği kişiye açabilir.",
      "Firma Bilgileri Penceresi: Firma kurulunca ad, telefon, adres, vergi no, IBAN ve logo sorulur; fiş, fatura ve ekstreler bu bilgilerle çıkar. Eksik kalırsa Gösterge Paneli'nde hatırlatma kartı durur.",
      "Yedek Yapay Zeka: Gemini'nin limiti dolunca Storm AI otomatik olarak ücretsiz Groq (ya da ChatGPT) ile devam eder; ayarlarda her API anahtarının çalışıp çalışmadığı 'Onaylandı / Onaylanmadı' olarak görünür.",
      "Yönetim Paneli > Firmalar: Sistem kurucusu firmaları listeler, şifrelerini görür, firmayı durdurur / yeniden başlatır, siler ya da panelden yeni firma kurar (bir kerelik Firebase kural kurulumu gerekir).",
      "Eski 'Otomatik Yedekleme' ve 'Manuel Yedek' düğmeleri asıl verileri yedeklemiyordu; artık gerçek yedek alınır. Otomatik Yedekleme anahtarı kapatılınca yeniden açılışta tekrar açılıyordu.",
      "Yedek Sihirbazı'nın sekmeleri telefonda ekrandan taşıyordu.",
      "Yönetim Paneli'nde Pusula temasında sekme yazıları okunmuyordu.",
    ]
  },
  {
    version: "1.9.2",
    date: "04.11.2026",
    changes: [
      "Başka Cihazdan Bağlanma Kolaylaştı: 'Mevcut Firmaya Bağlan' ekranına firma adı da yazılabilir, firma koduna kendiliğinden çevrilir; firma kodu menünün altındaki firma kartında görünür.",
      "Telefonda Cari Ekstresi: Cariye dokununca ekstre (özet/detaylı, tarih aralığı, PDF) üstte açılır; not ve hızlı işlem paneli altında.",
      "Storm AI yeni API anahtarlarında 'model artık kullanılamıyor' (404) hatası veriyordu; uygun Gemini modeli kendiliğinden seçilir.",
      "Kasa sepetinde dar ekranda tutar kartın dışına taşıyordu; fiyat kutusunda çift çerçeve görünüyordu.",
      "Telefonda ekstre ve PDF düğmesi işlem panelinin arkasında kalıyordu.",
      "iPhone'da yazı kutusuna dokununca ekran kendiliğinden büyüyüp büyük kalıyordu.",
      "Hatalı firma bağlantısında mesaj artık ne gerektiğini (firma kodu, firma şifresi) açıklıyor.",
    ]
  },
  {
    version: "1.9.1",
    date: "02.11.2026",
    changes: [
      "Fiyatı Değiştirme (telefon): Hızlı satışta fiyat stoktan otomatik gelir; fiyat kutusuna dokunup o satış için değiştirilebilir. Stok kartı değişmez, 'Liste fiyatı · geri al' ile eski fiyata dönülür.",
      "Yenilemede Oturum Korunur: Telefonda aşağı çekip yenileme ya da F5 firma giriş ekranına atmaz; uygulama tamamen kapatılıp açılınca şifre yine sorulur.",
      "Küçük Yazı Varsayılan: Uygulama küçük yazıyla açılır; Ayarlar'da başka boyut seçildiyse o korunur.",
      "Çalışan Takibi Yetkisi: Sahipler görür; sahip bir kullanıcıya Ayarlar > Kullanıcılar'dan 'Çalışan Takibi' ekranını işaretleyerek açabilir.",
      "Pusula'da uzun pencereler (ör. Yeni Kullanıcı) telefonda aşağı kaydırılamıyordu.",
    ]
  },
  {
    version: "1.9.0",
    date: "02.11.2026",
    changes: [
      "Stok Sayımı: Ürünler telefon kamerası ya da el tipi okuyucuyla okutulur (her okutma 1 adet) veya sayılan miktar yazılır; sistemdekiyle fark anında görünür, 'Farkları Uygula' ile stok sayılan miktara getirilir. Sayılmayan ürünlere dokunulmaz.",
      "Manuel Stok Girişi / Çıkışı: Fatura kesmeden stoğa ekleme ya da stoktan düşme (tedarik, fire, kendi kullanım), sebep notu ile.",
      "Sayım ve stok girişinde miktar fark olarak yazılır, aynı anda yapılan satışlar ezilmez; çalışanın stok düşürmesi sahip PIN'i ister; yapılanlar Çalışan Takibi'ne düşer.",
      "Çalışana Kapalı Ekranlar Gizli: Yetkisi olmayan ekranlar menülerde kilitli görünmez, hiç gösterilmez; yönetici girişiyle yetki verilince geri gelir.",
      "Yeni Pusula Logosu: Storm şimşeği pusula halkasının içinde iğne gibi; tema rengine uyar, küçük boyutta da net.",
      "Sıvı Mesh Baştan Tasarlandı (Gece Mavisi): Derin lacivert, sakin paneller, tek vurgu rengi; her ekranın simgesi kendi renginde, başlık ve şeritlerde ölçülü RGB çizgiler, göz yormayan profesyonel görünüm.",
      "Storm AI düğmesi açık pencerelerin üstüne binip alanları kapatıyordu; pencere açıkken gizlenir.",
      "Sıvı Mesh'te hareketli arka plan ve parlama efektleri kaldırıldı; daha hızlı ve akıcı.",
    ]
  },
  {
    version: "1.8.9",
    date: "01.11.2026",
    changes: [
      "Miktarı Doğrudan Yazma: Telefonda sepetteki adete dokunup 200 gibi miktarlar tek tek basmadan yazılır; toplam yazdıkça güncellenir.",
      "Virgüllü Miktar: Kasada ve telefonda 1,80 metre, 1,5 kg gibi ondalık miktar girilebilir; Türkçe yazım geçerli (1.000 = bin). Miktar başlığı ürünün birimini gösterir (Miktar (Metre)).",
      "Esc ile Vazgeç: Miktarı yazarken Esc'ye basınca önceki miktar geri gelir.",
      "Satış Sonrası Bilgi: Telefonda 'Satış tamamlandı' kutusunda müşteri adı ve tam fiş numarası okunur şekilde gösterilir.",
      "Hızlı PIN Girişi: Çalışanın yanlış PIN'i anında 'PIN hatalı' gösterir; PIN doğrulaması daha hızlı.",
      "Telefonda 6 haneli PIN hızlı tuşlanınca son rakamlar kayboluyordu.",
      "Eski bir yedeği geri yüklemek kullanıcı listesini silip kullanıcı sistemini kapatabiliyordu; kullanıcılar ve PIN'ler artık korunur.",
      "Çevrimdışı açılıştan sonra 'Kullanıcı listesi bekleniyor' ekranında takılı kalınabiliyordu.",
      "Onay penceresinde doğru PIN'den sonra fazladan basılan rakam onayı engelliyordu.",
      "Miktar kutusuna çok hızlı yazınca ilk rakam kaybolabiliyordu (1,80 yerine 0,80).",
      "Kasada miktar kutusu yalnızca tam sayı alıyordu; silip yazınca 1200 gibi birleşiyordu.",
      "Telefonda küsuratlı miktarda '−' düğmesi ürünü sepetten siliyordu.",
      "Pusula kasada 'Askıdaki Satışlar' yazısının arkasında işaretlenmiş gibi bir kutu görünüyordu.",
      "Stok miktarları kasada ve telefonda 98.19999 gibi görünebiliyordu; Türkçe biçimde (98,2) gösterilir.",
      "Kayıt ve silme işlemleri hareket günlüğü yüzünden fazladan internet beklemesi yapıyordu.",
    ]
  },
  {
    version: "1.8.8",
    date: "01.11.2026",
    changes: [
      "Kullanıcılar ve Kişiye Özel Giriş: Her çalışan kendi adını seçip kendi PIN'iyle girer ('Kim kullanıyor?' ekranı). Sahip, Ayarlar > Kullanıcılar'dan kullanıcı ekler, PIN sıfırlar, pasif yapar; her çalışana görebileceği ekranları ve yapabileceği işlemleri tek tek verir.",
      "Otomatik Çıkış: 20 dakika işlem yapılmazsa oturum kapanır; menüde 'Kullanıcı Değiştir' düğmesi.",
      "Sahip Onayı: Çalışanın yetkisi olmayan işlemler sahibin kendi PIN'iyle onaylanır.",
      "Kim Yaptı: Satış, tahsilat, cari, stok ve diğer kayıtlara kaydeden ve düzenleyen kişi yazılır; Finansal Hareketler listesinde görünür.",
      "Hareket Günlüğü: Girişler, çıkışlar, satışlar, tahsilatlar, silme ve düzenlemeler kaydın eski hâliyle birlikte saklanır.",
      "Çalışan Takibi (yalnızca sahip): Kişi bazında çalışma saatleri, satış ve tahsilat toplamı, silme/düzenleme sayısı; zaman çizelgesi, riskli işlemler kırmızı, önce/sonra karşılaştırması ve gün sonu PDF raporu.",
      "Telefonda Tek Düzen: Saha modu kaldırıldı; telefon tam sürümü kullanır. Pratik Hızlı Satış ve Tahsilat ekranları ana menüde.",
      "Belge Türü ve Boyutu Her Yerde: Hızlı satış dahil her yerden Fiş 80 mm / 58 mm ya da Fatura A4 / A5 alınabilir; fatura, makbuz, ekstre ve raporlar A5 olarak da çıkar.",
      "Veresiye Takibi: Cari Hesaplar'da açık borçların yaşlandırması (kaç gündür ödenmedi), sıralama ve WhatsApp ile hatırlatma.",
      "KDV'siz Belge: KDV olmayan satışta fiş ve faturada KDV satırı/sütunu gösterilmez; KDV varsa oranıyla yazılır.",
      "Pusula Logosu ve Pencereler: Logo tema rengine uygun hâle geldi; askıdaki satışlar, yedekleme sihirbazı ve belge pencereleri Pusula'ya uyarlandı.",
      "Yazılım Sağlayıcısı Ana Kodu: Yönetici Paneli yalnızca sağlayıcı koduyla açılır; PIN'ini unutan firmanın PIN'i sağlayıcı tarafından sıfırlanabilir.",
      "Android'de WhatsApp ile PDF paylaşımı açılmıyordu; paylaşım düzeltildi, olmazsa dosya indirilip yol gösterilir.",
      "Kasa kısayolları (F2/F3/F5) KDV ya da iskonto değişince eski tutarla satış yapıyordu.",
      "Kısa fişler yan dönmüş ve kesik çıkıyordu.",
      "Çevrimdışı ve kullanıcı listesi henüz inmemiş cihazda uygulama herkese açık başlamaz; bağlantı beklenir.",
    ]
  },
  {
    version: "1.8.6",
    date: "01.11.2026",
    changes: [
      "Pusula Arayüzü: Yeni varsayılan açık tasarım. Menü tema renginde kavisli bir şerit, sayfa başlıkları gradyan bant, kartlarda renkli üst şerit ve gradyan simge rozetleri; giriş ekranında marka paneli. Telefonda da kullanılır.",
      "Menü Konumu: Ayarlar > Arayüz & Menü'den menü solda, sağda ya da üstte yatay çubuk olarak kullanılabilir.",
      "Veresiye Satış: Hızlı Satış'ta VERESİYE [F5] düğmesi; tutar seçili müşterinin açık hesabına yazılır. Müşteri listesinden ad ve telefonla hızlıca yeni müşteri eklenebilir.",
      "Müşteri Bakiyesi Kasada: Seçili müşterinin güncel borcu, veresiye limiti ve satış sonrası bakiyesi kasa ve telefon satış ekranında görünür; parçalı ödemede 'Kalanı veresiyeye yaz', telefonda peşinat alanı.",
      "Veresiye Limiti: Cari kartına limit tanımlanabilir; limit aşılacaksa satışta uyarı ve onay sorulur.",
      "Veresiye Fişi: Fişte açık hesaba yazılan tutar, önceki ve güncel bakiye ile müşteri imza alanı yer alır.",
      "Satış Fiyatı KDV Dahil / Hariç: Stok kartında seçilir; kasa ve etiket KDV dahil, fatura KDV hariç fiyatı kendiliğinden hesaplar.",
      "Karşılıksız Çek: Karşılıksız işaretlenen çekte cari otomatik yeniden borçlandırılır (isteğe bağlı); portföye geri almada tahsil, ödeme, ciro ve karşılıksız hareketleri geri alınır.",
      "Kasadan yapılan satış İşlemler'den düzenlenince nakit/kart tahsilatı kayboluyor, satış veresiyeye dönüyordu.",
      "Fatura düzenleme yarıda kalırsa eski fatura siliniyordu; düzenleme artık tek seferde yazılır.",
      "Çek/senet tahsil edildiğinde ya da bankadan ödendiğinde cari bakiyesi iki kez etkileniyordu.",
      "Ana sayfadaki Kasa/Banka/POS tutarları açılış bakiyelerini ve virmanları saymıyordu; Kasa ekranıyla aynı hesaplanır.",
      "Satış faturasında KDV dahil fiyatlı üründe KDV iki kez biniyordu.",
      "İşlemler'den alınan POS fişinde nakit/kartla ödenmiş satış 'Açık Hesap' görünüyordu.",
      "Excel'den cari aktarımında 1.234,56 gibi tutarlar yanlış okunuyordu; yıllık tekrarlayan işlemde 29 Şubat 1 Mart'a kayıyordu; gece 00:00-03:00 arası PDF tarihleri bir önceki günü gösteriyordu.",
      "Geniş pencereler (ör. satış faturası) sol menünün altında kalıp kesiliyordu.",
      "Güvenlik: Yönetici PIN'i dışında her zaman kabul edilen sabit kodlar kaldırıldı.",
      "Sadeleştirme: Tasarım stilleri Pusula (açık) ve Sıvı Mesh (koyu) olarak ikiye indi; kasadaki yanlış kurla çalışan para birimi seçici kaldırıldı.",
    ]
  },
  {
    version: "1.8.5",
    date: "31.10.2026",
    changes: [
      "Yeni PDF Belgeler: Fatura, tahsilat/ödeme makbuzu, cari hesap ekstresi, POS fişi, etiketler ve raporlar artık gerçek PDF olarak hazırlanır; yazılar net, Türkçe karakterler eksiksiz, uzun belgeler sayfalara bölünür. Yazdırmak için PDF kendi programınızda açılır.",
      "Paylaş: Her belge penceresinde önizleme, PDF İndir ve telefonda WhatsApp / e-posta ile Paylaş düğmesi vardır.",
      "Cari Hesap Durumu: Fatura ve makbuzda carinin önceki bakiyesi, belgenin etkisi, belge sonrası ve güncel bakiyesi gösterilir.",
      "Cari Ekstre PDF'i: Devreden bakiye, borç / alacak / bakiye tablosu, toplamlar ve mutabakat notuyla; telefonda cari kartından da alınır.",
      "POS Fişi: 80 mm ve 58 mm termal rulo fiş; satıştan sonra, İşlemler'den (Fiş / A4 Fatura seçimi) ve telefondan alınabilir.",
      "Etiket Tasarla: Rulo ve A4 (21/24/40/65'li) etiketler ya da özel ölçü; ürün adı, fiyat, kod, barkod, QR kod, firma adı seçilebilir; canlı önizleme, toplu etiket ve kopya sayısı, yarım A4 sayfaya başlangıç konumu.",
      "Belge Görünümü: Ayarlar'da logo, firma ve vergi bilgileri, renk, alt not (IBAN vb.) ve belge seçenekleri tek yerden ayarlanır; tüm cihazlarda ortaktır.",
      "Yeni Rapor PDF'leri: Kâr-zarar, KDV, stok, cari bakiye ve gider raporları özet kartları ve tüm satırlarıyla.",
      "Rapor PDF'leri her tablonun yalnızca ilk 25 satırını basıyordu; artık tüm kayıtlar yer alır.",
      "PDF'lerde Türkçe karakterlerin silinmesi ('Isbu hesap dokumu') düzeltildi.",
      "Uzun cari ekstresinin PDF'te tek sayfaya sığdırılıp kesilmesi düzeltildi.",
      "Telefonda ve önizleme ekranlarında yazdırma pencerelerinin açılmaması sorunu PDF ile ortadan kalktı.",
      "Stok kartında satış fiyatının kasada ve faturada nasıl kullanıldığı açıklandı.",
      "GitHub'da masaüstü sürümünün iki ayrı sürüm olarak yüklenip otomatik güncellemenin görememesi düzeltildi.",
    ]
  },
  {
    version: "1.8.4",
    date: "31.10.2026",
    changes: [
      "Daha Hızlı Açılış: Program açılırken yalnızca görünen ekranı yükler; diğer ekranlar ilk açıldıklarında gelir. Açılışta indirilen kod yaklaşık yarıdan fazla azaldı, özellikle telefonda daha çabuk açılır.",
      "Akıllı Güncelleme İndirmesi: Yeni sürümde yalnızca değişen dosyalar indirilir; Firebase ve React gibi büyük parçalar önbellekte kalır.",
      "Excel ve PDF İsteğe Bağlı: Excel/PDF dışa aktarma ve barkod kamerası yalnızca kullanıldığında yüklenir.",
      "Sayfa İçi Onay Pencereleri: Silme, iptal ve sıfırlama gibi işlemlerin onayları ile bilgi/uyarı mesajları artık programın içinde, okunaklı pencerelerde gösterilir; Esc tuşuyla kapatılabilir.",
      "AI Studio önizlemesi gibi gömülü ekranlarda silme onaylarının çalışmaması ve hata/uyarı mesajlarının hiç görünmemesi düzeltildi.",
      "Telefon uygulaması tüm ekranları önceden önbelleğe alır; internetsiz açılışta da her sekme çalışır.",
      "Yeni sürüm yayınlandığında açık kalan eski sayfada bir ekran açılamazsa sayfa kendiliğinden yenilenir.",
      "GitHub'da masaüstü sürümünün yayınlanmasını engelleyen 'etiket yok' hatası düzeltildi; sürüm derlendikten sonra otomatik yayınlanır.",
    ]
  },
  {
    version: "1.8.3",
    date: "30.10.2026",
    changes: [
      "Storm Saha – Telefon Uygulaması: Program telefona uygulama olarak kurulabilir (Android: Yükle, iPhone: Ana Ekrana Ekle). Hızlı satış (barkod okutma, Nakit/Kart/Veresiye), tahsilat/ödeme, stok sorgulama, cari bakiye ve Storm AI tek elle kullanılacak sade ekranda; kayıtlar bilgisayardaki programla anında eşitlenir.",
      "İnternetsiz Saha Kaydı: Çekim olmayan yerde yapılan satış ve tahsilatlar telefona kaydedilir, internet gelince otomatik gönderilir; uygulama internetsiz de açılır.",
      "Otomatik Güncelleme: Masaüstü program yeni sürümü arka planda kendisi bulup indirir; 'Şimdi Yeniden Başlat' ya da 'Sonra' seçilebilir, 'Sonra' denirse program kapanırken kurulur. Telefon uygulaması yeni sürümü bir sonraki açılışta kendiliğinden alır.",
      "Taşınabilir Storm AI Butonu: Sağ alttaki Storm AI butonu fareyle veya parmakla tutulup istenen yere sürüklenebilir; yeri hatırlanır ve ekran dışına taşmaz.",
      "Telefonda Tema Rengi: Telefonda seçilen tema rengi artık korunur; saha ekranının menüsüne 'Tema Rengi' seçimi eklendi.",
      "İnternet yokken POS satışı ve tahsilat kaydının 'Kaydediliyor...' ekranında takılı kalması düzeltildi.",
      "Giriş ekranında firmayı cihaz listesinden kaldırma (X) düğmesi her zaman görünür; onay sayfa içinde sorulur (telefonda ve önizleme ekranlarında düğme çalışmıyordu).",
      "Giriş ekranındaki Sürüm Notları paneli orta boy ekranlarda firma oluşturma formunun üzerine binmiyor.",
      "Sıvı Mesh Işık Efektleri: Arka plana kuzey ışığı gibi çok yavaş dönen akışkan bir renk şeridi eklendi; kartların kenarları sol üstten parlayıp tema rengine dönen ince bir cam halkasıyla çevrelendi.",
      "İmleci Takip Eden Işık: Fare bir kartın üzerinde gezinirken imlecin altında tema renginde yumuşak bir ışık oluşur.",
      "Renkli Uyarı Kutuları: Sıvı Mesh tasarımında bilgi, uyarı ve hata kutuları koyu zemine uygun yarı saydam renkli cam görünümüne, yazıları o rengin açık tonuna kavuştu.",
      "Sıvı Mesh tasarımında sayfa başlıkları, açıklamalar ve uyarı yazıları görünmüyordu (ör. Ayarlar, Masraflar, Çalışanlar başlıkları); okunabilirlik kuralları yeniden çalışır hale getirildi.",
      "Kasa ekranındaki açık zeminli hesap seçim kutusunda beyaz yazının görünmemesi düzeltildi.",
      "Çok soluk açıklama ve boş durum yazıları okunabilir tona getirildi.",
      "Cam Arayüz (Glass) tasarımında sol menü profil kartının bazı stillerinin uygulanmaması düzeltildi."
    ]
  },
  {
    version: "1.8.2",
    date: "30.10.2026",
    changes: [
      "Yenilenen Sıvı Mesh Tasarımı: Arka plan aurorası seçili temanın renklerinden oluşur; kartlar daha okunaklı koyu buzlu cam görünümüne, sol menü sade ve vurgulu aktif sekme yapısına kavuştu. Giriş ekranında da aynı aurora kullanılır; cihazda hareket azaltma açıksa animasyon durur.",
      "Storm AI Her İşi Yapar: Ücretsiz Gemini ile sohbet ederek fatura kesme, tahsilat/ödeme, masraf, personel, cari/ürün kartı, çek/senet, kasa hareketi/transfer, kayıt silme, ekstre ve kâr-zarar raporu yapılabilir; kayıt işlemleri onay kartıyla onaylandıktan sonra yapılır.",
      "Yeni Firma Girişi: Uygulamada hazır hesap yoktur; ilk açılışta 'Yeni Firma Oluştur' ile firma kodu ve şifre belirlenir, diğer cihazlardan 'Mevcut Firmaya Bağlan' ile girilir. İnternet yokken de giriş yapılabilir.",
      "Güvenli Firma Oturumu: Her firma kendi hesabıyla sunucuya bağlanır; veritabanı kurallarıyla her firma yalnızca kendi verisine erişebilir. Firma şifresi Ayarlar > Profil bölümünden değiştirilebilir.",
      "Peşin Satış ve Alış: Kasa/Banka/POS seçilerek kesilen faturalarda cariyi kapatan bağlı tahsilat/ödeme otomatik oluşturulur; cari ekstresinde 'Peşin Tahsilat' olarak görünür.",
      "Hızlı Satış (POS) İyileştirmeleri: Müşteri seçmeden satış için 'Perakende Müşteri' carisi otomatik oluşturulur; parçalı ödemede nakit kasaya, kart POS hesabına, veresiye cari borcuna ayrı ayrı işlenir.",
      "KDV Zorunlu Değil: POS'ta fiyat etiketteki gibi kalır, KDV yalnızca kasada seçilen orana göre fiyatın içinden ayrılır; fiş, kayıt ve KDV raporu aynı tutarı gösterir.",
      "Eksiksiz Yedekleme: Yedek doğrudan veritabanından alınır; geri yükleme yarıda kesilse bile mevcut veriler silinmez.",
      "Güncel Döviz Kurları: Raporlar ve kasa, sabit kurlar yerine güncel TCMB kurlarını ve işlemde girilen kuru kullanır.",
      "Maaş ödemeleri kasada, kâr raporunda ve gösterge panelinde iki kez düşülüyordu.",
      "Kâr raporu: satışlar KDV hariç hesaplanır, iadeler gelirden düşülür, açılış bakiyeleri satış sayılmaz.",
      "500 kayıt sınırı kaldırıldı; çok kayıtlı firmalarda raporlar, kasa ve ekstreler eksik hesaplanıyordu.",
      "Aynı anda iki cihazdan işlem yapıldığında cari bakiyesi ve stok miktarının ezilmesi önlendi.",
      "Gece 00:00-03:00 arasında girilen kayıtların bir önceki günün tarihini alması ve 'Bu Ay' raporunun boş görünmesi düzeltildi.",
      "Yazdırılan faturalarda %0 KDV'li kalemlerin %20 KDV ile basılması düzeltildi.",
      "Fatura satırları ve KDV kuruşa yuvarlanır; AI asistanın doldurduğu faturada KDV toplama eklenir.",
      "Satıştan iade faturasında ürün seçilince alış fiyatı gelmesi düzeltildi.",
      "Kasada farklı para birimindeki kayıtlar hesabın para birimine çevrilerek yansıtılır.",
      "POS fiş numaralarının çakışma ihtimali giderildi.",
      "Telegram hata bildirimi tamamen kaldırıldı; hatalar yalnızca cihazdaki hata günlüğüne yazılır."
    ]
  },
  {
    version: "1.8.1",
    date: "30.07.2026",
    changes: [
      "1.8.1 Kararlı Sürüm Yayınlandı: Storm Ön Muhasebe v1.8.1 sürümü başarıyla yayınlandı ve canlıya alındı.",
      "Sol Menü Hiyerarşisi Güncellemesi: 'Hızlı Satış' sekmesi sol navigasyon panelinde Gösterge Paneli'nin hemen altına taşındı ve ismi 'Hızlı Satış' olarak sadeleştirildi.",
      "Hızlı Satış Alt Panel Yeniliği: Kasa göstergesi, KDV/iskonto ayarları ve ödeme alanı sol panelin altına taşınarak sağ taraf tamamen geniş ve ergonomik sepet alanına ayrıldı.",
      "Belirgin İskonto Kontrolleri: İskonto seçim butonları (% Yüzde, ₺ İskonto, 🎯 Net Tutar) büyütülerek dokunmatik ve hızlı kasa kullanımına uygun hale getirildi.",
      "Sağa Yanaştırılmış Para Birimi Seçimi: Ödenecek para birimi paneli sağ tarafa yanaştırılarak iskonto alanına daha fazla genişlik sağlandı.",
      "Hızlı Ödeme Buton Düzeni: Nakit, POS, Parçalı ve Askıya Al ödeme butonları tek satırda 4'lü dengeli ve şık bir yapıya kavuşturuldu."
    ]
  },
  {
    version: "1.8.0",
    date: "29.07.2026",
    changes: [
      "1.8.0 Kararlı Sürüm Yayınlandı: Storm Ön Muhasebe v1.8.0 sürümü başarıyla yayınlandı ve canlıya alındı.",
      "%5 Akıcı Tipografi Ölçeklendirmesi: Tüm arayüz temalarında yazı tipi boyutları %5 oranında göz yormayan, net ve ekran çözünürlüğüne mükemmel uyumlu bir tipografi ölçeğine yükseltildi.",
      "Temiz Işık (Clean Light) Arayüz Yenilemesi: Temiz Işık temasında tüm gösterge paneli widget başlıkları, özet finansal kartlar ve tablolar ferah beyaz kart görünümüne kavuşturuldu.",
      "Baskı & PDF Sayfa İzolasyonu: Cari ekstre detayları ve yazdırma önizlemelerinde orijinal beyaz kağıt arka planı ve yüksek metin okunabilirliği garanti altına alındı."
    ]
  },
  {
    version: "1.7.9",
    date: "29.07.2026",
    changes: [
      "Varsayılan Tema ve Renk Güncellemesi: Varsayılan arayüz stili 'Sıvı Mesh Gradient (Aurora Mesh)' ve varsayılan vurgu rengi 'Mavi (Sky)' olarak güncellendi.",
      "Kompakt Tasarım Düzeni: Genel Ayarlar menüsündeki 'Arayüz Tasarım Stili' ile 'Uygulama Yazı Boyutu' kartları az yer kaplayan pratik ve şık tek bir kart bünyesinde birleştirildi.",
      "Arayüz ve Vurgu Rengi Düzenlemeleri: 'Storm AI' rozet görselleri ve vurgu renklerindeki uyumsuzluklar giderildi, renk paleti sadeleştirildi.",
      "Varsayılana Sıfırla Düzeltmesi: Varsayılan ayarlara dönüldüğünde Sıvı Mesh teması ve Mavi vurgu rengine pürüzsüz geçiş sağlandı.",
      "Lacivert Hız Teması Logo Düzenlemesi: Lacivert Hız (Navy Performance) teması seçildiğinde logo üzerindeki desen kaplaması kaldırıldı."
    ]
  },
  {
    version: "1.7.8",
    date: "28.07.2026",
    changes: [
      "Gösterge Paneli Başlık Tasarımı: Özet finansal göstergeler ve widget başlık kartları sol navigasyon paneli ve aktif renk temasıyla birebir uyumlu premium görünümle yenilendi.",
      "Sol Menü Kaydırma Çubuğu (Scrollbar): Sol navigasyon menüsüne özel sol tarafa hizalı, yüksek kontrastlı ve akıcı özel scrollbar entegre edildi.",
      "Arayüz & Tema Kararlılığı: Gösterge paneli kart başlıklarında metin okunabilirliği ve tasarım stili senkronizasyonu tüm renk temalarında tam uyumlu hale getirildi."
    ]
  },
  {
    version: "1.7.7",
    date: "25.07.2026",
    changes: [
      "Döviz.com Kurları: İşletmelerin daha çok tercih ettiği Döviz.com canlı kurları (USD, EUR) sisteme entegre edildi. Gösterge paneli ve işlemlerde otomatik olarak kullanılır.",
      "Performans ve Kararlılık: Uygulama genelinde altyapı güçlendirmeleri ve hız optimizasyonları yapıldı.",
      "Masaüstü İkonu: Uygulama masaüstü ikonu yüksek çözünürlüklü yeni versiyonuyla güncellendi."
    ]
  },
  {
    version: "1.7.6",
    date: "25.07.2026",
    changes: [
      "Arayüz İyileştirmeleri: Performans optimizasyonu yapıldı ve genel kararlılık artırıldı."
    ]
  },
  {
    version: "1.7.5",
    date: "24.07.2026",
    changes: [
      "Finansal Hareketler Tarih Filtresi: İşlemler sekmesinde varsayılan olarak son 1 aylık işlemlerin gösterilmesi sağlandı.",
      "Yapay Zeka İyileştirmeleri: Storm AI asistanının etkileşim hızı ve kararlılığı artırıldı.",
      "Arayüz İyileştirmeleri: Finansal hareketler ekranında ve genel arayüzde performans optimizasyonları yapıldı."
    ]
  },
  {
    version: "1.7.4",
    date: "24.07.2026",
    changes: [
      "Akıllı Excel Aktarımı (AI Parser): Bakiye okuma iyileştirmeleri ve döviz cinsi tanıma (TL, USD, EUR) algoritmaları güçlendirildi.",
      "Cari Aktarım Düzeltmesi: Excel aktarımında Açılış Bakiyesinin hesaplara iki kez yansımasına neden olan matematiksel hata giderildi.",
      "Gösterge Paneli Sadeleştirmesi: Döviz kuru bilgi çubuğundan gereksiz 'Yedek' metni kaldırılarak daha temiz bir arayüz sağlandı."
    ]
  },
  {
    version: "1.7.3",
    date: "21.07.2026",
    changes: [
      "Masaüstü Sol Menü (Sidebar) Genişletmesi: Bilgisayar sürümünde sol menü genişliği %10 oranında artırıldı (256px'ten 288px'e - w-72). Bu sayede 'KASA & BANKA DURUMU', 'FİNANSAL HAREKETLER', 'PERSONEL & MAAŞLAR' gibi uzun sekme metinlerinin tüm temalarda kesintisiz ve ferah bir şekilde sığması sağlandı.",
      "Masaüstü AI Asistan Butonu & Sürükleme Hassasiyeti: Storm AI asistanının sürükleme mesafesi toleransı artırılarak tıklama/sürükleme çakışmaları tamamen giderildi; asistan butonu masaüstünde %20 oranında büyütülerek daha kolay erişilebilir ve estetik hale getirildi.",
      "Mobil Menü Sekme Optimizasyonu: Mobil ana menü panelinde Çek ve Senet Takibi ile Kredi Takip Yönetimi sekmeleri gizlendi.",
      "Mobil Ayarlar Görünüm Sadeleştirmesi: Ayarlar sekmesinde mobil görünümde gereksiz olan Arayüz Tasarım Stili, Arayüz Vurgu Rengi ve Firma/Görünüm Ayarları panelleri gizlenerek pürüzsüz ve dikey ekran kazancını maksimize eden sade bir yapıya geçildi.",
      "Baskı & Şablon Tasarımcısı Mobil Koruması: Mobil cihazlarda şablon tasarımcısı sekmeleri gizlendi ve bilgisayardan tasarlanan şablonların kullanılması yönünde bilgilendirme kartı yerleştirildi.",
      "Klavye Kısayolları Mobil Koruması: Mobil cihazlarda zaten kullanılamayan klavye kısayolları sekmesi gizlenerek dikey alan israfı engellendi.",
      "Yapışkan Onay & Kaydet Barı (Sticky Footer): Satış Faturası, Alış Faturası, Tahsilat ve Ödeme makbuzu formlarında (IslemModal) 'İptal' ve 'Kaydet' butonları ekranın en altına yapışık (sticky footer) hale getirildi.",
      "Sürüklenebilir Yapay Zeka Asistanı: Mobil ve masaüstü ekranlarda Storm AI asistan butonu serbestçe sürüklenebilir hale getirildi; ekranın istenilen köşesine yerleştirilerek çalışma alanının kapatılması önlendi.",
      "Mobil Profil ve Güvenlik Koruması: Mobil cihazlarda gereksiz yer kaplayan Profil & Güvenlik ayarlar alt sekmesi gizlendi.",
      "Gelişmiş Gösterge Paneli Takvimi: Gösterge panelindeki takvim kutusu mobil ve masaüstü görünümlerde ay adını kısaltılmış yerine tam adıyla ve yıl bilgisiyle (örn. 21 Temmuz 2026) gösterecek şekilde güncellendi."
    ]
  },
  {
    version: "1.7.2",
    date: "21.07.2026",
    changes: [
      "Tam Ekran Mobil Ana Menü (MobileMenuView): Giriş ekranından sonra mobil kullanıcıları karşılayan, görsellerden arındırılmış son derece sade ve kompakt 3 sütunlu modern ana menü paneli devreye alındı.",
      "Kompakt Mobil Header ve Geri Dönüş Akışı: Diğer sekmelere giriş yapıldığında sol üst köşede beliren estetik 'Geri' butonu aracılığıyla kesintisiz bir şekilde ana menüye dönüş imkanı sağlandı. Büyük logo kaldırılarak üst bilgi alanı daraltıldı ve dikey ekran kazancı maksimize edildi.",
      "Mobil Alt Gezinme Çubuğu İptali: Kullanıcı talebi doğrultusunda ekran alanını kısıtlayan alt navigasyon barı (MobileBottomNav) tamamen devre dışı bırakıldı."
    ]
  },
  {
    version: "1.7.1",
    date: "21.07.2026",
    changes: [
      "Mobil Alt Navigasyon Çubuğu (MobileBottomNav): Mobil cihazlarda hızlı erişim sağlayan, pürüzsüz yaylı (spring) fizik tabanlı gösterge animasyonlu, akıllı kilit rozetli ve safe-area uyumlu alt gezinti barı uygulandı.",
      "Mobil Header Entegrasyonu: Üst bar alanını daha kompakt ve sade hale getirerek dikey çalışma alanını artıran ve yeni alt gezinme barıyla kusursuz senkronize olan mobil yerleşim düzeni tamamlandı.",
      "1.7.1 Sürüm Geçiş Altyapısı: Gelecek kararlı sürüm için gerekli tüm sürüm hazırlıkları ve taslak sürüm günlüğü (changelog) modülleri entegre edildi."
    ]
  },
  {
    version: "1.7.0",
    date: "21.07.2026",
    changes: [
      "Arayüz Arka Plan Desen Düzeltmesi: Sol menü / sidebar için seçilen arka plan desenlerinin (örneğin Kristal üçgen deseni) ana uygulama paneline sızması ve buralarda tekrarlayarak Cam Arayüz (Glassmorphism) ve Sıvı Mesh (Aurora Mesh) gibi modern görsel stilleri örtmesi engellendi.",
      "Göz Yormayan Çalışma Deneyimi: Muhasebe tabloları ve finans listeleri arkasındaki desen gürültüsü kaldırılarak çalışma alanının mükemmel temizlikte, yüksek kontrastlı ve son derece okunabilir olması sağlandı.",
      "Storm AI Asistanı Modernizasyonu: Yapay Zeka yüzer butonu daha kompakt, çerçevesiz, modern ve şık bir minimalist tasarıma kavuşturuldu.",
      "Akıllı Konumlandırma: Storm AI asistan butonu, mobil cihazlarda alt gezinme çubuğuyla çakışmaması için 1 cm yukarı kaydırılarak (bottom-20) sağ alt köşeye (right-1.5) konumlandırıldı.",
      "Yapay Zeka Açma / Kapama Desteği: Ayarlar -> Yapay Zeka (AI) Ayarları sekmesi altına asistanı hem bilgisayar hem mobil sürümlerde tamamen açıp kapatabilmeyi sağlayan yeni bir anahtar (Switch) eklendi ve bu tercih tarayıcı belleğine (localStorage) entegre edildi."
    ]
  }
];
export const DEFAULT_SHORTCUTS: KeyboardShortcut[] = [
  { id: 'open_sale', name: 'Yeni Satış Faturası Ekle', category: 'Hızlı İşlemler', key: 's', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'open_purchase', name: 'Yeni Alış Faturası Ekle', category: 'Hızlı İşlemler', key: 'a', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'open_collection', name: 'Yeni Tahsilat Girişi Ekle', category: 'Hızlı İşlemler', key: 't', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'open_payment', name: 'Yeni Ödeme Girişi Ekle', category: 'Hızlı İşlemler', key: 'o', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'add_cari', name: 'Yeni Cari Kartı Ekle', category: 'Hızlı İşlemler', key: 'c', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'add_stock', name: 'Yeni Ürün/Hizmet Ekle', category: 'Hızlı İşlemler', key: 'u', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'nav_dashboard', name: 'Kontrol Paneli\'ne Git', category: 'Modül Navigasyonu', key: '1', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'nav_cariler', name: 'Cariler Modülü\'ne Git', category: 'Modül Navigasyonu', key: '2', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'nav_stoklar', name: 'Stoklar Modülü\'ne Git', category: 'Modül Navigasyonu', key: '3', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'nav_islemler', name: 'İşlemler Modülü\'ne Git', category: 'Modül Navigasyonu', key: '4', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'nav_kasa', name: 'Kasa/Banka Modülü\'ne Git', category: 'Modül Navigasyonu', key: '5', altKey: true, ctrlKey: false, shiftKey: false },
  { id: 'nav_ayarlar', name: 'Ayarlar Modülü\'ne Git', category: 'Modül Navigasyonu', key: '9', altKey: true, ctrlKey: false, shiftKey: false },
];

