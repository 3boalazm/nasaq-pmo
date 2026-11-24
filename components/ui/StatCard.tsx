'use client';

import React from 'react';
import Link from 'next/link';

interface StatCardProps {
  value:     number | string;
  label:     string;
  sublabel?: string;
  color:     string;
  icon:      React.ReactNode;
  href?:     string;
  loading?:  boolean;
  trend?:    { delta: number; positive?: boolean };
  accent?:   'left' | 'top' | 'bottom';
}

/* ─── Keyframe injected once per component ────────────────────────── */
const SKELETON_CSS = `@keyframes pmo-skeleton{0%,100%{opacity:1}50%{opacity:.4}}`;

function Skeleton() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: SKELETON_CSS }} />
      <div style={{ animation: 'pmo-skeleton 1.5s ease-in-out infinite' }}>
        <div style={{ height: 28, width: 60, background: 'rgba(0,0,0,0.06)', borderRadius: 6, marginBottom: 10 }} />
        <div style={{ height: 12, width: 90, background: 'rgba(0,0,0,0.04)', borderRadius: 4 }} />
      </div>
    </>
  );
}

export default function StatCard({
  value, label, sublabel, color, icon, href, loading, trend, accent = 'left',
}: StatCardProps) {
  const inner = (
    <div style={{
      background:   '#fff',
      border:       '1px solid var(--color-border, #e5e7eb)',
      borderRadius: 14,
      padding:      '20px 22px',
      position:     'relative',
      overflow:     'hidden',
      transition:   'box-shadow 0.16s, transform 0.16s',
      cursor:       href ? 'pointer' : 'default',
      height:       '100%',
      boxSizing:    'border-box',
      display:      'flex',
      flexDirection:'column',
      gap:          4,
    }}
      onMouseEnter={e => {
        if (href) {
          (e.currentTarget as HTMLElement).style.boxShadow = '0 4px 16px rgba(0,0,0,0.09)';
          (e.currentTarget as HTMLElement).style.transform = 'translateY(-2px)';
        }
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLElement).style.boxShadow = 'none';
        (e.currentTarget as HTMLElement).style.transform = 'none';
      }}
    >
      {/* Left accent bar */}
      {accent === 'left' && (
        <div style={{
          position:     'absolute',
          top:          0,
          insetInlineStart: 0,
          width:        4,
          height:       '100%',
          background:   color,
          borderRadius: '4px 0 0 4px',
        }} />
      )}

      {/* Top accent bar */}
      {accent === 'top' && (
        <div style={{
          position:     'absolute',
          top:          0,
          left:         0,
          width:        '100%',
          height:       3,
          background:   `linear-gradient(90deg, ${color}, ${color}88)`,
        }} />
      )}

      {/* Icon */}
      <div style={{
        display:        'flex',
        alignItems:     'center',
        justifyContent: 'space-between',
        marginBottom:   6,
      }}>
        <div style={{
          width:          36,
          height:         36,
          borderRadius:   10,
          background:     `${color}15`,
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'center',
          color,
          fontSize:       16,
          flexShrink:     0,
        }}>
          {icon}
        </div>

        {/* Trend badge */}
        {trend !== undefined && !loading && (
          <span style={{
            fontSize:     11,
            fontWeight:   700,
            color:        trend.delta >= 0
              ? (trend.positive !== false ? '#059669' : '#dc2626')
              : (trend.positive !== false ? '#dc2626' : '#059669'),
            background:   trend.delta >= 0
              ? (trend.positive !== false ? '#d1fae5' : '#fee2e2')
              : (trend.positive !== false ? '#fee2e2' : '#d1fae5'),
            borderRadius: 6,
            padding:      '2px 8px',
          }}>
            {trend.delta >= 0 ? '▲' : '▼'} {Math.abs(trend.delta)}
          </span>
        )}
      </div>

      {/* Value */}
      {loading ? <Skeleton /> : (
        <>
          <div style={{
            fontSize:   28,
            fontWeight: 900,
            color,
            lineHeight: 1.1,
            fontVariantNumeric: 'tabular-nums',
          }}>
            {value}
          </div>
          <div style={{
            fontSize:   12,
            fontWeight: 600,
            color:      'var(--color-text-secondary, #4b5563)',
            marginTop:  2,
          }}>
            {label}
          </div>
          {sublabel && (
            <div style={{
              fontSize: 11,
              color:    'var(--color-text-muted, #9ca3af)',
              marginTop: 1,
            }}>
              {sublabel}
            </div>
          )}
        </>
      )}

      {/* Background watermark circle */}
      <div style={{
        position:   'absolute',
        bottom:     -14,
        insetInlineEnd: -14,
        width:      64,
        height:     64,
        borderRadius:'50%',
        background: `${color}08`,
        pointerEvents: 'none',
      }} />
    </div>
  );

  if (href) {
    return (
      <Link href={href} style={{ textDecoration: 'none', display: 'block', height: '100%' }}>
        {inner}
      </Link>
    );
  }
  return inner;
}
