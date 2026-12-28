import React from 'react';
import { logError } from '../utils/errorLogger';

interface WinterAtmosphereProps {
  active: boolean;
}

interface SnowflakeSpec {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  drift: string;
  opacity: number;
  color: string;
}

// Kar beyazı açık zeminde net ama göz yormadan görünen buz mavisi, açık nane ve kırmızı-altın kış kristalleri
const SNOWFLAKES: SnowflakeSpec[] = [
  { id: 1, left: '4%', size: 14, duration: '15s', delay: '-2s', drift: '18px', opacity: 0.72, color: '#7dd3fc' },
  { id: 2, left: '11%', size: 10, duration: '19s', delay: '-9s', drift: '-14px', opacity: 0.62, color: '#93c5fd' },
  { id: 3, left: '18%', size: 16, duration: '14s', delay: '-5s', drift: '20px', opacity: 0.68, color: '#86efac' },
  { id: 4, left: '25%', size: 11, duration: '21s', delay: '-13s', drift: '-16px', opacity: 0.58, color: '#7dd3fc' },
  { id: 5, left: '33%', size: 13, duration: '17s', delay: '-3s', drift: '15px', opacity: 0.55, color: '#fca5a5' },
  { id: 6, left: '41%', size: 15, duration: '16s', delay: '-11s', drift: '-18px', opacity: 0.66, color: '#93c5fd' },
  { id: 7, left: '49%', size: 11, duration: '22s', delay: '-7s', drift: '14px', opacity: 0.6, color: '#7dd3fc' },
  { id: 8, left: '57%', size: 16, duration: '15.5s', delay: '-14s', drift: '-20px', opacity: 0.65, color: '#86efac' },
  { id: 9, left: '64%', size: 12, duration: '18.5s', delay: '-4s', drift: '16px', opacity: 0.58, color: '#fcd34d' },
  { id: 10, left: '72%', size: 15, duration: '14.5s', delay: '-10s', drift: '-15px', opacity: 0.7, color: '#7dd3fc' },
  { id: 11, left: '79%', size: 10, duration: '20s', delay: '-16s', drift: '18px', opacity: 0.56, color: '#fca5a5' },
  { id: 12, left: '86%', size: 17, duration: '13.5s', delay: '-6s', drift: '-19px', opacity: 0.72, color: '#93c5fd' },
  { id: 13, left: '93%', size: 12, duration: '17.5s', delay: '-12s', drift: '15px', opacity: 0.64, color: '#86efac' },
  { id: 14, left: '97%', size: 14, duration: '19.5s', delay: '-1s', drift: '-14px', opacity: 0.66, color: '#7dd3fc' },
];

/**
 * Yılbaşı tasarım stili etkinleştirildiğinde kar beyazı zemin üzerinde
 * nazikçe süzülen 6 köşeli kristal kar taneleri.
 * pointer-events: none ile tıklamaları engellemez; yazdırmada ve reduced-motion'da kapanır.
 */
export const WinterAtmosphere: React.FC<WinterAtmosphereProps> = ({ active }) => {
  if (!active) return null;

  try {
    return (
      <div className="yilbasi-snow-layer" aria-hidden="true">
        {SNOWFLAKES.map((flake) => (
          <svg
            key={flake.id}
            className="yilbasi-flake"
            viewBox="0 0 24 24"
            width={flake.size}
            height={flake.size}
            style={{
              left: flake.left,
              animationDuration: flake.duration,
              animationDelay: flake.delay,
              ['--flake-drift' as string]: flake.drift,
              ['--flake-opacity' as string]: flake.opacity,
            }}
          >
            <g stroke={flake.color} strokeWidth="1.9" strokeLinecap="round" fill="none">
              <line x1="12" y1="2" x2="12" y2="22" />
              <line x1="3.34" y1="7" x2="20.66" y2="17" />
              <line x1="20.66" y1="7" x2="3.34" y2="17" />
              <path d="M9.5 4.8 L12 7.2 L14.5 4.8" />
              <path d="M9.5 19.2 L12 16.8 L14.5 19.2" />
            </g>
            <circle cx="12" cy="12" r="1.8" fill={flake.color} />
          </svg>
        ))}
      </div>
    );
  } catch (err) {
    logError(err instanceof Error ? err : new Error(String(err)), 'WinterAtmosphere.render');
    return null;
  }
};
