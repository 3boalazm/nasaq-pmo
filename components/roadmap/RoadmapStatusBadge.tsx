'use client';

import React from 'react';

/* ─── Status metadata ──────────────────────────────────────────────── */
export const STATUS_META: Record<string, {
  ar: string;
  en: string;
  color: string;
  bg: string;
  dot: string;
}> = {
  active:    { ar:'نشط',    en:'Active',    color:'#1d4ed8', bg:'#dbeafe', dot:'#3b82f6' },
  completed: { ar:'مكتمل',  en:'Completed', color:'#065f46', bg:'#d1fae5', dot:'#10b981' },
  delayed:   { ar:'متأخر',  en:'Delayed',   color:'#991b1b', bg:'#fee2e2', dot:'#ef4444' },
  on_hold:   { ar:'متوقف',  en:'On Hold',   color:'#92400e', bg:'#fef3c7', dot:'#f59e0b' },
  planned:   { ar:'مخطط',   en:'Planned',   color:'#374151', bg:'#f3f4f6', dot:'#9ca3af' },
};

export const STATUS_BAR_COLOR: Record<string, string> = {
  active:    '#3b82f6',
  completed: '#10b981',
  delayed:   '#ef4444',
  on_hold:   '#f59e0b',
  planned:   '#9ca3af',
};

interface Props {
  status: string;
  lang:   'ar' | 'en';
  size?:  'sm' | 'md';
}

export default function RoadmapStatusBadge({ status, lang, size = 'md' }: Props) {
  const meta = STATUS_META[status] ?? STATUS_META.planned;
  const label = lang === 'ar' ? meta.ar : meta.en;
  const fs = size === 'sm' ? 10 : 11;
  const px = size === 'sm' ? 7  : 9;
  const py = size === 'sm' ? 2  : 3;

  return (
    <span style={{
      display:       'inline-flex',
      alignItems:    'center',
      gap:           5,
      background:    meta.bg,
      color:         meta.color,
      borderRadius:  99,
      padding:       `${py}px ${px}px`,
      fontSize:      fs,
      fontWeight:    600,
      whiteSpace:    'nowrap',
      letterSpacing: '0.01em',
    }}>
      <span style={{
        width:        6,
        height:       6,
        borderRadius: '50%',
        background:   meta.dot,
        flexShrink:   0,
      }} />
      {label}
    </span>
  );
}
