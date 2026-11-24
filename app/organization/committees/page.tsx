'use client';
export const dynamic = 'force-dynamic';
import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { listCommittees, createCommittee, type CreateCommitteeInput } from '@/lib/services/organizationService';
import type { Committee, CommitteeType } from '@/lib/types';

const PAGE_TITLE = { ar: 'اللجان', en: 'Committees' };
type State = { status: 'loading' } | { status: 'done'; committees: Committee[] };
const TYPE_META: Record<CommitteeType, { ar: string; en: string; color: string; bg: string }> = {
  steering:    { ar: 'توجيهية',     en: 'Steering',    color: '#7c3aed', bg: '#ede9fe' },
  executive:   { ar: 'تنفيذية',     en: 'Executive',   color: '#c9983a', bg: '#fef3c7' },
  governance:  { ar: 'حوكمة',       en: 'Governance',  color: '#0f1f3d', bg: '#e0e7ff' },
  technical:   { ar: 'فنية',        en: 'Technical',   color: '#2563eb', bg: '#dbeafe' },
  evaluation:  { ar: 'تقييم',       en: 'Evaluation',  color: '#059669', bg: '#d1fae5' },
  pmo_review:  { ar: 'مراجعة PMO',  en: 'PMO Review',  color: '#dc2626', bg: '#fee2e2' },
  procurement: { ar: 'مشتريات',     en: 'Procurement', color: '#6b7280', bg: '#f3f4f6' },
};
const FREQ_META: Record<Committee['meetingFrequency'], { ar: string; en: string }> = {
  weekly: { ar: 'أسبوعي', en: 'Weekly' }, bi_weekly: { ar: 'نصف شهري', en: 'Bi-weekly' },
  monthly: { ar: 'شهري', en: 'Monthly' }, quarterly: { ar: 'ربع سنوي', en: 'Quarterly' },
  as_needed: { ar: 'عند الحاجة', en: 'As needed' },
};
const BLANK: CreateCommitteeInput = { nameAr: '', nameEn: '', type: 'governance', meetingFrequency: 'monthly', chairName: '' };

