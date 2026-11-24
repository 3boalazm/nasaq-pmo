'use client';

import React from 'react';

export interface ProgressBarProps {
  /** 0–100 */
  value:        number;
  /** Fill color — defaults to brand blue */
  color?:       string;
  /** Track (background) color */
  trackColor?:  string;
  /** Bar height in px */
  height?:      number;
  /** Show percentage label inline at the end */
  showLabel?:   boolean;
  /** Extra style on the wrapper */
  style?:       React.CSSProperties;
}

export default function ProgressBar({
  value,
  color      = '#2563eb',
  trackColor,
  height     = 6,
  showLabel  = false,
  style,
}: ProgressBarProps) {
  const pct   = Math.max(0, Math.min(100, value));
  const track = trackColor ?? `${color}20`;

  return (
    <div style={{
      display:    'flex',
      alignItems: 'center',
      gap:        showLabel ? 8 : 0,
      width:      '100%',
      ...style,
    }}>
      {/* Track */}
      <div
        dir="ltr"   /* bar fill is always left→right regardless of page RTL */
        style={{
          flex:         1,
          height,
          background:   track,
          borderRadius: 99,
          overflow:     'hidden',
        }}
      >
        {/* Fill */}
        <div style={{
          width:        `${pct}%`,
          height:       '100%',
          borderRadius: 99,
          background:   `linear-gradient(90deg, ${color}, ${color}cc)`,
          transition:   'width 0.4s ease',
        }} />
      </div>

      {/* Label */}
      {showLabel && (
        <span style={{
          fontSize:   11,
          fontWeight: 800,
          color,
          flexShrink: 0,
          minWidth:   30,
          textAlign:  'right',
          fontVariantNumeric: 'tabular-nums',
        }}>
          {pct}%
        </span>
      )}
    </div>
  );
}
