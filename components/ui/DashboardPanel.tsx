'use client';

import React from 'react';

interface DashboardPanelProps {
  children:       React.ReactNode;
  title?:         string;
  subtitle?:      string;
  headerAction?:  React.ReactNode;
  padding?:       number | string;
  noBorder?:      boolean;
  style?:         React.CSSProperties;
  bodyStyle?:     React.CSSProperties;
}

export default function DashboardPanel({
  children, title, subtitle, headerAction,
  padding = 20, noBorder = false, style, bodyStyle,
}: DashboardPanelProps) {
  return (
    <div style={{
      background:   '#fff',
      border:       noBorder ? 'none' : '1px solid var(--color-border, #e5e7eb)',
      borderRadius: 16,
      boxShadow:    '0 1px 6px rgba(0,0,0,0.05)',
      overflow:     'hidden',
      ...style,
    }}>
      {/* Panel header */}
      {(title || headerAction) && (
        <div style={{
          display:        'flex',
          alignItems:     'center',
          justifyContent: 'space-between',
          padding:        '14px 20px',
          borderBottom:   '1px solid var(--color-border, #f0f0f0)',
          gap:            12,
        }}>
          {title && (
            <div>
              <div style={{
                fontSize:   14,
                fontWeight: 800,
                color:      'var(--color-text-primary, #111827)',
                lineHeight: 1.3,
              }}>
                {title}
              </div>
              {subtitle && (
                <div style={{
                  fontSize: 12,
                  color:    'var(--color-text-muted, #9ca3af)',
                  marginTop: 2,
                }}>
                  {subtitle}
                </div>
              )}
            </div>
          )}
          {headerAction && (
            <div style={{ flexShrink: 0 }}>{headerAction}</div>
          )}
        </div>
      )}

      {/* Panel body */}
      <div style={{ padding, ...bodyStyle }}>
        {children}
      </div>
    </div>
  );
}
