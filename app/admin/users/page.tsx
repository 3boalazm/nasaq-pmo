'use client';

/**
 * Users & permissions — UI v2. Refs 18 (team directory) and 7 (table with
 * checkboxes). Invite form in a modal. See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  UserPlus, Users, UserCheck, RefreshCw, Sprout, Copy, Link2, Lock, Info, TriangleAlert, CircleCheckBig, X, Mail,
} from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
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
import {
  PageHeader, Card, CardHead, Button, IconButton, Chip, Avatar, AvatarStack, Stagger, Rise, KpiCard, PillTabs, FilterBar,
  DataTable, EmptyState, ErrorState, PageSkeleton, Modal, Field, FormGrid, Input, Select, Alert, Spinner, cn,
  type Column, type Lang, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'المستخدمون والصلاحيات', en: 'Users & permissions' };

// ─── Role options ─────────────────────────────────────────────────────────────

const ROLE_OPTIONS: { value: UserRole; ar: string; en: string; tone: Tone }[] = [
  { value: 'platform_admin',     ar: 'مدير المنصة',              en: 'Platform admin',     tone: 'violet' },
  { value: 'org_admin',          ar: 'مدير النظام',               en: 'Org admin',          tone: 'dark' },
  { value: 'pmo_director',       ar: 'مدير مكتب إدارة المشاريع', en: 'PMO director',       tone: 'info' },
  { value: 'consultant',         ar: 'مستشار',                   en: 'Consultant',         tone: 'ok' },
  { value: 'project_manager',    ar: 'مدير مشروع',               en: 'Project manager',    tone: 'warn' },
  { value: 'team_member',        ar: 'عضو فريق',                 en: 'Team member',        tone: 'neutral' },
  { value: 'project_sponsor',    ar: 'راعي المشروع',             en: 'Project sponsor',    tone: 'brand' },
  { value: 'client_executive',   ar: 'مسؤول لدى جهة العميل',     en: 'Client executive',   tone: 'bad' },
  { value: 'client_stakeholder', ar: 'صاحب مصلحة لدى العميل',    en: 'Client stakeholder', tone: 'accent' },
];

type StatusTab = 'all' | 'active' | 'inactive';

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function AdminUsersPage() {
  const { user, profile, isLoading, locale } = useAuth();
  const router  = useRouter();
  const lang: Lang = locale;
  const isAr    = lang === 'ar';

  const [users,   setUsers]   = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);
  const [saving,  setSaving]  = useState<string | null>(null);

  // Directory filters (view only)
  const [search,    setSearch]    = useState('');
  const [statusTab, setStatusTab] = useState<StatusTab>('all');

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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter(u => {
      const active = u.isActive !== false;
      if (statusTab === 'active' && !active) return false;
      if (statusTab === 'inactive' && active) return false;
      if (!q) return true;
      return `${u.displayName ?? ''} ${u.displayNameEn ?? ''} ${u.email ?? ''}`.toLowerCase().includes(q);
    });
  }, [users, search, statusTab]);

  // ── Guards ──────────────────────────────────────────────────────────────────

  if (isLoading || (loading && users.length === 0 && !error)) {
    return <AppShell pageTitle={PAGE_TITLE}><PageSkeleton panels={1} /></AppShell>;
  }

  if (!profile?.orgId) {
    return (
      <AppShell pageTitle={PAGE_TITLE}>
        <Card>
          <EmptyState lang={lang} icon={<TriangleAlert className="size-6" />}
            title={isAr ? 'لم يُستكمل إعداد الحساب بعد' : 'Account not set up yet'}
            action={<Button onClick={() => router.push('/dashboard')}>{isAr ? 'إعداد الحساب' : 'Set up account'}</Button>} />
        </Card>
      </AppShell>
    );
  }

  if (!canManage) {
    return (
      <AppShell pageTitle={PAGE_TITLE}>
        <Card>
          <EmptyState lang={lang} icon={<Lock className="size-6" />}
            title={isAr ? 'وصول مقيّد' : 'Restricted access'}
            body={isAr ? 'هذه الصفحة متاحة لمديري النظام فقط.' : 'This page is available to system administrators only.'}
            action={<Button onClick={() => router.push('/dashboard')}>{isAr ? 'العودة إلى الرئيسية' : 'Back to dashboard'}</Button>} />
        </Card>
      </AppShell>
    );
  }

  // ── Actions ─────────────────────────────────────────────────────────────────

  async function handleRoleChange(userId: string, newRole: UserRole) {
    if (userId === user!.uid && newRole !== 'org_admin' && newRole !== 'platform_admin') {
      if (!confirm(isAr ? 'هل أنت متأكد؟ قد تفقد صلاحيات الإدارة.' : 'Are you sure? You may lose admin access!')) return;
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
    if (!inviteForm.displayName.trim()) { setInviteError(isAr ? 'الاسم بالعربية مطلوب' : 'Arabic name is required'); return; }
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
  const roleGroups  = ROLE_OPTIONS
    .map(r => ({ ...r, people: users.filter(u => u.role === r.value) }))
    .filter(r => r.people.length > 0);
  const topRoles    = roleGroups.slice(0, 2);

  const setupLink = typeof window !== 'undefined' ? `${window.location.origin}/admin/setup` : '/admin/setup';

  const openInvite = () => { setShowInvite(true); setInviteError(null); setInviteSuccess(null); };

  const columns: Column<UserProfile>[] = [
    {
      key: 'user', header: isAr ? 'المستخدم' : 'User', sort: u => u.displayName || '',
      cell: u => {
        const isSelf = u.id === user!.uid;
        return (
          <div className={cn('flex items-center gap-3 min-w-[200px]', u.isActive === false && 'opacity-55')}>
            <Avatar name={u.displayName || u.email || '?'} size={36} />
            <div className="min-w-0">
              <div className="font-medium text-ink flex items-center gap-1.5">
                <span className="truncate">{u.displayName || '—'}</span>
                {isSelf && <Chip tone="info" size="xs">{isAr ? 'أنت' : 'You'}</Chip>}
              </div>
              {u.displayNameEn && u.displayNameEn !== u.displayName && <div className="text-[11.5px] text-ink-3 truncate">{u.displayNameEn}</div>}
            </div>
          </div>
        );
      },
    },
    {
      key: 'email', header: isAr ? 'البريد' : 'Email', hideBelow: 'md', sort: u => u.email || '',
      cell: u => <span dir="ltr" className="block text-ink-2 text-[12.5px] truncate max-w-[240px] text-start">{u.email}</span>,
    },
    {
      key: 'role', header: isAr ? 'الدور' : 'Role', sort: u => ROLE_OPTIONS.findIndex(r => r.value === u.role),
      cell: u => {
        const isSelf = u.id === user!.uid;
        const isBusy = saving === u.id;
        return (
          <div className="min-w-[170px] max-w-[220px]">
            <Select
              value={u.role}
              disabled={isBusy || isSelf}
              onChange={e => handleRoleChange(u.id, e.target.value as UserRole)}
              title={isSelf ? (isAr ? 'لا يمكن تغيير دورك الشخصي' : 'Cannot change your own role') : ''}
              className="h-9 text-[12.5px] rounded-full ps-3"
            >
              {ROLE_OPTIONS.map(r => <option key={r.value} value={r.value}>{isAr ? r.ar : r.en}</option>)}
            </Select>
          </div>
        );
      },
    },
    {
      key: 'status', header: isAr ? 'الحالة' : 'Status', sort: u => (u.isActive === false ? 1 : 0),
      cell: u => u.isActive !== false
        ? <Chip tone="ok" size="xs" dot>{isAr ? 'نشط' : 'Active'}</Chip>
        : <Chip size="xs" dot>{isAr ? 'موقوف' : 'Inactive'}</Chip>,
    },
    {
      key: 'actions', header: isAr ? 'إجراءات' : 'Actions',
      cell: u => {
        const isSelf = u.id === user!.uid;
        const isActive = u.isActive !== false;
        if (saving === u.id) return <Spinner className="size-4" />;
        return (
          <Button size="sm" variant={isActive ? 'danger' : 'secondary'} disabled={isSelf}
            onClick={() => handleToggleActive(u.id, isActive)}
            title={isSelf ? (isAr ? 'لا يمكنك إيقاف حسابك' : 'Cannot deactivate yourself') : ''}>
            {isActive ? (isAr ? 'إيقاف' : 'Deactivate') : (isAr ? 'تفعيل' : 'Activate')}
          </Button>
        );
      },
    },
  ];

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        crumbs={[{ label: isAr ? 'الرئيسية' : 'Dashboard', href: '/dashboard' }, { label: isAr ? 'الإدارة' : 'Admin' }]}
        title={isAr ? 'إدارة المستخدمين والصلاحيات' : 'Users & permissions'}
        subtitle={<>{isAr ? 'المؤسسة: ' : 'Organisation: '}<code dir="ltr" className="num rounded-md bg-surface-3 px-1.5 py-0.5 text-[12px] text-ink-2">{profile.orgId}</code></>}
        actions={<>
          <Button variant="secondary" icon={<RefreshCw className="size-4" />} onClick={loadUsers}>{isAr ? 'تحديث' : 'Refresh'}</Button>
          <Button variant="secondary" icon={<Sprout className="size-4" />} onClick={() => router.push('/seed')}>{isAr ? 'البيانات التجريبية' : 'Seed data'}</Button>
          <Button icon={<UserPlus className="size-4" />} onClick={openInvite}>{isAr ? 'دعوة مستخدم جديد' : 'Invite new user'}</Button>
        </>}
      />

      {/* ── Stats row ─────────────────────────────────────────────────── */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard tone="feature" label={isAr ? 'إجمالي المستخدمين' : 'Total users'} value={totalUsers} icon={<Users className="size-4" />} />
        <KpiCard label={isAr ? 'نشطون' : 'Active'} value={activeUsers} icon={<UserCheck className="size-4" />}
          hint={totalUsers - activeUsers > 0 ? (isAr ? `إضافةً إلى ${totalUsers - activeUsers} حساب موقوف` : `Plus ${totalUsers - activeUsers} inactive`) : undefined} />
        {topRoles.map(r => (
          <KpiCard key={r.value} label={isAr ? r.ar : r.en} value={r.people.length} foot={<AvatarStack names={r.people.map(p => p.displayName || p.email)} size={26} />} />
        ))}
      </Stagger>

      {/* ── Invite success banner ─────────────────────────────────────── */}
      {inviteSuccess && (
        <Rise className="mb-5">
          <div className="rounded-card border border-ok/25 bg-ok/8 p-4 sm:p-5 flex items-start gap-3">
            <span className="grid place-items-center size-10 rounded-2xl bg-ok/15 text-ok shrink-0"><CircleCheckBig className="size-5" /></span>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-ok">{isAr ? `تم إرسال الدعوة إلى ${inviteSuccess}` : `Invitation sent to ${inviteSuccess}`}</div>
              <div className="text-[12.5px] text-ink-2 mt-1">
                {isAr ? 'أرسل الرابط أدناه إلى المستخدم، وعند زيارته سيجد بياناته مُعبّأة تلقائيًا:' : 'Share the link below with the user. When they visit, their details will be pre-filled:'}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-2.5">
                <code dir="ltr" className="rounded-xl bg-surface border border-line px-3 py-1.5 text-[12px] text-ink break-all">{setupLink}</code>
                <Button size="sm" variant="dark" icon={<Copy className="size-3.5" />} onClick={() => { navigator.clipboard?.writeText(setupLink); }}>{isAr ? 'نسخ' : 'Copy'}</Button>
              </div>
              <div className="text-[11.5px] text-warn mt-2.5 flex items-start gap-1.5">
                <TriangleAlert className="size-3.5 mt-0.5 shrink-0" />
                {isAr
                  ? 'تذكير: يجب تسجيل المستخدم في Firebase Console أولًا (Authentication ← Add User) قبل زيارة الرابط.'
                  : 'Reminder: The user must be registered in Firebase Console first (Authentication → Add User) before visiting the link.'}
              </div>
            </div>
            <IconButton label={isAr ? 'إغلاق' : 'Close'} variant="ghost" onClick={() => setInviteSuccess(null)}><X className="size-4" /></IconButton>
          </div>
        </Rise>
      )}

      {/* ── How to add users (when invite is closed) ─────────────────── */}
      {!showInvite && !inviteSuccess && (
        <Alert tone="info" className="mb-5" icon={<Info className="size-4" />}>
          <strong>{isAr ? 'طريقة إضافة مستخدمين جدد: ' : 'How to add new users: '}</strong>
          {isAr
            ? 'أنشئ المستخدم في Firebase Console (Authentication ← Add User)، ثم اضغط «دعوة مستخدم جديد» لتحديد الدور وإرسال رابط الإعداد.'
            : 'Create the user in Firebase Console (Authentication → Add User), then click "Invite New User" above to assign a role and send the setup link.'}
        </Alert>
      )}

      {/* ── Error ─────────────────────────────────────────────────────── */}
      {error && <div className="mb-5"><ErrorState lang={lang} message={error} onRetry={loadUsers} /></div>}

      <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* ── Users table (ref 7) ───────────────────────────────────────── */}
        <Rise className="xl:col-span-8 min-w-0">
          <Card>
            <CardHead title={isAr ? `قائمة المستخدمين (${totalUsers})` : `User list (${totalUsers})`} action={
              <PillTabs<StatusTab> size="sm" value={statusTab} onChange={setStatusTab} items={[
                { key: 'all', label: isAr ? 'الكل' : 'All', count: totalUsers },
                { key: 'active', label: isAr ? 'نشطون' : 'Active', count: activeUsers },
                { key: 'inactive', label: isAr ? 'موقوفون' : 'Inactive', count: totalUsers - activeUsers },
              ]} />
            } />
            {users.length > 0 && (
              <FilterBar lang={lang} search={search} onSearch={setSearch} active={search.trim() ? 1 : 0} onClear={() => setSearch('')}
                placeholder={isAr ? 'الاسم أو البريد الإلكتروني' : 'Name or email'} />
            )}
            {loading ? (
              <div className="grid place-items-center py-14"><Spinner /></div>
            ) : users.length === 0 ? (
              <EmptyState lang={lang} icon={<Users className="size-6" />}
                title={isAr ? 'لا يوجد مستخدمون بعد' : 'No users yet'}
                body={isAr ? 'أنت المستخدم الأول؛ ابدأ بدعوة أعضاء الفريق.' : 'You are the first user — start by inviting team members.'}
                action={<Button icon={<UserPlus className="size-4" />} onClick={() => setShowInvite(true)}>{isAr ? 'دعوة مستخدم' : 'Invite user'}</Button>} />
            ) : (
              <DataTable lang={lang} rows={filtered} columns={columns} rowKey={u => u.id} selectable exportName="users"
                empty={<EmptyState lang={lang} compact title={isAr ? 'لا نتائج مطابقة' : 'No matches'}
                  action={<Button variant="secondary" onClick={() => { setSearch(''); setStatusTab('all'); }}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>} />} />
            )}
          </Card>
        </Rise>

        {/* ── Team directory (ref 18) + setup link ──────────────────────── */}
        <div className="xl:col-span-4 space-y-4 min-w-0">
          <Rise>
            <Card>
              <CardHead title={isAr ? 'دليل الفريق' : 'Team directory'} subtitle={isAr ? 'الأعضاء حسب الدور' : 'Members by role'} />
              {roleGroups.length === 0 ? (
                <div className="text-[13px] text-ink-3 py-6 text-center">{isAr ? 'لا يوجد أعضاء بعد' : 'No members yet'}</div>
              ) : (
                <ul className="space-y-1">
                  {roleGroups.map(r => (
                    <li key={r.value} className="flex items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-surface-2 transition-colors">
                      <AvatarStack names={r.people.map(p => p.displayName || p.email)} max={3} size={30} />
                      <div className="min-w-0 flex-1">
                        <Chip tone={r.tone} size="xs">{isAr ? r.ar : r.en}</Chip>
                        <div className="text-[11.5px] text-ink-3 mt-1 truncate">{r.people.slice(0, 2).map(p => p.displayName || p.email).join('، ')}</div>
                      </div>
                      <span className="num text-[15px] font-medium">{r.people.length}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </Rise>
          <Rise>
            <Card tone="night">
              <CardHead title={isAr ? 'رابط إعداد المستخدمين' : 'User setup link'} subtitle={isAr ? 'شاركه مع الأعضاء الجدد' : 'Share with new team members'} icon={<Link2 className="size-4" />} />
              <code dir="ltr" className="block rounded-xl bg-white/10 px-3 py-2 text-[12px] text-white/90 break-all">{setupLink}</code>
              <Button className="mt-3" variant="accent" size="sm" icon={<Copy className="size-3.5" />} onClick={() => { navigator.clipboard?.writeText(setupLink); }}>
                {isAr ? 'نسخ الرابط' : 'Copy link'}
              </Button>
            </Card>
          </Rise>
        </div>
      </Stagger>

      {/* ── Invite modal ──────────────────────────────────────────────── */}
      <Modal
        open={showInvite}
        onOpenChange={v => { if (!v) { setShowInvite(false); setInviteError(null); } }}
        title={isAr ? 'دعوة مستخدم جديد' : 'Invite new user'}
        subtitle={isAr ? 'يُنشأ رمز إعداد بالبريد الإلكتروني والدور المحدد' : 'A setup token is created for the email and role you choose'}
        footer={<>
          <SaveDraftButton draft={inviteDraft} />
          <div className="flex-1" />
          <Button variant="secondary" onClick={() => { setShowInvite(false); setInviteError(null); }}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <Button icon={<Mail className="size-4" />} loading={inviting} onClick={handleInvite}>
            {inviting ? (isAr ? 'جارٍ الإرسال…' : 'Sending…') : (isAr ? 'إرسال الدعوة' : 'Send invitation')}
          </Button>
        </>}
      >
        <DraftNotice draft={inviteDraft} />
        <FormGrid>
          <Field label={isAr ? 'البريد الإلكتروني' : 'Email address'} required>
            <Input type="email" dir="ltr" value={inviteForm.email} onChange={e => setInviteForm(f => ({ ...f, email: e.target.value }))} placeholder="user@example.com" />
          </Field>
          <Field label={isAr ? 'الدور الوظيفي' : 'Role'} required>
            <Select value={inviteForm.role} onChange={e => setInviteForm(f => ({ ...f, role: e.target.value as UserRole }))}>
              {ROLE_OPTIONS.map(r => <option key={r.value} value={r.value}>{isAr ? r.ar : r.en}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الاسم بالعربية' : 'Arabic name'} required>
            <Input dir="rtl" value={inviteForm.displayName} onChange={e => setInviteForm(f => ({ ...f, displayName: e.target.value }))} placeholder={isAr ? 'مثال: أحمد محمد' : 'e.g. أحمد محمد'} />
          </Field>
          <Field label={isAr ? 'الاسم بالإنجليزية' : 'English name'}>
            <Input dir="ltr" value={inviteForm.displayNameEn} onChange={e => setInviteForm(f => ({ ...f, displayNameEn: e.target.value }))} placeholder="e.g. Ahmed Mohammed" />
          </Field>
        </FormGrid>

        {inviteError && <Alert tone="bad" className="mt-4" icon={<TriangleAlert className="size-4" />}>{inviteError}</Alert>}

        <Alert tone="warn" className="mt-4" icon={<TriangleAlert className="size-4" />}>
          <strong>{isAr ? 'خطوة مهمة قبل الإرسال: ' : 'Important step before sending: '}</strong>
          {isAr
            ? 'تأكد من أن المستخدم مسجّل في Firebase Console أولًا. انتقل إلى Firebase ← Authentication ← Users ← Add User وأدخل البريد الإلكتروني نفسه مع كلمة مرور مؤقتة.'
            : 'Make sure the user is registered in Firebase Console first. Go to Firebase → Authentication → Users → Add User and enter the same email with a temporary password.'}
        </Alert>
      </Modal>
    </AppShell>
  );
}
