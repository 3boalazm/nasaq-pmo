'use client';

/**
 * Sign in — UI v2. Split screen: textured brand side with the hexagon mark and a
 * soft moving accent, and a plain form side. Colors come from the v2 tokens, so
 * the page follows data-theme (light/dark) like the rest of the app.
 */

import React, { useState } from 'react';
import { useAuth } from '@/lib/auth/AuthContext';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { LayoutDashboard, FolderKanban, PackageCheck, FileText, ArrowLeft, ArrowRight, Languages, Mail, KeyRound } from 'lucide-react';
import { Button, Field, Input, Alert, Stagger, Rise, motion, useReducedMotion, EASE } from '@/components/nq';

function Logo({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden>
      <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="rgb(var(--brand))" />
      <polygon points="20,9 30,15 30,25 20,31 10,25 10,15" fill="rgb(var(--accent))" />
      <path d="M15.5 20.5l3 3 6-7" stroke="rgb(var(--brand-strong))" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </svg>
  );
}

export default function LoginPage() {
  const { login, locale, setLocale } = useAuth();
  const router = useRouter();
  const reduce = useReducedMotion();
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
    { Icon: LayoutDashboard, ar: 'لوحة المتابعة التنفيذية', en: 'Executive dashboard' },
    { Icon: FolderKanban,    ar: 'إدارة المشاريع والمحفظة', en: 'Projects & portfolio' },
    { Icon: PackageCheck,    ar: 'التسليمات والقرارات',      en: 'Deliverables & decisions' },
    { Icon: FileText,        ar: 'التقارير التنفيذية',       en: 'Executive reports' },
  ];

  const Back = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div dir={isRtl ? 'rtl' : 'ltr'} className="min-h-screen bg-bg text-ink grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      {/* ── Brand side ── */}
      <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden texture-night text-white m-3 me-0 rounded-card p-10 xl:p-12">
        <motion.div aria-hidden className="absolute -top-32 -end-24 size-[420px] rounded-full bg-accent/25 blur-3xl"
          animate={reduce ? undefined : { scale: [1, 1.15, 1], x: [0, -30, 0], y: [0, 24, 0], opacity: [0.55, 0.85, 0.55] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.div aria-hidden className="absolute -bottom-40 -start-24 size-[360px] rounded-full bg-brand-mid/30 blur-3xl"
          animate={reduce ? undefined : { scale: [1.1, 1, 1.1], opacity: [0.4, 0.7, 0.4] }}
          transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />

        <div className="relative flex items-center gap-3">
          <Logo size={44} />
          <div>
            <div className="font-semibold text-[17px] leading-tight">{isRtl ? 'نسق PMO' : 'Nasaq PMO'}</div>
            <div className="text-[11px] text-accent mt-0.5">{isRtl ? 'من الهدف إلى الأثر' : 'Strategy to impact'}</div>
          </div>
        </div>

        <Stagger className="relative max-w-md">
          <Rise>
            <h2 className="text-[34px] xl:text-[40px] font-semibold leading-[1.2] tracking-tight">
              {isRtl ? <>مرحبًا بك في مساحة عمل <mark className="bg-accent text-accent-ink rounded-lg px-1.5">PMO</mark></> : <>Welcome to your <mark className="bg-accent text-accent-ink rounded-lg px-1.5">PMO</mark> workspace</>}
            </h2>
          </Rise>
          <Rise>
            <p className="text-[13.5px] text-white/65 leading-relaxed mt-4">
              {isRtl
                ? 'منصة متكاملة لمكاتب إدارة المشاريع وفرق التحول الرقمي والتقنية، تربط الاستراتيجية بالتنفيذ.'
                : 'An integrated platform for PMO offices, digital transformation and ICT teams, connecting strategy to execution.'}
            </p>
          </Rise>
          <Rise>
            <div className="text-[11px] text-white/50 mt-8 mb-3">{isRtl ? 'ما ستجده بعد الدخول' : "What you'll access"}</div>
            <div className="grid grid-cols-2 gap-2">
              {features.map(f => (
                <div key={f.en} className="flex items-center gap-2.5 rounded-2xl bg-white/[.07] border border-white/10 backdrop-blur px-3 py-2.5">
                  <span className="grid place-items-center size-8 rounded-xl bg-white/10 text-accent shrink-0"><f.Icon className="size-4" /></span>
                  <span className="text-[12.5px] text-white/85 leading-snug">{isRtl ? f.ar : f.en}</span>
                </div>
              ))}
            </div>
          </Rise>
        </Stagger>

        {/* Compliance badges */}
        <div className="relative flex flex-wrap gap-1.5">
          {['TOGAF', 'NORA', 'PDPL'].map(b => (
            <span key={b} className="h-6 px-2.5 rounded-full border border-white/20 bg-white/10 text-[10.5px] font-medium tracking-wide inline-flex items-center">{b}</span>
          ))}
        </div>
      </aside>

      {/* ── Form side ── */}
      <main className="relative flex flex-col min-h-screen px-5 sm:px-10">
        <div className="flex items-center justify-between gap-3 pt-5">
          <Link href="/" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-full text-[12.5px] text-ink-3 hover:text-ink hover:bg-surface-3 transition-colors">
            <Back className="size-4" />{isRtl ? 'الصفحة الرئيسية' : 'Home'}
          </Link>
          <Button variant="secondary" size="sm" icon={<Languages className="size-3.5" />} onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')}>
            {locale === 'ar' ? 'English' : 'العربية'}
          </Button>
        </div>

        <div className="flex-1 grid place-items-center py-10">
          <motion.div className="w-full max-w-[400px]"
            initial={reduce ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
            <div className="flex items-center gap-2.5 mb-8 lg:hidden">
              <Logo size={36} />
              <div className="font-semibold text-[15px]">{isRtl ? 'نسق PMO' : 'Nasaq PMO'}</div>
            </div>

            <h1 className="text-[30px] font-semibold tracking-tight leading-tight">{isRtl ? 'تسجيل الدخول' : 'Sign in'}</h1>
            <p className="text-[13.5px] text-ink-3 mt-1.5">
              {isRtl ? 'ادخل إلى مساحة عمل PMO الخاصة بمؤسستك' : "Access your organization's PMO workspace"}
            </p>

            <form onSubmit={handleSubmit} className="mt-8 space-y-4">
              <Field label={isRtl ? 'البريد الإلكتروني' : 'Email address'} htmlFor="login-email">
                <div className="relative">
                  <Mail className="absolute start-3.5 top-1/2 -translate-y-1/2 size-4 text-ink-3 pointer-events-none" />
                  <Input id="login-email" type="email" required autoComplete="email" value={email}
                    onChange={e => setEmail(e.target.value)} placeholder="example@company.com" dir="ltr" className="ps-10 h-12" />
                </div>
              </Field>

              <Field label={isRtl ? 'كلمة المرور' : 'Password'} htmlFor="login-password">
                <div className="relative">
                  <KeyRound className="absolute start-3.5 top-1/2 -translate-y-1/2 size-4 text-ink-3 pointer-events-none" />
                  <Input id="login-password" type="password" required autoComplete="current-password" value={password}
                    onChange={e => setPassword(e.target.value)} placeholder="••••••••" dir="ltr" className="ps-10 h-12" />
                </div>
              </Field>

              {error && <Alert tone="bad">{error}</Alert>}

              <Button type="submit" size="lg" loading={loading} className="w-full mt-2">
                {loading
                  ? (isRtl ? 'جارٍ الدخول…' : 'Signing in…')
                  : (isRtl ? 'دخول' : 'Sign in')}
              </Button>
            </form>

            <div className="text-center mt-8 text-[11.5px] text-ink-3 leading-relaxed">
              {isRtl
                ? 'منصة إدارة المحفظة الاستراتيجية · متوافقة مع NORA وTOGAF'
                : 'Portfolio strategy platform · NORA & TOGAF aligned'}
            </div>
            <div className="text-center mt-3">
              <Link href="/" className="inline-flex items-center gap-1 text-[12px] text-ink-3 hover:text-ink transition-colors">
                <Back className="size-3.5" />{isRtl ? 'العودة إلى الصفحة الرئيسية' : 'Back to home'}
              </Link>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