export default function CommitteesPage() {
  const { profile, locale, user } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateCommitteeInput>({ ...BLANK });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const draft = useFormDraft<CreateCommitteeInput>({
    formKey: 'org:committee:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const isAr = locale === 'ar';
  const canEdit = ['org_admin','platform_admin','pmo_director'].includes(profile?.role ?? '');

  const load = useCallback(() => {
    if (!profile?.orgId) return;
    listCommittees(profile.orgId)
      .then(committees => setState({ status: 'done', committees }))
      .catch(() => setState({ status: 'done', committees: [] }));
  }, [profile?.orgId]);
  useEffect(() => { load(); }, [load]);

  async function handleAdd() {
    if (!form.nameAr.trim()) { setFormError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setFormError('');
    try {
      await createCommittee(profile.orgId, user.uid, form);
      void draft.clear();
      setShowForm(false); setForm({ ...BLANK }); load();
    } catch (e) { setFormError(String(e)); } finally { setSaving(false); }
  }

  const inp: React.CSSProperties = { width: '100%', padding: '8px 11px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 7, background: 'var(--color-bg-card)', boxSizing: 'border-box', fontFamily: 'inherit' };
  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: 6 }}>
          <Link href="/organization" style={{ color: 'inherit', textDecoration: 'none' }}>{isAr ? 'ملف المنظمة' : 'Organization'}</Link>
          <span>›</span>
          <span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>{isAr ? 'اللجان' : 'Committees'}</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{state.status === 'done' ? (isAr ? `${state.committees.length} لجنة` : `${state.committees.length} committees`) : ''}</span>
          {canEdit && (
            <button onClick={() => setShowForm(s => !s)} style={{ padding: '7px 18px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              {isAr ? '+ إضافة لجنة' : '+ Add Committee'}
            </button>
          )}
        </div>
        {showForm && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--gold-border)', borderRadius: 12, padding: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>{isAr ? '➕ لجنة جديدة' : '➕ New Committee'}</div>
            <DraftNotice draft={draft} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div><label style={lbl}>{isAr ? 'الاسم (عربي) *' : 'Name (AR) *'}</label><input dir="rtl" value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'الاسم (إنجليزي)' : 'Name (EN)'}</label><input dir="ltr" value={form.nameEn ?? ''} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} style={inp} /></div>
              <div>
                <label style={lbl}>{isAr ? 'النوع' : 'Type'}</label>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as CommitteeType }))} style={inp}>
                  {(Object.keys(TYPE_META) as CommitteeType[]).map(t => <option key={t} value={t}>{isAr ? TYPE_META[t].ar : TYPE_META[t].en}</option>)}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'دورية الاجتماعات' : 'Frequency'}</label>
                <select value={form.meetingFrequency} onChange={e => setForm(f => ({ ...f, meetingFrequency: e.target.value as Committee['meetingFrequency'] }))} style={inp}>
                  {(Object.keys(FREQ_META) as Committee['meetingFrequency'][]).map(k => <option key={k} value={k}>{isAr ? FREQ_META[k].ar : FREQ_META[k].en}</option>)}
                </select>
              </div>
              <div><label style={lbl}>{isAr ? 'رئيس اللجنة' : 'Chair Name'}</label><input value={form.chairName ?? ''} onChange={e => setForm(f => ({ ...f, chairName: e.target.value }))} style={inp} /></div>
            </div>
            {formError && <div style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>⚠️ {formError}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
              <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
              <button onClick={() => { setShowForm(false); setFormError(''); }} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid var(--color-border)', borderRadius: 7, cursor: 'pointer' }}>{isAr ? 'إلغاء' : 'Cancel'}</button>
              <button onClick={handleAdd} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : 'var(--navy-mid)', color: '#fff', border: 'none', borderRadius: 7, cursor: 'pointer' }}>{saving ? '⏳' : (isAr ? '✅ حفظ' : '✅ Save')}</button>
            </div>
          </div>
        )}
        {state.status === 'loading' && <div className="skeleton" style={{ height: 280, borderRadius: 14 }} />}
        {state.status === 'done' && state.committees.length === 0 && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px dashed var(--color-border)', borderRadius: 14, padding: '48px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🏛️</div>
            <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--navy-mid)' }}>{isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}</p>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--color-text-muted)' }}>{isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}</p>
            {canEdit && <button onClick={() => setShowForm(true)} style={{ padding: '8px 20px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{isAr ? '+ إضافة لجنة' : '+ Add Committee'}</button>}
          </div>
        )}
        {state.status === 'done' && state.committees.length > 0 && (
          <div className="card" style={{ overflow: 'hidden' }}>
            <table className="data-table">
              <thead><tr><th>{isAr ? 'المرجع' : 'Ref'}</th><th>{isAr ? 'اسم اللجنة' : 'Name'}</th><th>{isAr ? 'النوع' : 'Type'}</th><th>{isAr ? 'دورية الاجتماعات' : 'Frequency'}</th><th>{isAr ? 'الحالة' : 'Status'}</th></tr></thead>
              <tbody>
                {state.committees.map(c => {
                  const tm = TYPE_META[c.type]; const fm = FREQ_META[c.meetingFrequency];
                  return (
                    <tr key={c.id}>
                      <td style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--color-text-muted)' }}>{c.ref}</td>
                      <td><div style={{ fontWeight: 600, fontSize: 13 }}>{isAr ? c.name.ar : c.name.en}</div>{c.chairName && <div style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>👤 {c.chairName}</div>}</td>
                      <td><span style={{ fontSize: 11, fontWeight: 600, color: tm.color, background: tm.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? tm.ar : tm.en}</span></td>
                      <td style={{ fontSize: 12 }}>{isAr ? fm.ar : fm.en}</td>
                      <td><span style={{ fontSize: 11, fontWeight: 600, color: c.isActive ? '#059669' : '#6b7280', background: c.isActive ? '#d1fae5' : '#f3f4f6', padding: '2px 8px', borderRadius: 99 }}>{c.isActive ? (isAr ? 'نشطة' : 'Active') : (isAr ? 'غير نشطة' : 'Inactive')}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
