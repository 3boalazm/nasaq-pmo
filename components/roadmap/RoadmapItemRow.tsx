'use client';

import React, { useState } from 'react';
import { STATUS_BAR_COLOR, STATUS_META } from './RoadmapStatusBadge';

export interface RoadmapItem {
  id:         string;
  name:       string;
  start:      number;   /* quarter index (0-based) */
  end:        number;
  status:     string;
  color:      string;
  completion: number;   /* 0–100 */
}

interface Props {
  item:        RoadmapItem;
  quarters:    string[];
  lang:        'ar' | 'en';
  nameColW:    number;
  rowIndex:    number;
}

export default function RoadmapItemRow({ item, quarters, lang, nameColW, rowIndex }: Props) {
  const [hoveredQtr, setHoveredQtr] = useState<number | null>(null);
  const isRtl  = lang === 'ar';
  const meta   = STATUS_META[item.status] ?? STATUS_META.planned;
  const barCol = STATUS_BAR_COLOR[item.status] ?? '#9ca3af';

  /* Alternating row background */
  const rowBg = rowIndex % 2 === 0
    ? 'transparent'
    : 'rgba(0,0,0,0.018)';

  return (
    <div style={{
      display:             'grid',
      gridTemplateColumns: `${nameColW}px repeat(${quarters.length}, 1fr)`,
      marginBottom:        4,
      borderRadius:        8,
      background:          rowBg,
      transition:          'background 0.15s',
    }}
      onMouseEnter={e => (e.currentTarget.style.background = 'rgba(59,130,246,0.04)')}
      onMouseLeave={e => (e.currentTarget.style.background = rowBg)}
    >
      {/* ── Name column ── */}
      <div style={{
        display:    'flex',
        alignItems: 'center',
        padding:    '10px 12px',
        gap:        10,
        minWidth:   0,
        borderInlineEnd: '1px solid var(--color-border, #e5e7eb)',
      }}>
        {/* Status dot */}
        <span style={{
          width:        8,
          height:       8,
          borderRadius: '50%',
          background:   barCol,
          flexShrink:   0,
          boxShadow:    `0 0 0 2px ${barCol}30`,
        }} />

        {/* Text */}
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{
            fontSize:     13,
            fontWeight:   600,
            color:        'var(--color-text-primary, #111827)',
            overflow:     'hidden',
            textOverflow: 'ellipsis',
            whiteSpace:   'nowrap',
            lineHeight:   1.3,
            textAlign:    isRtl ? 'right' : 'left',
          }}>
            {item.name}
          </div>
          <div style={{
            display:    'flex',
            alignItems: 'center',
            gap:        6,
            marginTop:  3,
            flexDirection: isRtl ? 'row-reverse' : 'row',
          }}>
            <span style={{
              fontSize:   10,
              fontWeight: 700,
              color:      'var(--color-text-muted, #9ca3af)',
              fontFamily: 'monospace',
            }}>
              {item.id}
            </span>
            <span style={{
              width:        3,
              height:       3,
              borderRadius: '50%',
              background:   'var(--color-text-muted, #d1d5db)',
            }} />
            <span style={{
              fontSize:   10,
              fontWeight: 600,
              color:      meta.color,
              background: meta.bg,
              padding:    '1px 6px',
              borderRadius: 99,
            }}>
              {lang === 'ar' ? meta.ar : meta.en}
            </span>
          </div>
        </div>

        {/* Completion % */}
        <div style={{
          display:       'flex',
          flexDirection: 'column',
          alignItems:    'center',
          flexShrink:    0,
          minWidth:      36,
        }}>
          <span style={{
            fontSize:   12,
            fontWeight: 800,
            color:      barCol,
          }}>
            {item.completion}%
          </span>
          {/* Mini progress bar */}
          <div style={{
            width:        32,
            height:       3,
            borderRadius: 99,
            background:   `${barCol}25`,
            marginTop:    3,
          }}>
            <div style={{
              width:      `${item.completion}%`,
              height:     '100%',
              borderRadius: 99,
              background: barCol,
              transition: 'width 0.4s ease',
            }} />
          </div>
        </div>
      </div>

      {/* ── Quarter cells ── */}
      {quarters.map((q, qi) => {
        const inRange  = qi >= item.start && qi <= item.end;
        const isStart  = qi === item.start;
        const isEnd    = qi === item.end;
        const isMid    = inRange && !isStart && !isEnd;
        const isHovered = hoveredQtr === qi;

        /* Fraction of completion within this quarter cell */
        const rangeLen = item.end - item.start + 1;
        const cellFrac = inRange
          ? Math.max(0, Math.min(1,
              (item.completion / 100) * ((qi - item.start + 1) / rangeLen)
            ))
          : 0;

        /* Border radius — LTR vs RTL aware */
        const br = isRtl
          ? isEnd   ? '8px 0 0 8px'
            : isStart ? '0 8px 8px 0'
            : isMid   ? '0'
            : '6px'
          : isStart ? '8px 0 0 8px'
            : isEnd   ? '0 8px 8px 0'
            : isMid   ? '0'
            : '6px';

        return (
          <div key={q}
            style={{
              height:     44,
              padding:    '6px 2px',
              position:   'relative',
              cursor:     inRange ? 'default' : 'default',
            }}
            onMouseEnter={() => inRange && setHoveredQtr(qi)}
            onMouseLeave={() => setHoveredQtr(null)}
          >
            {inRange && (
              <div style={{
                position:   'relative',
                height:     '100%',
                borderRadius: br,
                background: `${barCol}18`,
                border:     `1px solid ${barCol}35`,
                overflow:   'hidden',
              }}>
                {/* Filled progress */}
                <div style={{
                  position:    'absolute',
                  insetInlineStart: 0,
                  top:         0,
                  bottom:      0,
                  width:       `${cellFrac * 100}%`,
                  background:  `linear-gradient(90deg, ${barCol}70, ${barCol}45)`,
                  transition:  'width 0.5s ease',
                  borderRadius: 'inherit',
                }} />

                {/* Hover tooltip */}
                {isHovered && (
                  <div style={{
                    position:   'absolute',
                    top:        '-30px',
                    left:       '50%',
                    transform:  'translateX(-50%)',
                    background: '#1f2937',
                    color:      '#fff',
                    fontSize:   10,
                    fontWeight: 600,
                    padding:    '3px 8px',
                    borderRadius: 6,
                    whiteSpace: 'nowrap',
                    zIndex:     10,
                    pointerEvents: 'none',
                  }}>
                    {q} · {item.completion}%
                  </div>
                )}

                {/* Quarter label inside start cell */}
                {isStart && (
                  <div style={{
                    position:   'absolute',
                    inset:      0,
                    display:    'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize:   10,
                    fontWeight: 800,
                    color:      barCol,
                    zIndex:     1,
                    pointerEvents: 'none',
                    letterSpacing: '0.02em',
                  }}>
                    {item.completion}%
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
