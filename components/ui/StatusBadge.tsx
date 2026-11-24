'use client';

import React from 'react';

export interface StatusBadgeProps {
  /** Resolved display label (caller handles ar/en) */
  label:      string;
  /** Text + dot color */
  color:      string;
  /** Background fill */
  bg:         string;
  /** Optional dot override — defaults to `color` */
  dotColor?:  string;
  /** Whether to show the dot indicator */
  dot?:       boolean;
  /** sm = compact (10px), md = standard (11px), lg = prominent (12px) */
  size?:      'sm' | 'md' | 'lg';
  /** Extra inline style overrides */
  style?:     React.CSSProperties;
}

const SIZE_MAP = {
  sm: { fontSize: 10, px: 7,  py: 2, dotSize: 5 },
  md: { fontSize: 11, px: 9,  py: 3, dotSize: 6 },
  lg: { fontSize: 12, px: 11, py: 4, dotSize: 7 },
} as const;

export default function StatusBadge({
  label, color, bg, dotColor, dot = true, size = 'md', style,
}: StatusBadgeProps) {
  const s = SIZE_MAP[size];

  return (
    <span style={{
      display:       'inline-flex',
      alignItems:    'center',
      gap:           dot ? 5 : 0,
      background:    bg,
      color,
      borderRadius:  99,
      padding:       `${s.py}px ${s.px}px`,
      fontSize:      s.fontSize,
      fontWeight:    700,
      whiteSpace:    'nowrap',
      letterSpacing: '0.01em',
      lineHeight:    1.3,
      ...style,
    }}>
      {dot && (
        <span style={{
          width:        s.dotSize,
          height:       s.dotSize,
          borderRadius: '50%',
          background:   dotColor ?? color,
          flexShrink:   0,
        }} />
      )}
      {label}
    </span>
  );
}
