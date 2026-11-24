'use client';

import React from 'react';

interface Props {
  quarters:    string[];
  lang:        'ar' | 'en';
  colLabel:    string;          /* "Project" or "المشروع" */
  nameColW:    number;          /* px width of name column */
  currentQIdx: number;          /* index of current quarter, -1 if none */
}

export default function RoadmapTimelineHeader({
  quarters, lang, colLabel, nameColW, currentQIdx,
}: Props) {
  const isRtl = lang === 'ar';

  return (
    <div style={{
      display:             'grid',
      gridTemplateColumns: `${nameColW}px repeat(${quarters.length}, 1fr)`,
      marginBottom:        8,
      position:            'sticky',
      top:                 0,
      zIndex:              2,
      background:          'var(--color-background-primary, #fff)',
      borderBottom:        '1.5px solid var(--color-border, #e5e7eb)',
      paddingBottom:       8,
    }}>

      {/* Name column label */}
      <div style={{
        padding:    '6px 12px',
        fontSize:   11,
        fontWeight: 700,
        color:      'var(--color-text-muted, #9ca3af)',
        textTransform: 'uppercase',
        letterSpacing: '0.07em',
        textAlign:  isRtl ? 'right' : 'left',
      }}>
        {colLabel}
      </div>

      {/* Quarter cells */}
      {quarters.map((q, i) => {
        const isCurrent = i === currentQIdx;
        const [label, year] = q.split(' ');   /* e.g. "Q2", "2025" */
        return (
          <div key={q} style={{
            textAlign:     'center',
            padding:       '4px 2px',
            margin:        '0 2px',
            borderRadius:  6,
            background:    isCurrent ? 'rgba(59,130,246,0.08)' : 'transparent',
            border:        isCurrent ? '1.5px solid rgba(59,130,246,0.25)' : '1.5px solid transparent',
          }}>
            <div style={{
              fontSize:   12,
              fontWeight: isCurrent ? 800 : 700,
              color:      isCurrent ? '#2563eb' : 'var(--color-text-secondary, #6b7280)',
              lineHeight: 1.2,
            }}>
              {label}
            </div>
            <div style={{
              fontSize: 9.5,
              color:    isCurrent ? '#3b82f6' : 'var(--color-text-muted, #9ca3af)',
              fontWeight: 600,
            }}>
              {year}
            </div>
          </div>
        );
      })}
    </div>
  );
}
