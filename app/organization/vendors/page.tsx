'use client';
export const dynamic = 'force-dynamic';
import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { listVendors, createVendor, type CreateVendorInput } from '@/lib/services/organizationService';
import type { Vendor, VendorStatus } from '@/lib/types';

const PAGE_TITLE = { ar: 'الموردون والشركاء', en: 'Vendors & Partners' };
type State = { status: 'loading' } | { status: 'done'; vendors: Vendor[] };
const STATUS_META: Record<VendorStatus, { ar: string; en: string; color: string; bg: string }> = {
  active:      { ar: 'نشط',    en: 'Active',      color: '#059669', bg: '#d1fae5' },
  inactive:    { ar: 'غير نشط', en: 'Inactive',   color: '#6b7280', bg: '#f3f4f6' },
  blacklisted: { ar: 'محظور',  en: 'Blacklisted', color: '#dc2626', bg: '#fee2e2' },
};
const BLANK: CreateVendorInput = { nameAr: '', nameEn: '', categories: [], contactName: '', email: '', phone: '', cr: '' };

export default function VendorsPage() {
  const { profile, locale, user } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateVendorInput>({ ...BLANK });
  const [catInput, setCatInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const draft = useFormDraft<CreateVendorInput>({
    formKey: 'org:vendor:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const isAr = locale === 'ar';
  const canEdit = ['org_admin','platform_admin','pmo_director'].includes(profile?.role ?? '');

  const load = useCallback(() => {
    if (!profile?.orgId) return;
    listVendors(profile.orgId)
      .then(vendors => setState({ status: 'done', vendors }))
      .catch(() => setState({ status: 'done', vendors: [] }));
  }, [profile?.orgId]);
  useEffect(() => { load(); }, [load]);

  async function handleAdd() {
    if (!form.nameAr.trim()) { setFormError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setFormError('');
    try {
      await createVendor(profile.orgId, user.uid, form);
      void draft.clear();
      setShowForm(false); setForm({ ...BLANK }); setCatInput(''); load();
    } catch (e) { setFormError(String(e)); } finally { setSaving(false); }
  }

  const inp: React.CSSProperties = { width: '100%', padding: '8px 11px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 7, background: 'var(--color-bg-card)', boxSizing: 'border-box', fontFamily: 'inherit' };
  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: 6 }}>
          <Link href="/organization" style={{ color: 'inherit', textDecoration: 'none' }}>{isAr ? 'ملف المنظمة' : 'Organization'}</Link>
          <span>›</span><span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>{isAr ? 'الموردون' : 'Vendors'}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{state.status === 'done' ? (isAr ? `${state.vendors.length} مورد` : `${state.vendors.length} vendors`) : ''}</span>
          {canEdit && <button onClick={() => setShowForm(s => !s)} style={{ padding: '7px 18px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{isAr ? '+ إضافة مورد' : '+ Add Vendor'}</button>}
        </div>
        {showForm && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--gold-border)', borderRadius: 12, padding: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>{isAr ? '➕ مورد جديد' : '➕ New Vendor'}</div>
            <DraftNotice draft={draft} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div><label style={lbl}>{isAr ? 'الاسم (عربي) *' : 'Name (AR) *'}</label><input dir="rtl" value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'الاسم (إنجليزي)' : 'Name (EN)'}</label><input dir="ltr" value={form.nameEn ?? ''} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'جهة الاتصال' : 'Contact Name'}</label><input value={form.contactName ?? ''} onChange={e => setForm(f => ({ ...f, contactName: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'البريد الإلكتروني' : 'Email'}</label><input type="email" dir="ltr" value={form.email ?? ''} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'الهاتف' : 'Phone'}</label><input dir="ltr" value={form.phone ?? ''} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'السجل التجاري' : 'CR No.'}</label><input dir="ltr" value={form.cr ?? ''} onChange={e => setForm(f => ({ ...f, cr: e.target.value }))} style={inp} /></div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'التصنيفات (اكتب وأضغط Enter)' : 'Categories (type and press Enter)'}</label>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  {form.categories.map((c, i) => <span key={i} style={{ fontSize: 11, padding: '2px 10px', background: 'var(--gold-glow)', border: '1px solid var(--gold-border)', borderRadius: 99, display: 'flex', alignItems: 'center', gap: 4 }}>{c}<button onClick={() => setForm(f => ({ ...f, categories: f.categories.filter((_, j) => j !== i) }))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626', fontSize: 14, padding: 0, lineHeight: 1 }}>×</button></span>)}
                </div>
                <input value={catInput} onChange={e => setCatInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && catInput.trim()) { setForm(f => ({ ...f, categories: [...f.categories, catInput.trim()] })); setCatInput(''); e.preventDefault(); } }} placeholder={isAr ? 'مثال: software' : 'e.g. software'} style={inp} />
              </div>
            </div>
            {formError && <div style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>⚠️ {formError}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
              <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
              <button onClick={() => { setShowForm(false); setFormError(''); }} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid var(--color-border)', borderRadius: 7, cursor: 'pointer' }}>{isAr ? 'إلغاء' : 'Cancel'}</button>
              <button onClick={handleAdd} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : 'var(--navy-mid)', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>{saving ? '⏳' : (isAr ? '✅ حفظ' : '✅ Save')}</button>
            </div>
          </div>
        )}
        {state.status === 'loading' && <div className="skeleton" style={{ height: 240, borderRadius: 14 }} />}
        {state.status === 'done' && state.vendors.length === 0 && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px dashed var(--color-border)', borderRadius: 14, padding: '48px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🤝</div>
            <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--navy-mid)' }}>{isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}</p>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--color-text-muted)' }}>{isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}</p>
            {canEdit && <button onClick={() => setShowForm(true)} style={{ padding: '8px 20px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{isAr ? '+ إضافة مورد' : '+ Add Vendor'}</button>}
          </div>
        )}
        {state.status === 'done' && state.vendors.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {state.vendors.map(v => {
              const sm = STATUS_META[v.status];
              return (
                <div key={v.id} className="card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'flex-start', gap: 14 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 4 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 10, color: 'var(--color-text-muted)' }}>{v.ref}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? sm.ar : sm.en}</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--navy-mid)' }}>{isAr ? v.name.ar : v.name.en}</div>
                    {v.contactName && <div style={{ fontSize: 12, color: 'var(--color-text-muted)', marginTop: 3 }}>👤 {v.contactName}</div>}
                    {v.categories.length > 0 && (
                      <div style={{ display: 'flex', gap: 5, marginTop: 7, flexWrap: 'wrap' }}>
                        {v.categories.map((c, i) => <span key={i} style={{ fontSize: 10, padding: '2px 8px', borderRadius: 99, background: 'var(--color-bg)', border: '1px solid var(--color-border)', color: 'var(--color-text-secondary)' }}>{c}</span>)}
                      </div>
                    )}
                  </div>
                  <div style={{ textAlign: 'center', flexShrink: 0 }}>
                    <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--navy-mid)' }}>{v.activeContractsCount}</div>
                    <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{isAr ? 'عقود' : 'contracts'}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
