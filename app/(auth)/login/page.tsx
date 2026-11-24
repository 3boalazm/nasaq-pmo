'use client';

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [locale, setLocale] = useState<'ar' | 'en'>('ar');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState('');

  const isRtl = locale === 'ar';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(email, password);
      router.replace('/dashboard');
    } catch {
      setError(isRtl
        ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
        : 'Invalid email or password. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // What users will access after login
  const features = [
    { icon: '📊', ar: 'لوحة المتابعة التنفيذية',  en: 'Executive Dashboard'    },
    { icon: '📋', ar: 'إدارة المشاريع والمحفظة',  en: 'Project & Portfolio'     },
    { icon: '📦', ar: 'التسليمات والقرارات',       en: 'Deliverables & Decisions'},
    { icon: '📄', ar: 'التقارير التنفيذية',        en: 'Executive Reports'       },
  ];

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} style={{
      minHeight: '100vh', display: 'flex',
      background: 'linear-gradient(135deg, #060e44 0%, #0f1f3d 50%, #162847 100%)',
      position: 'relative', overflow: 'hidden',
    }}>
      {/* Background pattern */}
      <div style={{
        position: 'absolute', inset: 0, opacity: .04,
        backgroundImage: 'radial-gradient(circle at 2px 2px, #fff 1px, transparent 0)',
        backgroundSize: '32px 32px',
      }} />
      {/* Gold accent */}
      <div style={{
        position: 'absolute', bottom: -100, right: -100,
        width: 500, height: 500, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(201,152,58,.15) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />
      <div style={{
        position: 'absolute', top: -80, left: -80,
        width: 320, height: 320, borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(201,152,58,.08) 0%, transparent 70%)',
        pointerEvents: 'none',
      }} />

      {/* Language toggle */}
      <button onClick={() => setLocale(l => l === 'ar' ? 'en' : 'ar')} style={{
        position: 'absolute', top: 20, right: isRtl ? 'auto' : 20, left: isRtl ? 20 : 'auto',
        background: 'rgba(255,255,255,.1)', border: '1px solid rgba(255,255,255,.2)',
        color: '#fff', borderRadius: 8, padding: '6px 14px', cursor: 'pointer',
        fontSize: 13, fontWeight: 600, zIndex: 10,
      }}>
        {locale === 'ar' ? 'EN' : 'عر'}
      </button>

      {/* Back to home */}
      <Link href="/" style={{
        position: 'absolute', top: 20, right: isRtl ? 20 : 'auto', left: isRtl ? 'auto' : 20,
        color: 'rgba(255,255,255,.55)', fontSize: 13, textDecoration: 'none',
        display: 'flex', alignItems: 'center', gap: 5, zIndex: 10,
        padding: '6px 12px', borderRadius: 8,
        background: 'rgba(255,255,255,.06)', border: '1px solid rgba(255,255,255,.12)',
        transition: 'color .2s, background .2s',
      }}>
        <span>{isRtl ? '←' : '→'}</span>
        <span>{isRtl ? 'الصفحة الرئيسية' : 'Home'}</span>
      </Link>

      {/* Main layout */}
      <div style={{
        margin: 'auto', display: 'flex', gap: 40, alignItems: 'center',
        width: '100%', maxWidth: 840, padding: '20px 24px',
        flexWrap: 'wrap', justifyContent: 'center',
      }}>

        {/* Left panel: platform info */}
        <div style={{ flex: '1 1 280px', maxWidth: 320, color: '#fff', display: 'flex', flexDirection: 'column', gap: 24 }}>
          {/* Logo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 48, height: 48, borderRadius: 14,
              background: 'linear-gradient(135deg, #0f1f3d, #c9983a)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <svg width={26} height={26} viewBox="0 0 40 40">
                <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="none" stroke="#fff" strokeWidth="1.5" />
                <path d="M16 20l3 3 6-7" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#fff', lineHeight: 1.1 }}>
                {isRtl ? 'منصة تنفيذ PMO' : 'PMO Platform'}
              </div>
              <div style={{ fontSize: 10, color: '#c9983a', fontWeight: 700, letterSpacing: '.08em', marginTop: 2 }}>
                {isRtl ? 'من الهدف إلى الأثر' : 'STRATEGY TO IMPACT'}
              </div>
            </div>
          </div>

          {/* Platform description */}
          <div>
            <h2 style={{ margin: '0 0 10px', fontSize: isRtl ? 22 : 20, fontWeight: 700, lineHeight: 1.3, color: '#fff' }}>
              {isRtl ? 'مرحباً بك في مساحة عمل PMO' : 'Welcome to your PMO Workspace'}
            </h2>
            <p style={{ margin: 0, fontSize: 13, color: 'rgba(255,255,255,.55)', lineHeight: 1.7 }}>
              {isRtl
                ? 'منصة متكاملة لمكاتب إدارة المشاريع وفرق التحول الرقمي والتقنية — تربط الاستراتيجية بالتنفيذ.'
                : 'An integrated platform for PMO offices, digital transformation and ICT teams — connecting strategy to execution.'}
            </p>
          </div>

          {/* Feature list */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <p style={{ margin: '0 0 4px', fontSize: 11, fontWeight: 700, color: '#c9983a', letterSpacing: '.08em' }}>
              {isRtl ? 'ما ستجده بعد الدخول:' : 'WHAT YOU\'LL ACCESS:'}
            </p>
            {features.map((f, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '9px 12px', borderRadius: 9,
                background: 'rgba(255,255,255,.06)',
                border: '1px solid rgba(255,255,255,.08)',
              }}>
                <span style={{ fontSize: 16, flexShrink: 0 }}>{f.icon}</span>
                <span style={{ fontSize: 13, color: 'rgba(255,255,255,.75)', fontWeight: 500 }}>
                  {isRtl ? f.ar : f.en}
                </span>
              </div>
            ))}
          </div>

          {/* Compliance badges */}
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {['TOGAF', 'NORA', 'PDPL'].map(b => (
              <span key={b} style={{
                fontSize: 10, padding: '3px 10px', borderRadius: 99, fontWeight: 700,
                background: 'rgba(201,152,58,.15)', border: '1px solid rgba(201,152,58,.3)',
                color: '#e8b84c', letterSpacing: '.06em',
              }}>{b}</span>
            ))}
          </div>
        </div>

        {/* Right panel: login card */}
        <div style={{
          flex: '0 0 auto', width: '100%', maxWidth: 400,
          padding: '36px 32px', position: 'relative', zIndex: 5,
          background: 'rgba(255,255,255,.97)', borderRadius: 20,
          boxShadow: '0 32px 80px rgba(0,0,0,.4)',
          backdropFilter: 'blur(20px)',
        }}>
          {/* Header */}
          <div style={{ textAlign: 'center', marginBottom: 28 }}>
            <h1 style={{ margin: '0 0 6px', fontSize: 20, fontWeight: 800, color: '#0f1f3d' }}>
              {isRtl ? 'تسجيل الدخول' : 'Sign In'}
            </h1>
            <p style={{ margin: 0, color: '#6b7280', fontSize: 13, lineHeight: 1.5 }}>
              {isRtl
                ? 'ادخل إلى مساحة عمل PMO الخاصة بمؤسستك'
                : 'Access your organisation\'s PMO workspace'}
            </p>
          </div>

          {/* Form */}
          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>
                {isRtl ? 'البريد الإلكتروني' : 'Email Address'}
              </label>
              <input
                type="email" required value={email}
                onChange={e => setEmail(e.target.value)}
                className="form-input"
                placeholder="example@company.com"
                dir="ltr"
                style={{
                  width: '100%', padding: '10px 12px', fontSize: 14,
                  border: '1px solid #e5e7eb', borderRadius: 8,
                  outline: 'none', boxSizing: 'border-box', color: '#111827',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 6, color: '#374151' }}>
                {isRtl ? 'كلمة المرور' : 'Password'}
              </label>
              <input
                type="password" required value={password}
                onChange={e => setPassword(e.target.value)}
                className="form-input"
                placeholder="••••••••"
                dir="ltr"
                style={{
                  width: '100%', padding: '10px 12px', fontSize: 14,
                  border: '1px solid #e5e7eb', borderRadius: 8,
                  outline: 'none', boxSizing: 'border-box', color: '#111827',
                }}
              />
            </div>

            {error && (
              <div style={{
                background: '#fee2e2', border: '1px solid #fca5a5',
                borderRadius: 8, padding: '10px 14px',
                color: '#991b1b', fontSize: 13,
              }}>
                {error}
              </div>
            )}

            <button type="submit" disabled={loading} style={{
              width: '100%', height: 46, fontSize: 15, fontWeight: 700,
              background: loading ? '#9ca3af' : 'linear-gradient(135deg, #0f1f3d, #1a2e50)',
              color: '#fff', border: 'none', borderRadius: 8,
              cursor: loading ? 'not-allowed' : 'pointer',
              marginTop: 4, transition: 'background .2s',
            }}>
              {loading
                ? (isRtl ? 'جارٍ الدخول...' : 'Signing in...')
                : (isRtl ? 'دخول' : 'Sign In')}
            </button>
          </form>

          {/* Footer note */}
          <div style={{ textAlign: 'center', marginTop: 20, fontSize: 11, color: '#9ca3af', lineHeight: 1.6 }}>
            {isRtl
              ? 'منصة إدارة المحفظة الاستراتيجية · محاذاة NORA · TOGAF'
              : 'Portfolio Strategy Platform · NORA & TOGAF Aligned'}
          </div>

          {/* Back to home link */}
          <div style={{ textAlign: 'center', marginTop: 14 }}>
            <Link href="/" style={{
              fontSize: 12, color: '#64748b', textDecoration: 'none',
              display: 'inline-flex', alignItems: 'center', gap: 4,
              padding: '4px 8px', borderRadius: 6, transition: 'color .2s',
            }}>
              <span>←</span>
              <span>{isRtl ? 'العودة للصفحة الرئيسية' : 'Back to home'}</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
