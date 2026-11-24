'use client';

import React, { useState } from 'react';
import { SEVERITY_META, getScoreSeverity } from './RiskLegend';
import type { Risk } from '@/lib/types';

interface Props {
  probability: number;
  impact:      number;
  risks:       Risk[];
  lang:        'ar' | 'en';
}

const MAX_VISIBLE_CHIPS = 3;

export default function RiskMatrixCell({ probability, impact, risks, lang }: Props) {
  const [hovered, setHovered] = useState(false);

  const score    = probability * impact;
  const severity = getScoreSeverity(score);
  const meta     = SEVERITY_META[severity];
  const isEmpty  = risks.length === 0;
  const overflow = risks.length > MAX_VISIBLE_CHIPS;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position:      'relative',
        minHeight:     64,
        borderRadius:  8,
        background:    isEmpty
          ? 'rgba(0,0,0,0.025)'
          : hovered ? `${meta.bg}` : meta.bg,
        border:        isEmpty
          ? '1px dashed rgba(0,0,0,0.09)'
          : `1.5px solid ${meta.border}`,
        transition:    'box-shadow 0.14s, transform 0.14s',
        boxShadow:     hovered && !isEmpty
          ? `0 4px 12px ${meta.dot}28`
          : 'none',
        transform:     hovered && !isEmpty ? 'translateY(-1px)' : 'none',
        display:       'flex',
        flexDirection: 'column',
        gap:           2,
        padding:       '5px 4px 4px',
        overflow:      'hidden',
        cursor:        isEmpty ? 'default' : 'pointer',
      }}
    >
      {/* Score label — top right */}
      <div style={{
        position:   'absolute',
        top:        4,
        right:      4,
        fontSize:   8,
        fontWeight: 900,
        lineHeight: 1,
        color:      isEmpty
          ? 'rgba(0,0,0,0.12)'
          : `${meta.text}80`,
        fontFamily: 'monospace',
      }}>
        {score}
      </div>

      {/* Risk count badge — top left */}
      {!isEmpty && (
        <div style={{
          position:       'absolute',
          top:            4,
          left:           4,
          width:          18,
          height:         18,
          borderRadius:   '50%',
          background:     meta.dot,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          fontSize:       9,
          fontWeight:     900,
          color:          '#fff',
          boxShadow:      `0 1px 4px ${meta.dot}55`,
          flexShrink:     0,
          zIndex:         1,
        }}>
          {risks.length}
        </div>
      )}

      {/* Spacer for badge row */}
      {!isEmpty && <div style={{ height: 20 }} />}

      {/* Risk ref chips */}
      {risks.slice(0, MAX_VISIBLE_CHIPS).map(r => (
        <div
          key={r.id}
          title={lang === 'ar'
            ? (r.description?.ar ?? r.ref ?? r.id)
            : (r.description?.en ?? r.description?.ar ?? r.ref ?? r.id)
          }
          style={{
            background:   'rgba(255,255,255,0.82)',
            borderRadius: 4,
            padding:      '2px 4px',
            fontSize:     9,
            fontWeight:   700,
            color:        meta.text,
            overflow:     'hidden',
            textOverflow: 'ellipsis',
            whiteSpace:   'nowrap',
            boxShadow:    '0 1px 2px rgba(0,0,0,0.06)',
            border:       `1px solid ${meta.border}`,
          }}
        >
          {r.ref ?? r.id.slice(0, 5)}
        </div>
      ))}

      {/* Overflow indicator */}
      {overflow && (
        <div style={{
          fontSize:   8,
          fontWeight: 700,
          color:      meta.text,
          opacity:    0.7,
          textAlign:  'center',
          paddingTop: 1,
        }}>
          +{risks.length - MAX_VISIBLE_CHIPS}
        </div>
      )}
    </div>
  );
}
