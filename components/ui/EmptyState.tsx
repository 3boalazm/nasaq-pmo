'use client';

import React from 'react';
import Link from 'next/link';

export interface EmptyStateProps {
  /** Emoji or icon character shown above the text */
  icon?:      string;
  /** Primary message */
  title:      string;
  /** Secondary message */
  subtitle?:  string;
  /** Optional CTA link */
  action?:    { label: string; href: string };
  /** Reduces padding for use inside panels */
  compact?:   boolean;
  /** Icon size in px (default: 36 normal / 24 compact) */
  iconSize?:  number;
}

export default function EmptyState({
  icon, title, subtitle, action, compact = false, iconSize,
}: EmptyStateProps) {
  const icoSize  = iconSize ?? (compact ? 24 : 36);
  const padding  = compact ? '24px 16px' : '52px 24px';

  return (
    <div style={{
      display:        'flex',
      flexDirection:  'column',
      alignItems:     'center',
      justifyContent: 'center',
      gap:            8,
      padding,
      textAlign:      'center',
    }}>
      {icon && (
        <div style={{
          fontSize:  icoSize,
          lineHeight: 1,
          opacity:   0.38,
          marginBottom: compact ? 2 : 4,
          userSelect: 'none',
        }}>
          {icon}
        </div>
      )}

      <div style={{
        fontSize:   compact ? 13 : 15,
        fontWeight: 700,
        color:      'var(--color-text-secondary, #4b5563)',
        lineHeight: 1.4,
      }}>
        {title}
      </div>

      {subtitle && (
        <div style={{
          fontSize:  compact ? 12 : 13,
          color:     'var(--color-text-muted, #9ca3af)',
          fontWeight: 500,
          maxWidth:  280,
          lineHeight: 1.5,
        }}>
          {subtitle}
        </div>
      )}

      {action && (
        <Link href={action.href} style={{
          marginTop:    8,
          display:      'inline-block',
          fontSize:     12,
          fontWeight:   700,
          color:        '#2563eb',
          textDecoration: 'none',
          padding:      '6px 16px',
          borderRadius: 8,
          background:   'rgba(37,99,235,0.08)',
          border:       '1px solid rgba(37,99,235,0.20)',
        }}>
          {action.label}
        </Link>
      )}
    </div>
  );
}
