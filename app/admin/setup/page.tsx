'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { bootstrapProfile } from '@/lib/services/adminService';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { UserRole } from '@/lib/types';
import { ShieldCheck, CircleCheckBig, TriangleAlert, Info } from 'lucide-react';
import { BootScreen } from '@/components/shell/Shell';
import { Card, Button, Field, Input, Select, Alert, PillTabs, Rise, Stagger } from '@/components/nq';

// Filled from the invitation (userSetupTokens/{email}); empty until it loads.
const ORG_ID_DEFAULT = '';

const ROLES: { value: UserRole; ar: string; en: string }[] = [
  { value: 'org_admin',      ar: 'مدير النظام',    en: 'Org Admin' },
  { value: 'pmo_director',   ar: 'مدير PMO',       en: 'PMO Director' },
  { value: 'platform_admin', ar: 'مدير المنصة',    en: 'Platform Admin' },
  { value: 'consultant',     ar: 'مستشار',         en: 'Consultant' },
  { value: 'project_manager',ar: 'مدير مشروع',    en: 'Project Manager' },
];

export default function AdminSetupPage() {
  const { user, profile, isLoading } = useAuth();
  const router = useRouter();

  const [form, setForm] = useState({
    displayName:   '',
    displayNameEn: '',
    orgId:         ORG_ID_DEFAULT,
    role:          'org_admin' as UserRole,
    locale:        'ar' as 'ar' | 'en',
  });
  const [saving,    setSaving]    = useState(false);
  const [error,     setError]     = useState<string | null>(null);
  const [success,   setSuccess]   = useState(false);
  const [hasToken,  setHasToken]  = useState(false);
  const [tokenNote, setTokenNote] = useState('');

  // If already has orgId, redirect away
  useEffect(() => {
    if (!isLoading && profile?.orgId) {
      router.replace('/dashboard');
    }
  }, [profile, isLoading, router]);

  // Not logged in → go to login
  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [user, isLoading, router]);

  // Check for invite token pre-fill
  useEffect(() => {
    if (!user?.email) return;
    getDoc(doc(db, 'userSetupTokens', user.email))
      .then(snap => {
        if (!snap.exists()) return;
        const data = snap.data();
        const inviteOrgId = (data.orgId as string) || '';
        const inviteRole  = (data.role  as UserRole) || 'consultant';
        const inviteName  = (data.displayName as string) || '';
        setForm(f => ({
          ...f,
          orgId:       inviteOrgId || f.orgId,
          role:        inviteRole,
          displayName: inviteName || f.displayName,
        }));
        setHasToken(true);
        setTokenNote(
          form.locale === 'ar'
            ? `تمت دعوتك من قِبل مدير النظام، وعُبّئت بياناتك تلقائيًا`
            : `You have been invited by a system administrator — details pre-filled`
        );
      })
      .catch(() => { /* no token is fine */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.email]);

  if (isLoading) return <FullPageLoader />;
  if (!user) return null;
  if (profile?.orgId) return null; // redirecting

  const isAr = form.locale === 'ar';

  async function handleSubmit() {
    // Role and organisation come from an admin's invite (the Firestore rules
    // reject anything else), so there is nothing to submit without one.
    if (!hasToken) {
      setError(isAr
        ? 'تحتاج إلى دعوة من مدير النظام قبل المتابعة. اطلب منه دعوتك باستخدام هذا البريد الإلكتروني.'
        : 'You need an invitation from an administrator first. Ask them to invite this email.');
      return;
    }
    if (!form.displayName.trim()) {
      setError(isAr ? 'الاسم بالعربية مطلوب' : 'Arabic name is required');
      return;
    }
    if (!form.orgId.trim()) {
      setError(isAr ? 'معرّف المؤسسة مطلوب' : 'Organisation ID is required');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await bootstrapProfile({
        userId:        user!.uid,
        email:         user!.email ?? '',
        displayName:   form.displayName.trim(),
        displayNameEn: form.displayNameEn.trim() || form.displayName.trim(),
        orgId:         form.orgId.trim(),
        role:          form.role,
        locale:        form.locale,
      });
      // Consume invite token if present
      if (hasToken && user!.email) {
        try { await deleteDoc(doc(db, 'userSetupTokens', user!.email)); } catch { /* ok */ }
      }
      setSuccess(true);
      // AuthContext will pick up the new profile via onSnapshot; redirect after a moment
      setTimeout(() => router.push(hasToken ? '/dashboard' : '/seed'), 1800);
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="min-h-screen grid place-items-center px-4 py-10">
      <Stagger className="w-full max-w-[520px]">

        {/* Logo */}
        <Rise className="text-center mb-8">
          <div className="inline-flex items-center gap-3 mb-2">
            <svg viewBox="0 0 40 40" width={44} height={44} aria-hidden>
              <polygon points="20,2 36,11 36,29 20,38 4,29 4,11" fill="rgb(var(--brand))" />
              <polygon points="20,9 30,15 30,25 20,31 10,25 10,15" fill="rgb(var(--accent))" />
            </svg>
            <div className="text-start">
              <div className="text-[16px] font-semibold text-ink">نسق PMO</div>
              <div className="text-[11.5px] text-brand font-medium">من الهدف إلى الأثر</div>
            </div>
          </div>
          <h1 className="text-[26px] font-semibold tracking-tight text-ink mt-4">
            {isAr ? 'إعداد حساب المسؤول' : 'Admin account setup'}
          </h1>
          <p className="text-[13px] text-ink-3 mt-1.5 leading-relaxed">
            {isAr
              ? <>تم تسجيل الدخول باسم: <span dir="ltr" className="num text-ink-2">{user.email}</span>. يُرجى استكمال ملف حسابك.</>
              : <>Signed in as <span className="num text-ink-2">{user.email}</span> — please complete your profile</>}
          </p>
        </Rise>

        {/* Invite token banner */}
        {hasToken && tokenNote && (
          <Rise className="mb-4">
            <Alert tone="ok" icon={<CircleCheckBig className="size-4" />}>{tokenNote}</Alert>
          </Rise>
        )}

        {/* Card */}
        <Rise>
          <Card className="p-6 sm:p-7 shadow-lift">
            {success ? (
              <div className="text-center py-6">
                <span className="inline-grid place-items-center size-14 rounded-2xl bg-ok/12 text-ok mb-4"><CircleCheckBig className="size-7" /></span>
                <h2 className="text-[18px] font-semibold text-ok">
                  {isAr ? 'تم إنشاء الحساب بنجاح' : 'Profile created successfully!'}
                </h2>
                <p className="text-[13px] text-ink-3 mt-1.5">
                  {isAr ? 'جارٍ توجيهك إلى صفحة البيانات التجريبية…' : 'Redirecting to seed data setup...'}
                </p>
              </div>
            ) : (
              <>
                {/* Language toggle */}
                <div className="flex items-center justify-between gap-3 mb-6">
                  <span className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2"><ShieldCheck className="size-4 text-brand" />{isAr ? 'بيانات الحساب' : 'Account details'}</span>
                  <PillTabs<'ar' | 'en'> size="sm" value={form.locale} onChange={l => setForm(f => ({ ...f, locale: l }))} items={[
                    { key: 'ar', label: 'العربية' },
                    { key: 'en', label: 'English' },
                  ]} />
                </div>

                <div className="flex flex-col gap-4">
                  {/* Display Name AR */}
                  <Field label={isAr ? 'الاسم بالعربية' : 'Arabic name'} required>
                    <Input
                      dir="rtl"
                      value={form.displayName}
                      onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))}
                      placeholder="أحمد بدير"
                    />
                  </Field>

                  {/* Display Name EN */}
                  <Field label={isAr ? 'الاسم بالإنجليزية' : 'English name'}>
                    <Input
                      dir="ltr"
                      value={form.displayNameEn}
                      onChange={e => setForm(f => ({ ...f, displayNameEn: e.target.value }))}
                      placeholder="Ahmed Bedeer"
                    />
                  </Field>

                  {/* Org ID */}
                  <Field label={isAr ? 'معرّف المؤسسة' : 'Organisation ID'} required hint={isAr ? 'يُحدَّد من الدعوة التي وصلتك' : 'Set by your invitation'}>
                    <Input
                      dir="ltr"
                      value={form.orgId}
                      readOnly
                      aria-readonly="true"
                      className="num bg-surface-2 text-ink-2"
                    />
                  </Field>

                  {/* Role */}
                  <Field label={isAr ? 'الدور الوظيفي' : 'Role'} required>
                    <Select
                      value={form.role}
                      disabled
                      aria-describedby="role-from-invite"
                    >
                      {ROLES.map(r => (
                        <option key={r.value} value={r.value}>
                          {isAr ? r.ar : r.en}
                        </option>
                      ))}
                      {!ROLES.some(r => r.value === form.role) && (
                        <option value={form.role}>{form.role}</option>
                      )}
                    </Select>
                    <p id="role-from-invite" className="text-[11.5px] text-ink-3 mt-1.5">
                      {isAr ? 'يحدّد مدير النظام دورك في الدعوة' : 'Your role is set by the administrator in the invitation'}
                    </p>
                  </Field>

                  {/* Error */}
                  {error && <Alert tone="bad" icon={<TriangleAlert className="size-4" />}>{error}</Alert>}

                  {/* Info box */}
                  <Alert tone="info" icon={<Info className="size-4" />}>
                    <strong>{isAr ? 'ملاحظة:' : 'Note:'}</strong>{' '}
                    {isAr
                      ? 'يُنفَّذ هذا الإعداد مرة واحدة، ويُنشئ ملف حسابك في قاعدة البيانات. بعد الإنشاء ستُحوَّل إلى صفحة البيانات التجريبية.'
                      : 'This setup runs once and creates your user profile in the database. After creation you will be redirected to the seed data page.'}
                  </Alert>

                  {/* Submit */}
                  <Button size="lg" className="mt-1 w-full" onClick={handleSubmit} disabled={saving} loading={saving}>
                    {saving
                      ? (isAr ? 'جارٍ الحفظ…' : 'Saving...')
                      : (isAr ? 'إنشاء الحساب والمتابعة' : 'Create profile & continue')}
                  </Button>
                </div>
              </>
            )}
          </Card>
        </Rise>

        {/* Footer note */}
        <Rise>
          <p className="text-center mt-5 text-[12px] text-ink-3">
            {isAr
              ? 'بعد الإنشاء يمكنك إدارة المستخدمين الآخرين من صفحة الإدارة'
              : 'After setup you can manage other users from the Admin panel'}
          </p>
        </Rise>
      </Stagger>
    </div>
  );
}

function FullPageLoader() {
  return <BootScreen />;
}
