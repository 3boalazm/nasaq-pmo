'use client';
export const dynamic = 'force-dynamic';
import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { listSLAs, createSLA, type CreateSLAInput } from '@/lib/services/organizationService';
import type { ServiceLevelAgreement, SLAStatus } from '@/lib/types';

const PAGE_TITLE = { ar: 'سياسات مستوى الخدمة (SLA)', en: 'SLA Policies' };
type State = { status: 'loading' } | { status: 'done'; slas: ServiceLevelAgreement[] };
const STATUS_META: Record<SLAStatus, { ar: string; en: string; color: string; bg: string }> = {
  active:     { ar: 'سارٍ',   en: 'Active',     color: '#059669', bg: '#d1fae5' },
  expired:    { ar: 'منتهٍ',  en: 'Expired',    color: '#dc2626', bg: '#fee2e2' },
  draft:      { ar: 'مسودة',  en: 'Draft',      color: '#d97706', bg: '#fef3c7' },
  terminated: { ar: 'ملغى',   en: 'Terminated', color: '#6b7280', bg: '#f3f4f6' },
};
const BLANK: CreateSLAInput = { titleAr: '', titleEn: '', responseTimeHours: 24, resolutionTimeHours: 120 };

function HLabel({ h, isAr }: { h: number; isAr: boolean }) {
  if (h < 24) return <>{h}{' '}{isAr ? 'س' : 'h'}</>;
  const d = Math.round(h / 24);
  return <>{d}{' '}{isAr ? (d === 1 ? 'يوم' : 'أيام') : (d === 1 ? 'day' : 'days')}</>;
}

export default function SLAPage() {
  const { profile, locale, user } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateSLAInput>({ ...BLANK });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const draft = useFormDraft<CreateSLAInput>({
    formKey: 'org:sla:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const isAr = locale === 'ar';
  const canEdit = ['org_admin','platform_admin','pmo_director'].includes(profile?.role ?? '');

  const load = useCallback(() => {
    if (!profile?.orgId) return;
    listSLAs(profile.orgId).then(slas => setState({ status: 'done', slas })).catch(() => setState({ status: 'done', slas: [] }));
  }, [profile?.orgId]);
  useEffect(() => { load(); }, [load]);

  async function handleAdd() {
    if (!form.titleAr.trim()) { setFormError(isAr ? 'العنوان مطلوب' : 'Title is required'); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true); setFormError('');
    try { await createSLA(profile.orgId, user.uid, form); void draft.clear(); setShowForm(false); setForm({ ...BLANK }); load(); }
    catch (e) { setFormError(String(e)); } finally { setSaving(false); }
  }

  const inp: React.CSSProperties = { width: '100%', padding: '8px 11px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 7, background: 'var(--color-bg-card)', boxSizing: 'border-box', fontFamily: 'inherit' };
  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: 6 }}>
          <Link href="/organization" style={{ color: 'inherit', textDecoration: 'none' }}>{isAr ? 'ملف المنظمة' : 'Organization'}</Link>
          <span>›</span><span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>SLA</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 13, color: 'var(--color-text-muted)' }}>{state.status === 'done' ? (isAr ? `${state.slas.length} اتفاقية` : `${state.slas.length} policies`) : ''}</span>
          {canEdit && <button onClick={() => setShowForm(s => !s)} style={{ padding: '7px 18px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{isAr ? '+ إضافة اتفاقية SLA' : '+ Add SLA Policy'}</button>}
        </div>
        {showForm && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--gold-border)', borderRadius: 12, padding: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>{isAr ? '➕ اتفاقية SLA جديدة' : '➕ New SLA Policy'}</div>
            <DraftNotice draft={draft} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div><label style={lbl}>{isAr ? 'العنوان (عربي) *' : 'Title (AR) *'}</label><input dir="rtl" value={form.titleAr} onChange={e => setForm(f => ({ ...f, titleAr: e.target.value }))} style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'العنوان (إنجليزي)' : 'Title (EN)'}</label><input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} style={inp} /></div>
              <div>
                <label style={lbl}>{isAr ? `وقت الاستجابة (ساعات): ${form.responseTimeHours}` : `Response Time (hours): ${form.responseTimeHours}`}</label>
                <input type="range" min={1} max={168} value={form.responseTimeHours} onChange={e => setForm(f => ({ ...f, responseTimeHours: Number(e.target.value) }))} style={{ width: '100%' }} />
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}><HLabel h={form.responseTimeHours} isAr={isAr} /></div>
              </div>
              <div>
                <label style={lbl}>{isAr ? `وقت الحل (ساعات): ${form.resolutionTimeHours}` : `Resolution Time (hours): ${form.resolutionTimeHours}`}</label>
                <input type="range" min={1} max={720} value={form.resolutionTimeHours} onChange={e => setForm(f => ({ ...f, resolutionTimeHours: Number(e.target.value) }))} style={{ width: '100%' }} />
                <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}><HLabel h={form.resolutionTimeHours} isAr={isAr} /></div>
              </div>
              <div><label style={lbl}>{isAr ? 'نسبة الإتاحة المستهدفة (%)' : 'Uptime Target (%)'}</label><input type="number" min={0} max={100} step={0.1} value={form.uptimeTarget ?? ''} onChange={e => setForm(f => ({ ...f, uptimeTarget: e.target.value ? Number(e.target.value) : undefined }))} placeholder="e.g. 99.9" style={inp} /></div>
              <div><label style={lbl}>{isAr ? 'ملاحظات' : 'Notes'}</label><input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} style={inp} /></div>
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
        {state.status === 'done' && state.slas.length === 0 && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px dashed var(--color-border)', borderRadius: 14, padding: '48px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>📋</div>
            <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--navy-mid)' }}>{isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}</p>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--color-text-muted)' }}>{isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}</p>
            {canEdit && <button onClick={() => setShowForm(true)} style={{ padding: '8px 20px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>{isAr ? '+ إضافة اتفاقية SLA' : '+ Add SLA Policy'}</button>}
          </div>
        )}
        {state.status === 'done' && state.slas.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {state.slas.map(sla => {
              const sm = STATUS_META[sla.status];
              return (
                <div key={sla.id} className="card" style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 3 }}>
                      <span style={{ fontFamily: 'monospace', fontSize: 10, color: 'var(--color-text-muted)' }}>{sla.ref}</span>
                      <span style={{ fontSize: 11, fontWeight: 600, color: sm.color, background: sm.bg, padding: '2px 8px', borderRadius: 99 }}>{isAr ? sm.ar : sm.en}</span>
                    </div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--navy-mid)' }}>{isAr ? sla.title.ar : sla.title.en}</div>
                  </div>
                  <div style={{ display: 'flex', gap: 20, flexShrink: 0 }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#2563eb' }}><HLabel h={sla.responseTimeHours} isAr={isAr} /></div>
                      <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{isAr ? 'استجابة' : 'Response'}</div>
                    </div>
                    <div style={{ width: 1, background: 'var(--color-border)' }} />
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#059669' }}><HLabel h={sla.resolutionTimeHours} isAr={isAr} /></div>
                      <div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{isAr ? 'حل' : 'Resolution'}</div>
                    </div>
                    {sla.uptimeTarget !== undefined && <><div style={{ width: 1, background: 'var(--color-border)' }} /><div style={{ textAlign: 'center' }}><div style={{ fontSize: 18, fontWeight: 800, color: '#7c3aed' }}>{sla.uptimeTarget}%</div><div style={{ fontSize: 10, color: 'var(--color-text-muted)' }}>{isAr ? 'إتاحة' : 'Uptime'}</div></div></>}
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
