'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  getOrgUsers,
  updateUserRole,
  toggleUserActive,
  inviteUser,
} from '@/lib/services/adminService';
import type { UserProfile, UserRole } from '@/lib/types';

// ─── Role options ─────────────────────────────────────────────────────────────

const ROLE_OPTIONS: { value: UserRole; ar: string; en: string; color: string; bg: string }[] = [
  { value: 'platform_admin',     ar: 'مدير المنصة',           en: 'Platform Admin',     color: '#7c3aed', bg: '#ede9fe' },
  { value: 'org_admin',          ar: 'مدير النظام',            en: 'Org Admin',          color: '#0f1f3d', bg: '#e0e7ff' },
  { value: 'pmo_director',       ar: 'مدير PMO',              en: 'PMO Director',       color: '#1d4ed8', bg: '#dbeafe' },
  { value: 'consultant',         ar: 'مستشار',                en: 'Consultant',         color: '#059669', bg: '#d1fae5' },
  { value: 'project_manager',    ar: 'مدير مشروع',            en: 'Project Manager',    color: '#d97706', bg: '#fef3c7' },
  { value: 'team_member',        ar: 'عضو فريق',              en: 'Team Member',        color: '#6b7280', bg: '#f3f4f6' },
  { value: 'project_sponsor',    ar: 'راعي المشروع',          en: 'Project Sponsor',    color: '#0891b2', bg: '#cffafe' },
  { value: 'client_executive',   ar: 'مسؤول من جهة العميل',   en: 'Client Executive',   color: '#be185d', bg: '#fce7f3' },
  { value: 'client_stakeholder', ar: 'مصلحة عميل',            en: 'Client Stakeholder', color: '#9f1239', bg: '#ffe4e6' },
];

