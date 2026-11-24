'use client';

import React from 'react';
import Link from 'next/link';

interface SectionHeaderProps {
  title:      string;
  subtitle?:  string;
  action?:    { label: string; href: string };
  icon?:      React.ReactNode;
  compact?:   boolean;
}

export default function SectionHeader({
  title, subtitle, action, icon, compact = false,
}: SectionHeaderProps) {
  return (
    <div style={{
      display:        'flex',
      alignItems:     'center',
      justifyContent: 'space-between',
      marginBottom:   compact ? 12 : 16,
      gap:            12,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
        {icon && (
          <div style={{
            width:          32,
            height:         32,
            borderRadius:   9,
            background:     'var(--color-background-secondary, #f8fafc)',
            border:         '1px solid var(--color-border, #e5e7eb)',
            display:        'flex',
            alignItems:     'center',
            justifyContent: 'center',
            color:          'var(--color-text-secondary, #4b5563)',
            flexShrink:     0,
          }}>
            {icon}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <h2 style={{
            fontSize:   15,
            fontWeight: 800,
            color:      'var(--color-text-primary, #111827)',
            margin:     0,
            lineHeight: 1.3,
            overflow:   'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}>
            {title}
          </h2>
          {subtitle && (
            <p style={{
              fontSize: 12,
              color:    'var(--color-text-muted, #9ca3af)',
              margin:   '2px 0 0',
              fontWeight: 500,
            }}>
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {action && (
        <Link href={action.href} style={{
          fontSize:     12,
          fontWeight:   700,
          color:        'var(--color-primary, #2563eb)',
          textDecoration: 'none',
          padding:      '5px 12px',
          borderRadius: 8,
          background:   'rgba(37,99,235,0.07)',
          border:       '1px solid rgba(37,99,235,0.18)',
          whiteSpace:   'nowrap',
          flexShrink:   0,
          transition:   'background 0.14s',
        }}
          onMouseEnter={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(37,99,235,0.12)')}
          onMouseLeave={e => ((e.currentTarget as HTMLElement).style.background = 'rgba(37,99,235,0.07)')}
        >
          {action.label} →
        </Link>
      )}
    </div>
  );
}
