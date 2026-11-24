'use client';

import React from 'react';

/* ─── Severity metadata — single source of truth ─────────────────── */
export const SEVERITY_META = {
  critical: {
    ar: 'حرج',   en: 'Critical',
    bg: '#fef2f2', border: '#fca5a5', text: '#b91c1c', dot: '#ef4444',
    range: '16–25', score: 16,
  },
  high: {
    ar: 'عالي',  en: 'High',
    bg: '#fff7ed', border: '#fdba74', text: '#c2410c', dot: '#f97316',
    range: '12–15', score: 12,
  },
  medium: {
    ar: 'متوسط', en: 'Medium',
    bg: '#fefce8', border: '#fde047', text: '#a16207', dot: '#eab308',
    range: '6–11', score: 6,
  },
  low: {
    ar: 'منخفض', en: 'Low',
    bg: '#f0fdf4', border: '#86efac', text: '#15803d', dot: '#22c55e',
    range: '1–5', score: 1,
  },
} as const;

export type Severity = keyof typeof SEVERITY_META;

export function getScoreSeverity(score: number): Severity {
  if (score >= 16) return 'critical';
  if (score >= 12) return 'high';
  if (score >= 6)  return 'medium';
  return 'low';
}

interface Props {
  lang: 'ar' | 'en';
}

export default function RiskLegend({ lang }: Props) {
  return (
    <div style={{
      display:    'flex',
      flexWrap:   'wrap',
      gap:        6,
      marginTop:  16,
      paddingTop: 14,
      borderTop:  '1px solid var(--color-border, #f0f0f0)',
      alignItems: 'center',
    }}>
      <span style={{
        fontSize:      11,
        fontWeight:    700,
        color:         'var(--color-text-muted, #9ca3af)',
        marginInlineEnd: 4,
        whiteSpace:    'nowrap',
      }}>
        {lang === 'ar' ? 'مستوى الخطورة' : 'Severity'}:
      </span>

      {(Object.entries(SEVERITY_META) as [Severity, typeof SEVERITY_META.low][]).map(([key, meta]) => (
        <div key={key} style={{
          display:      'flex',
          alignItems:   'center',
          gap:          5,
          padding:      '4px 10px',
          borderRadius: 8,
          background:   meta.bg,
          border:       `1px solid ${meta.border}`,
          fontSize:     11,
          fontWeight:   700,
          color:        meta.text,
          whiteSpace:   'nowrap',
        }}>
          <span style={{
            width:        8,
            height:       8,
            borderRadius: '50%',
            background:   meta.dot,
            flexShrink:   0,
          }} />
          {lang === 'ar' ? meta.ar : meta.en}
          <span style={{ fontWeight:500, opacity:0.65, fontSize:10 }}>
            {meta.range}
          </span>
        </div>
      ))}
    </div>
  );
}