function getRoleMeta(role: UserRole) {
  return ROLE_OPTIONS.find(r => r.value === role) ?? {
    color: '#6b7280', bg: '#f3f4f6', ar: role, en: role, value: role,
  };
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminUsersPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router  = useRouter();
  const isAr    = locale === 'ar';
  const dir     = isAr ? 'rtl' : 'ltr';

  const [users,   setUsers]   = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [saving,  setSaving]  = useState<string | null>(null);

  // Invite panel state
  const [showInvite, setShowInvite] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '', displayName: '', displayNameEn: '', role: 'consultant' as UserRole,
  });

  const inviteDraft = useFormDraft({
    formKey: 'admin:invite:new', value: inviteForm, onRestore: setInviteForm,
    open: showInvite, onFound: () => setShowInvite(true),
  });
  const [inviting,      setInviting]      = useState(false);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [inviteError,   setInviteError]   = useState<string | null>(null);

  const canManage = profile?.role === 'org_admin' || profile?.role === 'platform_admin';

  const loadUsers = useCallback(async () => {
    if (!profile?.orgId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await getOrgUsers(profile.orgId);
      const ORDER = ['platform_admin','org_admin','pmo_director','consultant','project_manager','team_member','project_sponsor','client_executive','client_stakeholder'];
      list.sort((a, b) =>
        (ORDER.indexOf(a.role) - ORDER.indexOf(b.role)) ||
        a.displayName.localeCompare(b.displayName, 'ar')
      );
      setUsers(list);
    } catch (e) {
      setError(String(e));
    } finally {
      setLoading(false);
    }
  }, [profile?.orgId]);

  useEffect(() => {
    if (isLoading) return;
    if (!user || !profile) return;
    if (!canManage) { setLoading(false); return; }
    loadUsers();
  }, [user, profile, isLoading, canManage, loadUsers]);

  // ── Guards ──────────────────────────────────────────────────────────────────

  if (isLoading || (loading && users.length === 0 && !error)) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <span style={{ color: '#94a3b8', fontSize: 14 }}>{isAr ? 'جار التحميل...' : 'Loading...'}</span>
      </div>
    );
  }

  if (!profile?.orgId) {
    return (
      <div dir={dir} style={{ padding: 48, textAlign: 'center' }}>
        <p style={{ color: '#dc2626' }}>{isAr ? 'لم يتم إعداد الحساب بعد' : 'Account not set up yet'}</p>
        <button onClick={() => router.push('/dashboard')} style={S.btnPrimary}>
          {isAr ? 'إعداد الحساب' : 'Setup Account'}
        </button>
      </div>
    );
  }

  if (!canManage) {
    return (
      <div dir={dir} style={{ padding: 48, textAlign: 'center' }}>
        <div style={{ fontSize: 44, marginBottom: 16 }}>🔐</div>
        <h2 style={{ color: '#0f1f3d', margin: '0 0 8px' }}>{isAr ? 'وصول مقيّد' : 'Restricted Access'}</h2>
        <p style={{ color: '#94a3b8', margin: '0 0 20px', fontSize: 14 }}>
          {isAr ? 'هذه الصفحة متاحة لمديري النظام فقط' : 'This page is available to system administrators only'}
        </p>
        <button onClick={() => router.push('/dashboard')} style={S.btnPrimary}>{isAr ? 'رجوع للرئيسية' : 'Back to Dashboard'}</button>
      </div>
    );
  }

  // ── Actions ─────────────────────────────────────────────────────────────────

  async function handleRoleChange(userId: string, newRole: UserRole) {
    if (userId === user!.uid && newRole !== 'org_admin' && newRole !== 'platform_admin') {
      if (!confirm(isAr ? 'هل أنت متأكد؟ قد تفقد صلاحيات الإدارة!' : 'Are you sure? You may lose admin access!')) return;
    }
    setSaving(userId);
    try {
      await updateUserRole(userId, newRole);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, role: newRole } : u));
    } catch (e) { alert(String(e)); }
    finally { setSaving(null); }
  }

  async function handleToggleActive(userId: string, currentActive: boolean) {
    if (userId === user!.uid) {
      alert(isAr ? 'لا يمكنك إلغاء تفعيل حسابك الشخصي' : 'You cannot deactivate your own account');
      return;
    }
    setSaving(userId);
    try {
      await toggleUserActive(userId, !currentActive);
      setUsers(prev => prev.map(u => u.id === userId ? { ...u, isActive: !currentActive } : u));
    } catch (e) { alert(String(e)); }
    finally { setSaving(null); }
  }

  async function handleInvite() {
    setInviteError(null);
    if (!inviteForm.email.trim())       { setInviteError(isAr ? 'البريد الإلكتروني مطلوب' : 'Email is required'); return; }
    if (!inviteForm.displayName.trim()) { setInviteError(isAr ? 'الاسم بالعربي مطلوب' : 'Arabic name is required'); return; }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(inviteForm.email.trim())) { setInviteError(isAr ? 'البريد الإلكتروني غير صالح' : 'Invalid email address'); return; }

    setInviting(true);
    try {
      await inviteUser(
        profile!.orgId,
        inviteForm.email.trim().toLowerCase(),
        inviteForm.displayName.trim(),
        inviteForm.role,
        user!.uid,
      );
      setInviteSuccess(inviteForm.email.trim().toLowerCase());
      void inviteDraft.clear();
      setInviteForm({ email: '', displayName: '', displayNameEn: '', role: 'consultant' });
      setShowInvite(false);
      loadUsers();
    } catch (e) {
      setInviteError(String(e));
    } finally {
      setInviting(false);
    }
  }

  // ── Stats ───────────────────────────────────────────────────────────────────

  const totalUsers  = users.length;
  const activeUsers = users.filter(u => u.isActive !== false).length;
  const topRoles    = ROLE_OPTIONS
    .map(r => ({ ...r, count: users.filter(u => u.role === r.value).length }))
    .filter(r => r.count > 0)
    .slice(0, 3);

  const setupLink = typeof window !== 'undefined' ? `${window.location.origin}/admin/setup` : '/admin/setup';

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div dir={dir} style={{ padding: '28px 32px', maxWidth: 1100, margin: '0 auto' }}>

      {/* ── Page header ───────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div>
          <button onClick={() => router.push('/dashboard')} style={S.linkBtn}>
            {isAr ? '← الرئيسية' : '← Dashboard'}
          </button>
          <h1 style={{ margin: '6px 0 4px', fontSize: 22, fontWeight: 800, color: '#0f1f3d' }}>
            {isAr ? '👥 إدارة المستخدمين والصلاحيات' : '👥 Users & Permissions'}
          </h1>
          <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>
            {isAr ? `المؤسسة: ` : 'Organisation: '}
            <code style={{ background: '#f1f5f9', padding: '1px 6px', borderRadius: 4, fontSize: 12 }}>
              {profile.orgId}
            </code>
          </p>
        </div>
        <button
          onClick={() => { setShowInvite(s => !s); setInviteError(null); setInviteSuccess(null); }}
          style={{ ...S.btnGold, display: 'flex', alignItems: 'center', gap: 6 }}>
          {showInvite ? (isAr ? '✕ إغلاق' : '✕ Close') : (isAr ? '+ دعوة مستخدم جديد' : '+ Invite New User')}
        </button>
      </div>

      {/* ── Stats row ─────────────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))', gap: 12, marginBottom: 24 }}>
        <div style={S.statCard}>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0f1f3d' }}>{totalUsers}</div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{isAr ? 'إجمالي المستخدمين' : 'Total Users'}</div>
        </div>
        <div style={S.statCard}>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#059669' }}>{activeUsers}</div>
          <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 2 }}>{isAr ? 'نشطون' : 'Active'}</div>
        </div>
        {topRoles.map(r => (
          <div key={r.value} style={{ ...S.statCard, borderTop: `3px solid ${r.color}` }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: r.color }}>{r.count}</div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 2 }}>{isAr ? r.ar : r.en}</div>
          </div>
        ))}
      </div>

      {/* ── Invite success banner ─────────────────────────────────────── */}
      {inviteSuccess && (
        <div style={{ background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 10, padding: '14px 18px', marginBottom: 20, display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 20 }}>✅</span>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#059669', marginBottom: 6 }}>
              {isAr ? `تم إرسال الدعوة لـ ${inviteSuccess}` : `Invitation sent to ${inviteSuccess}`}
            </div>
            <div style={{ fontSize: 12, color: '#166534', marginBottom: 8 }}>
              {isAr
                ? 'أرسل الرابط أدناه للمستخدم. عند زيارته، سيجد بياناته مُعبَّأة تلقائياً:'
                : 'Share the link below with the user. When they visit, their details will be pre-filled:'}
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <code style={{ background: '#dcfce7', border: '1px solid #86efac', padding: '5px 10px', borderRadius: 6, fontSize: 12, color: '#166534', wordBreak: 'break-all' }}>
                {setupLink}
              </code>
              <button
                onClick={() => { navigator.clipboard?.writeText(setupLink); }}
                style={{ padding: '4px 12px', fontSize: 11, fontWeight: 600, background: '#059669', color: '#fff', border: 'none', borderRadius: 6, cursor: 'pointer' }}>
                {isAr ? 'نسخ' : 'Copy'}
              </button>
            </div>
            <div style={{ fontSize: 11, color: '#166534', marginTop: 8 }}>
              {isAr
                ? '⚠️ تذكير: يجب على المستخدم أن يُسجَّل في Firebase Console أولاً (Authentication → Add User) قبل زيارة الرابط'
                : '⚠️ Reminder: The user must be registered in Firebase Console first (Authentication → Add User) before visiting the link.'}
            </div>
          </div>
          <button onClick={() => setInviteSuccess(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 18, color: '#94a3b8', flexShrink: 0 }}>✕</button>
        </div>
      )}

      {/* ── Invite form panel ─────────────────────────────────────────── */}
      {showInvite && (
        <div style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 14, padding: 24, marginBottom: 24, boxShadow: '0 4px 20px rgba(15,31,61,.08)' }}>
          <h3 style={{ margin: '0 0 18px', fontSize: 15, fontWeight: 700, color: '#0f1f3d' }}>
            {isAr ? '📨 دعوة مستخدم جديد' : '📨 Invite New User'}
          </h3>
          <DraftNotice draft={inviteDraft} />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 14, marginBottom: 14 }}>

            {/* Email */}
            <div>
              <label style={S.label}>{isAr ? 'البريد الإلكتروني *' : 'Email Address *'}</label>
              <input
                type="email"
                dir="ltr"
                value={inviteForm.email}
                onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))}
                placeholder="user@example.com"
                style={S.input}
                onFocus={e => { e.target.style.borderColor = '#c9983a'; e.target.style.boxShadow = '0 0 0 3px rgba(201,152,58,.18)'; e.target.style.outline = 'none'; }}
                onBlur={e => { e.target.style.borderColor = '#e2e8f4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            {/* Arabic name */}
            <div>
              <label style={S.label}>{isAr ? 'الاسم بالعربي *' : 'Arabic Name *'}</label>
              <input
                dir="rtl"
                value={inviteForm.displayName}
                onChange={e => setInviteForm(f => ({ ...f, displayName: e.target.value }))}
                placeholder={isAr ? 'مثال: أحمد محمد' : 'e.g. أحمد محمد'}
                style={S.input}
                onFocus={e => { e.target.style.borderColor = '#c9983a'; e.target.style.boxShadow = '0 0 0 3px rgba(201,152,58,.18)'; e.target.style.outline = 'none'; }}
                onBlur={e => { e.target.style.borderColor = '#e2e8f4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            {/* English name */}
            <div>
              <label style={S.label}>{isAr ? 'الاسم بالإنجليزي' : 'English Name'}</label>
              <input
                dir="ltr"
                value={inviteForm.displayNameEn}
                onChange={e => setInviteForm(f => ({ ...f, displayNameEn: e.target.value }))}
                placeholder="e.g. Ahmed Mohammed"
                style={S.input}
                onFocus={e => { e.target.style.borderColor = '#c9983a'; e.target.style.boxShadow = '0 0 0 3px rgba(201,152,58,.18)'; e.target.style.outline = 'none'; }}
                onBlur={e => { e.target.style.borderColor = '#e2e8f4'; e.target.style.boxShadow = 'none'; }}
              />
            </div>

            {/* Role */}
            <div>
              <label style={S.label}>{isAr ? 'الدور الوظيفي *' : 'Role *'}</label>
              <select
                value={inviteForm.role}
                onChange={e => setInviteForm(f => ({ ...f, role: e.target.value as UserRole }))}
                style={{ ...S.input, cursor: 'pointer' }}>
                {ROLE_OPTIONS.map(r => (
                  <option key={r.value} value={r.value}>{isAr ? r.ar : r.en}</option>
                ))}
              </select>
            </div>
          </div>

          {inviteError && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 14, fontSize: 13, color: '#dc2626' }}>
              ⚠️ {inviteError}
            </div>
          )}

          {/* Info box */}
          <div style={{ background: '#fffbeb', border: '1px solid #fcd34d', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 12, color: '#92400e' }}>
            <strong>{isAr ? '⚠️ خطوة مهمة قبل الإرسال:' : '⚠️ Important step before sending:'}</strong>
            {' '}
            {isAr
              ? 'تأكد أن المستخدم مُسجَّل في Firebase Console أولاً. اذهب إلى Firebase → Authentication → Users → Add User وأدخل نفس البريد الإلكتروني وكلمة مرور مؤقتة.'
              : 'Make sure the user is registered in Firebase Console first. Go to Firebase → Authentication → Users → Add User and enter the same email with a temporary password.'}
          </div>

          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center' }}>
            <SaveDraftButton draft={inviteDraft} />
            <button onClick={() => { setShowInvite(false); setInviteError(null); }} style={S.btnOutline}>
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button onClick={handleInvite} disabled={inviting} style={{ ...S.btnGold, opacity: inviting ? 0.7 : 1, cursor: inviting ? 'not-allowed' : 'pointer' }}>
              {inviting
                ? (isAr ? '⏳ جار الإرسال...' : '⏳ Sending...')
                : (isAr ? '📨 إرسال الدعوة' : '📨 Send Invitation')}
            </button>
          </div>
        </div>
      )}

      {/* ── How to add users info (when invite is closed) ─────────────── */}
      {!showInvite && !inviteSuccess && (
        <div style={{ background: '#f0f9ff', border: '1px solid #bae6fd', borderRadius: 8, padding: '10px 16px', marginBottom: 18, fontSize: 12, color: '#0369a1', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 16, flexShrink: 0 }}>💡</span>
          <div>
            <strong>{isAr ? 'كيفية إضافة مستخدمين جدد: ' : 'How to add new users: '}</strong>
            {isAr
              ? 'أنشئ المستخدم في Firebase Console (Authentication → Add User)، ثم اضغط "دعوة مستخدم جديد" أعلاه لتحديد الدور والإرسال.'
              : 'Create the user in Firebase Console (Authentication → Add User), then click "Invite New User" above to assign a role and send the setup link.'}
          </div>
        </div>
      )}

      {/* ── Error ─────────────────────────────────────────────────────── */}
      {error && (
        <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: '10px 14px', marginBottom: 16, fontSize: 13, color: '#dc2626' }}>
          ⚠️ {error}
          <button onClick={loadUsers} style={{ marginInlineStart: 12, fontSize: 12, color: '#dc2626', textDecoration: 'underline', background: 'none', border: 'none', cursor: 'pointer' }}>
            {isAr ? 'إعادة المحاولة' : 'Retry'}
          </button>
        </div>
      )}

      {/* ── Action bar ───────────────────────────────────────────────── */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#0f1f3d' }}>
          {isAr ? `قائمة المستخدمين (${totalUsers})` : `User List (${totalUsers})`}
        </h2>
        <div style={{ display: 'flex', gap: 8 }}>
          <button onClick={loadUsers} style={S.btnOutline}>
            {isAr ? '🔄 تحديث' : '🔄 Refresh'}
          </button>
          <button onClick={() => router.push('/seed')} style={S.btnOutline}>
            {isAr ? '🌱 البيانات التجريبية' : '🌱 Seed Data'}
          </button>
        </div>
      </div>

      {/* ── Users table ──────────────────────────────────────────────── */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px 0', color: '#94a3b8', fontSize: 14 }}>
          {isAr ? 'جار تحميل المستخدمين...' : 'Loading users...'}
        </div>
      ) : users.length === 0 ? (
        <div style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12, padding: '48px 24px', textAlign: 'center' }}>
          <div style={{ fontSize: 44, marginBottom: 12 }}>👤</div>
          <h3 style={{ margin: '0 0 8px', color: '#0f1f3d' }}>{isAr ? 'لا يوجد مستخدمون بعد' : 'No users yet'}</h3>
          <p style={{ margin: '0 0 20px', color: '#94a3b8', fontSize: 13 }}>
            {isAr ? 'أنت المستخدم الأول — ابدأ بدعوة أعضاء الفريق' : 'You are the first user — start by inviting team members'}
          </p>
          <button onClick={() => setShowInvite(true)} style={S.btnGold}>
            {isAr ? '+ دعوة مستخدم' : '+ Invite User'}
          </button>
        </div>
      ) : (
        <div style={{ background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12, overflow: 'hidden' }}>

          {/* Table header */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.4fr 1fr 90px 110px', padding: '10px 20px', background: '#fafbfd', borderBottom: '1px solid #e2e8f4', fontSize: 11, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase' as const, letterSpacing: '.05em' }}>
            <span>{isAr ? 'المستخدم' : 'User'}</span>
            <span>{isAr ? 'البريد' : 'Email'}</span>
            <span>{isAr ? 'الدور' : 'Role'}</span>
            <span style={{ textAlign: 'center' }}>{isAr ? 'الحالة' : 'Status'}</span>
            <span style={{ textAlign: 'center' }}>{isAr ? 'إجراءات' : 'Actions'}</span>
          </div>

          {/* Rows */}
          {users.map(u => {
            const meta     = getRoleMeta(u.role);
            const isSelf   = u.id === user!.uid;
            const isActive = u.isActive !== false;
            const isBusy   = saving === u.id;

            return (
              <div key={u.id} style={{
                display: 'grid', gridTemplateColumns: '1fr 1.4fr 1fr 90px 110px',
                padding: '12px 20px', borderBottom: '1px solid #f1f5f9',
                alignItems: 'center', opacity: isActive ? 1 : 0.55, transition: 'background .15s',
              }}
              onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.background = '#fafbfd'; }}
              onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.background = 'transparent'; }}>

                {/* Name + avatar */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 34, height: 34, borderRadius: '50%', flexShrink: 0, background: meta.bg, border: `1.5px solid ${meta.color}40`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: meta.color }}>
                    {(u.displayName || u.email || '?').charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600, color: '#0f1f3d', display: 'flex', alignItems: 'center', gap: 6 }}>
                      {u.displayName || '—'}
                      {isSelf && (
                        <span style={{ fontSize: 10, background: '#dbeafe', color: '#1d4ed8', padding: '1px 6px', borderRadius: 99, fontWeight: 600 }}>
                          {isAr ? 'أنت' : 'You'}
                        </span>
                      )}
                    </div>
                    {u.displayNameEn && u.displayNameEn !== u.displayName && (
                      <div style={{ fontSize: 11, color: '#94a3b8' }}>{u.displayNameEn}</div>
                    )}
                  </div>
                </div>

                {/* Email */}
                <div style={{ fontSize: 12, color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', direction: 'ltr', textAlign: isAr ? 'right' : 'left' }}>
                  {u.email}
                </div>

                {/* Role dropdown */}
                <div>
                  <select
                    value={u.role}
                    disabled={isBusy || isSelf}
                    onChange={e => handleRoleChange(u.id, e.target.value as UserRole)}
                    title={isSelf ? (isAr ? 'لا يمكن تغيير دورك الشخصي' : 'Cannot change your own role') : ''}
                    style={{
                      padding: '5px 8px', borderRadius: 8, fontSize: 12, fontWeight: 600,
                      border: `1px solid ${meta.color}40`, background: meta.bg, color: meta.color,
                      cursor: isBusy || isSelf ? 'not-allowed' : 'pointer',
                      appearance: 'none', WebkitAppearance: 'none', maxWidth: 170,
                    }}>
                    {ROLE_OPTIONS.map(r => (
                      <option key={r.value} value={r.value} style={{ background: '#fff', color: '#0f1f3d' }}>
                        {isAr ? r.ar : r.en}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Status */}
                <div style={{ textAlign: 'center' }}>
                  <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: 99, fontSize: 11, fontWeight: 600, background: isActive ? '#d1fae5' : '#f3f4f6', color: isActive ? '#059669' : '#9ca3af' }}>
                    {isActive ? (isAr ? 'نشط' : 'Active') : (isAr ? 'موقوف' : 'Inactive')}
                  </span>
                </div>

                {/* Action button */}
                <div style={{ textAlign: 'center' }}>
                  {isBusy ? (
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>⏳</span>
                  ) : (
                    <button
                      disabled={isSelf}
                      onClick={() => handleToggleActive(u.id, isActive)}
                      title={isSelf ? (isAr ? 'لا يمكنك إيقاف حسابك' : 'Cannot deactivate yourself') : ''}
                      style={{
                        padding: '5px 12px', borderRadius: 8, fontSize: 11, fontWeight: 600,
                        border: `1px solid ${isActive ? '#fca5a5' : '#86efac'}`,
                        background: isActive ? '#fef2f2' : '#f0fdf4',
                        color: isActive ? '#dc2626' : '#059669',
                        cursor: isSelf ? 'not-allowed' : 'pointer', opacity: isSelf ? 0.4 : 1,
                      }}>
                      {isActive ? (isAr ? 'إيقاف' : 'Deactivate') : (isAr ? 'تفعيل' : 'Activate')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Setup link display ───────────────────────────────────────── */}
      <div style={{ marginTop: 20, padding: '14px 18px', background: '#fafbfd', border: '1px solid #e2e8f4', borderRadius: 10, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 600, color: '#4a5673', marginBottom: 4 }}>
            {isAr ? '🔗 رابط إعداد المستخدمين (شاركه مع الأعضاء الجدد)' : '🔗 User Setup Link (share with new team members)'}
          </div>
          <code style={{ fontSize: 12, color: '#0f1f3d', background: '#e2e8f4', padding: '3px 8px', borderRadius: 4 }}>
            {setupLink}
          </code>
        </div>
        <button
          onClick={() => { navigator.clipboard?.writeText(setupLink); }}
          style={S.btnOutline}>
          {isAr ? '📋 نسخ الرابط' : '📋 Copy Link'}
        </button>
      </div>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const S = {
  statCard: {
    background: '#fff', border: '1px solid #e2e8f4', borderRadius: 12,
    padding: '16px 18px', boxShadow: '0 1px 4px rgba(15,31,61,.06)',
  } as React.CSSProperties,
  btnPrimary: {
    padding: '9px 20px', fontSize: 13, fontWeight: 600,
    background: '#0f1f3d', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer',
  } as React.CSSProperties,
  btnGold: {
    padding: '9px 20px', fontSize: 13, fontWeight: 600,
    background: '#c9983a', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(201,152,58,.3)', transition: 'background .15s',
  } as React.CSSProperties,
  btnOutline: {
    padding: '7px 14px', fontSize: 12, fontWeight: 500,
    background: 'transparent', color: '#4a5673', border: '1px solid #e2e8f4',
    borderRadius: 8, cursor: 'pointer',
  } as React.CSSProperties,
  linkBtn: {
    background: 'none', border: 'none', cursor: 'pointer',
    color: '#94a3b8', fontSize: 13, padding: 0,
  } as React.CSSProperties,
  label: {
    display: 'block', fontSize: 13, fontWeight: 600, color: '#374151', marginBottom: 6,
  } as React.CSSProperties,
  input: {
    width: '100%', padding: '9px 12px', border: '1px solid #e2e8f4', borderRadius: 8,
    fontSize: 14, color: '#0f1f3d', background: '#fff', fontFamily: 'inherit',
    boxSizing: 'border-box' as const, transition: 'border-color .15s',
  } as React.CSSProperties,
};
