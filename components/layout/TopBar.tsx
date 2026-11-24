'use client';

import React from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import type { Locale } from '@/lib/types';

interface TopBarProps {
  locale: Locale;
  onLocaleChange: (l: Locale) => void;
  pageTitle: { ar: string; en: string };
  onMenuToggle?: () => void;
}

export default function TopBar({ locale, onLocaleChange, pageTitle, onMenuToggle }: TopBarProps) {
  const { profile } = useAuth();
  const isAr = locale === 'ar';

  return (
    <header className="topbar" style={{
      display: 'flex', alignItems: 'center', gap: 16,
      padding: '0 28px',
      background: 'var(--color-bg-topbar)',
      borderBottom: '1px solid var(--color-border)',
      boxShadow: '0 1px 0 var(--color-border)',
    }}>

      {/* Mobile menu */}
      <button className="md-hidden" onClick={onMenuToggle} style={{
        background: 'none', border: 'none', cursor: 'pointer',
        color: 'var(--color-text-muted)', padding: 6, borderRadius: 8, display: 'none',
      }}>
        <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {/* Page Title — display font */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <h1 style={{
          margin: 0,
          fontSize: 18, fontWeight: 700, lineHeight: 1.2,
          color: 'var(--navy-mid)',
          fontFamily: isAr ? 'var(--font-display-ar)' : 'var(--font-display-en)',
          fontStyle: isAr ? 'normal' : 'italic',
          whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
        }}>
          {isAr ? pageTitle.ar : pageTitle.en}
        </h1>
        {profile?.orgId && (
          <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 1, display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{
              display: 'inline-block', width: 5, height: 5, borderRadius: '50%',
              background: 'var(--gold)', animation: 'pulseDot 2s ease-in-out infinite',
            }} />
            <span>{isAr ? 'المنظمة' : 'Org'}:</span>
            <span style={{ color: 'var(--gold)', fontWeight: 600 }}>{profile.orgId}</span>
          </div>
        )}
      </div>

      {/* Search */}
      <div style={{ position: 'relative', flexShrink: 0 }}>
        <svg style={{
          position: 'absolute', top: '50%', transform: 'translateY(-50%)',
          [isAr ? 'right' : 'left']: 10,
          color: 'var(--color-text-muted)', pointerEvents: 'none',
        }} width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          <circle cx="11" cy="11" r="8" /><path d="m21 21-4.35-4.35" />
        </svg>
        <input
          type="text"
          placeholder={isAr ? 'بحث...' : 'Search...'}
          className="form-input"
          style={{
            width: 200,
            paddingInlineStart: 32,
            fontSize: 13, height: 36,
            background: 'var(--color-bg)',
            border: '1px solid var(--color-border)',
            borderRadius: 9,
          }}
        />
      </div>

      {/* Notifications bell */}
      <button style={{
        position: 'relative', background: 'none', border: 'none',
        cursor: 'pointer', color: 'var(--color-text-muted)',
        width: 36, height: 36, borderRadius: 9,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background .15s, color .15s',
      }}
        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.background = 'var(--gold-glow)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--gold)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.background = 'none'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-muted)'; }}
      >
        <svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}>
          <path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
        <span style={{
          position: 'absolute', top: 7, insetInlineEnd: 7,
          width: 7, height: 7, borderRadius: '50%',
          background: '#dc2626', border: '1.5px solid #fff',
        }} />
      </button>

      {/* Language toggle */}
      <button
        onClick={() => onLocaleChange(locale === 'ar' ? 'en' : 'ar')}
        style={{
          display: 'flex', alignItems: 'center', gap: 5,
          background: 'var(--color-bg)',
          border: '1px solid var(--color-border)',
          borderRadius: 8, padding: '5px 12px',
          cursor: 'pointer', fontSize: 12, fontWeight: 700,
          color: 'var(--color-text-secondary)',
          transition: 'all .15s', letterSpacing: '.04em',
        }}
        onMouseEnter={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--gold-border)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--gold)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--color-border)'; (e.currentTarget as HTMLButtonElement).style.color = 'var(--color-text-secondary)'; }}
      >
        <span style={{ fontSize: 14 }}>{locale === 'ar' ? '🇸🇦' : '🇺🇸'}</span>
        <span>{locale === 'ar' ? 'EN' : 'عر'}</span>
      </button>

      {/* User avatar */}
      <div style={{
        width: 34, height: 34, borderRadius: '50%',
        background: 'linear-gradient(135deg, var(--navy-mid), var(--navy-light))',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        color: 'var(--gold)', fontSize: 13, fontWeight: 800, cursor: 'pointer',
        flexShrink: 0,
        border: '2px solid var(--gold-border)',
        transition: 'border-color .15s, box-shadow .15s',
        fontFamily: 'var(--font-display-ar)',
      }}
        onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--gold)'; (e.currentTarget as HTMLDivElement).style.boxShadow = '0 0 0 3px var(--gold-glow)'; }}
        onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.borderColor = 'var(--gold-border)'; (e.currentTarget as HTMLDivElement).style.boxShadow = 'none'; }}
        title={profile?.displayName ?? profile?.email ?? ''}
      >
        {profile?.displayName?.[0]?.toUpperCase() || profile?.email?.[0]?.toUpperCase() || 'U'}
      </div>
    </header>
  );
}
