'use client';

import React from 'react';
import type { Risk } from '@/lib/types';
import RiskMatrixCell from './RiskMatrixCell';
import RiskLegend from './RiskLegend';

/* ─── Axis label dictionaries ────────────────────────────────────── */
const IMPACT_LABELS = {
  ar: ['ضئيل', 'محدود', 'متوسط', 'كبير', 'كارثي'],
  en: ['Minimal', 'Minor', 'Moderate', 'Major', 'Catastrophic'],
};

const PROB_LABELS = {
  ar: ['نادر', 'ضعيف', 'ممكن', 'محتمل', 'مؤكد'],
  en: ['Rare', 'Unlikely', 'Possible', 'Likely', 'Certain'],
};

/* ─── Copy ───────────────────────────────────────────────────────── */
const copy = {
  ar: {
    impact:      'التأثير',
    likelihood:  'الاحتمالية',
    emptyTitle:  'لا توجد مخاطر مسجلة',
    emptyDesc:   'لم يتم تسجيل أي مخاطر في هذا المشروع بعد',
    levelLow:    'منخفض',
    levelMed:    'متوسط',
    levelHigh:   'عالي',
    levelCrit:   'حرج',
  },
  en: {
    impact:      'Impact',
    likelihood:  'Likelihood',
    emptyTitle:  'No risks recorded',
    emptyDesc:   'No risks have been registered yet',
    levelLow:    'Low',
    levelMed:    'Medium',
    levelHigh:   'High',
    levelCrit:   'Critical',
  },
} as const;

interface Props {
  risks: Risk[];
  lang:  'ar' | 'en';
}

/* ─── Left probability label column ─────────────────────────────── */
function ProbLabel({ p, label }: { p: number; label: string }) {
  return (
    <div style={{
      display:        'flex',
      flexDirection:  'column',
      alignItems:     'center',
      justifyContent: 'center',
      gap:            2,
      padding:        '0 4px',
    }}>
      <span style={{
        fontSize:   12,
        fontWeight: 800,
        color:      'var(--color-text-secondary, #374151)',
        lineHeight: 1,
      }}>
        {p}
      </span>
      <span style={{
        fontSize:   8,
        fontWeight: 500,
        color:      'var(--color-text-muted, #9ca3af)',
        textAlign:  'center',
        lineHeight: 1.25,
        maxWidth:   36,
        wordBreak:  'break-word',
      }}>
        {label}
      </span>
    </div>
  );
}

/* ─── Main component ─────────────────────────────────────────────── */
export default function ModernRiskHeatmap({ risks, lang }: Props) {
  const t      = copy[lang];
  const isEmpty = risks.length === 0;

  /* ── Empty state ── */
  if (isEmpty) {
    return (
      <div style={{
        display:        'flex',
        flexDirection:  'column',
        alignItems:     'center',
        justifyContent: 'center',
        gap:            10,
        padding:        '52px 20px',
        color:          'var(--color-text-muted, #9ca3af)',
      }}>
        <div style={{ fontSize: 38, opacity: 0.35 }}>🎯</div>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{t.emptyTitle}</div>
        <div style={{ fontSize: 12, opacity: 0.75 }}>{t.emptyDesc}</div>
      </div>
    );
  }

  /* ── Matrix always LTR — axes are directional constants ── */
  return (
    <div dir="ltr">

      {/* ── Impact axis title ── */}
      <div style={{
        display:         'flex',
        paddingInlineStart: 52,
        marginBottom:    6,
      }}>
        <div style={{
          flex:          1,
          textAlign:     'center',
          fontSize:      10,
          fontWeight:    800,
          color:         'var(--color-text-muted, #6b7280)',
          letterSpacing: '0.07em',
          textTransform: 'uppercase',
        }}>
          {t.impact} →
        </div>
      </div>

      {/* ── Axes + matrix body ── */}
      <div style={{ display: 'flex', gap: 6, alignItems: 'stretch' }}>

        {/* Likelihood axis title — rotated */}
        <div style={{
          width:          20,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          flexShrink:     0,
        }}>
          <span style={{
            writingMode:   'vertical-rl',
            transform:     'rotate(180deg)',
            fontSize:      10,
            fontWeight:    800,
            color:         'var(--color-text-muted, #6b7280)',
            letterSpacing: '0.07em',
            textTransform: 'uppercase',
            whiteSpace:    'nowrap',
          }}>
            ↑ {t.likelihood}
          </span>
        </div>

        {/* Probability labels + grid rows */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>

          {/* Impact number + description header */}
          <div style={{
            display:             'grid',
            gridTemplateColumns: '44px repeat(5,1fr)',
            gap:                 4,
          }}>
            <div /> {/* empty corner */}
            {[1,2,3,4,5].map((i, idx) => (
              <div key={i} style={{ textAlign: 'center', padding: '0 2px' }}>
                <div style={{
                  fontSize:   13,
                  fontWeight: 800,
                  color:      'var(--color-text-secondary, #111827)',
                  lineHeight: 1.2,
                }}>
                  {i}
                </div>
                <div style={{
                  fontSize:   8,
                  fontWeight: 500,
                  color:      'var(--color-text-muted, #9ca3af)',
                  marginTop:  2,
                  lineHeight: 1.25,
                }}>
                  {IMPACT_LABELS[lang][idx]}
                </div>
              </div>
            ))}
          </div>

          {/* Data rows: P5 down to P1 */}
          {[5,4,3,2,1].map((p, pidx) => (
            <div key={p} style={{
              display:             'grid',
              gridTemplateColumns: '44px repeat(5,1fr)',
              gap:                 4,
            }}>
              <ProbLabel p={p} label={PROB_LABELS[lang][4 - pidx]} />

              {[1,2,3,4,5].map(i => {
                const cellRisks = risks.filter(r => r.probability === p && r.impact === i);
                return (
                  <RiskMatrixCell
                    key={i}
                    probability={p}
                    impact={i}
                    risks={cellRisks}
                    lang={lang}
                  />
                );
              })}
            </div>
          ))}

        </div>
      </div>

      {/* ── Legend ── */}
      <RiskLegend lang={lang} />
    </div>
  );
}
