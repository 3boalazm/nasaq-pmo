'use client';

export const dynamic = 'force-dynamic';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { bootstrapProfile } from '@/lib/services/adminService';
import { doc, getDoc, deleteDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { UserRole } from '@/lib/types';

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
            ? `تمت دعوتك من قِبل مدير النظام — تم تعبئة البيانات تلقائياً`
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
        ? 'محتاج دعوة من مدير النظام قبل ما تكمّل. اطلب منه يدعوك بنفس الإيميل ده.'
        : 'You need an invitation from an administrator first. Ask them to invite this email.');
      return;
    }
    if (!form.displayName.trim()) {
      setError(isAr ? 'الاسم بالعربي مطلوب' : 'Arabic name is required');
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
    <div dir={isAr ? 'rtl' : 'ltr'} style={{
      minHeight: '100vh', background: '#f4f6fb',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      padding: '24px',
      fontFamily: isAr ? "'Noto Kufi Arabic',sans-serif" : "'Plus Jakarta Sans',sans-serif",
    }}>
      <div style={{ width: '100%', maxWidth: 520 }}>

        {/* Logo */}
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <div style={{ width: 44, height: 44, borderRadius: 12, background: 'linear-gradient(135deg,#0f1f3d,#1e3a6e)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke="#c9983a" strokeWidth={2}>
                <path d="M13 10V3L4 14h7v7l9-11h-7z" />
              </svg>
            </div>
            <div style={{ textAlign: 'start' }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#0f1f3d' }}>نسق PMO</div>
              <div style={{ fontSize: 11, color: '#c9983a', fontWeight: 600 }}>من الهدف إلى الأثر</div>
            </div>
          </div>
          <h1 style={{ margin: '16px 0 6px', fontSize: 22, fontWeight: 800, color: '#0f1f3d' }}>
            {isAr ? 'إعداد حساب المسؤول' : 'Admin Account Setup'}
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#8694b0', lineHeight: 1.6 }}>
            {isAr
              ? `تسجيل الدخول كـ: ${user.email} — يُرجى إكمال ملف حسابك`
              : `Signed in as ${user.email} — please complete your profile`}
          </p>
        </div>

        {/* Invite token banner */}
        {hasToken && tokenNote && (
          <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 10, padding: '10px 16px', marginBottom: 16, fontSize: 13, color: '#166534', display: 'flex', gap: 8, alignItems: 'center' }}>
            <span>✅</span><span>{tokenNote}</span>
          </div>
        )}

        {/* Card */}
        <div style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 16, padding: 28, boxShadow: '0 4px 24px rgba(15,31,61,.08)' }}>

          {success ? (
            <div style={{ textAlign: 'center', padding: '24px 0' }}>
              <div style={{ fontSize: 52, marginBottom: 16 }}>✅</div>
              <h2 style={{ margin: '0 0 10px', color: '#059669', fontSize: 18, fontWeight: 700 }}>
                {isAr ? 'تم إنشاء الحساب بنجاح!' : 'Profile created successfully!'}
              </h2>
              <p style={{ margin: 0, color: '#8694b0', fontSize: 13 }}>
                {isAr ? 'جار توجيهك لتشغيل البيانات التجريبية...' : 'Redirecting to seed data setup...'}
              </p>
            </div>
          ) : (
            <>
              {/* Language toggle */}
              <div style={{ display: 'flex', gap: 8, marginBottom: 22, justifyContent: 'flex-end' }}>
                {(['ar', 'en'] as const).map(l => (
                  <button key={l} onClick={() => setForm(f => ({ ...f, locale: l }))} style={{
                    padding: '4px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700,
                    border: '1px solid #e2e8f4', cursor: 'pointer',
                    background: form.locale === l ? '#0f1f3d' : 'transparent',
                    color: form.locale === l ? '#fff' : '#4a5673',
                    transition: 'background .15s',
                  }}>
                    {l === 'ar' ? 'العربية' : 'English'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

                {/* Display Name AR */}
                <div>
                  <label style={labelStyle}>
                    {isAr ? 'الاسم بالعربي *' : 'Arabic Name *'}
                  </label>
                  <input
                    dir="rtl"
                    value={form.displayName}
                    onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))}
                    placeholder="أحمد بدير"
                    style={inputStyle}
                  />
                </div>

                {/* Display Name EN */}
                <div>
                  <label style={labelStyle}>
                    {isAr ? 'الاسم بالإنجليزي' : 'English Name'}
                  </label>
                  <input
                    dir="ltr"
                    value={form.displayNameEn}
                    onChange={e => setForm(f => ({ ...f, displayNameEn: e.target.value }))}
                    placeholder="Ahmed Bedeer"
                    style={inputStyle}
                  />
                </div>

                {/* Org ID */}
                <div>
                  <label style={labelStyle}>
                    {isAr ? 'معرّف المؤسسة *' : 'Organisation ID *'}
                  </label>
                  <input
                    dir="ltr"
                    value={form.orgId}
                    readOnly
                    aria-readonly="true"
                    style={{ ...inputStyle, fontFamily: 'monospace', fontSize: 13, background: '#f8fafc', color: '#475569' }}
                  />
                  <p style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>
                    {isAr
                      ? 'محددة من الدعوة اللي وصلتك'
                      : 'Set by your invitation'}
                  </p>
                </div>

                {/* Role */}
                <div>
                  <label style={labelStyle}>
                    {isAr ? 'الدور الوظيفي *' : 'Role *'}
                  </label>
                  <select
                    value={form.role}
                    disabled
                    aria-describedby="role-from-invite"
                    style={{ ...inputStyle, background: '#f8fafc', color: '#475569' }}
                  >
                    {ROLES.map(r => (
                      <option key={r.value} value={r.value}>
                        {isAr ? r.ar : r.en}
                      </option>
                    ))}
                    {!ROLES.some(r => r.value === form.role) && (
                      <option value={form.role}>{form.role}</option>
                    )}
                  </select>
                  <p id="role-from-invite" style={{ margin: '4px 0 0', fontSize: 11, color: '#94a3b8' }}>
                    {isAr ? 'الدور بيحدده مدير النظام في الدعوة' : 'Your role is set by the administrator in the invitation'}
                  </p>
                </div>

                {/* Error */}
                {error && (
                  <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', fontSize: 13, color: '#dc2626' }}>
                    ⚠️ {error}
                  </div>
                )}

                {/* Info box */}
                <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: '10px 14px', fontSize: 12, color: '#0369a1' }}>
                  <strong>{isAr ? 'ملاحظة:' : 'Note:'}</strong>{' '}
                  {isAr
                    ? 'هذا الإعداد يُنفَّذ مرة واحدة ويُنشئ ملف حسابك في قاعدة البيانات. بعد الإنشاء ستُحوَّل لتشغيل البيانات التجريبية.'
                    : 'This setup runs once and creates your user profile in the database. After creation you will be redirected to the seed data page.'}
                </div>

                {/* Submit */}
                <button
                  onClick={handleSubmit}
                  disabled={saving}
                  style={{
                    padding: '13px 24px', borderRadius: 10, fontSize: 14, fontWeight: 700,
                    background: saving ? '#94a3b8' : '#0f1f3d', color: '#fff',
                    border: 'none', cursor: saving ? 'not-allowed' : 'pointer',
                    transition: 'background .15s',
                    marginTop: 4,
                  }}
                >
                  {saving
                    ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...')
                    : (isAr ? '✅ إنشاء الحساب والمتابعة' : '✅ Create Profile & Continue')}
                </button>
              </div>
            </>
          )}
        </div>

        {/* Footer note */}
        <p style={{ textAlign: 'center', marginTop: 20, fontSize: 12, color: '#94a3b8' }}>
          {isAr
            ? 'بعد الإنشاء ستتمكن من إدارة المستخدمين من صفحة الإدارة'
            : 'After setup you can manage other users from the Admin panel'}
        </p>
      </div>
    </div>
  );
}

function FullPageLoader() {
  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f4f6fb' }}>
      <div style={{ textAlign: 'center', color: '#94a3b8', fontSize: 14 }}>جار التحميل...</div>
    </div>
  );
}

const labelStyle: React.CSSProperties = {
  display: 'block', fontSize: 13, fontWeight: 600,
  color: '#374151', marginBottom: 6,
};

const inputStyle: React.CSSProperties = {
  width: '100%', padding: '10px 14px', fontSize: 14,
  border: '1px solid #e2e8f4', borderRadius: 8,
  color: '#0f1f3d', background: '#fff',
  outline: 'none', boxSizing: 'border-box',
  fontFamily: 'inherit',
  transition: 'border-color .15s',
};
