'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  getBenefits, createBenefit,
  type CreateBenefitInput, type BenefitFilters,
} from '@/lib/services/benefitService';
import type { Benefit, BenefitStatus } from '@/lib/types';

const PAGE_TITLE = { ar: 'تحقيق الفوائد', en: 'Benefits Realization' };

// ─── Label maps ───────────────────────────────────────────────────────────────

const STATUS_CFG: Record<string, { ar: string; en: string; color: string; bg: string }> = {
  planned:            { ar: 'مخطط',          en: 'Planned',            color: '#6b7280', bg: '#f3f4f6' },
  in_progress:        { ar: 'جارٍ',           en: 'In Progress',        color: '#2563eb', bg: '#dbeafe' },
  realized:           { ar: 'محقق ✓',         en: 'Realized ✓',         color: '#059669', bg: '#d1fae5' },
  partially_realized: { ar: 'محقق جزئياً',    en: 'Partially Realized', color: '#d97706', bg: '#fef3c7' },
  not_realized:       { ar: 'لم يتحقق',       en: 'Not Realized',       color: '#dc2626', bg: '#fee2e2' },
  cancelled:          { ar: 'ملغى',           en: 'Cancelled',          color: '#94a3b8', bg: '#f1f5f9' },
  // Legacy
  tracking:           { ar: 'تتبع',           en: 'Tracking',           color: '#d97706', bg: '#fef3c7' },
  achieved:           { ar: 'محقق',           en: 'Achieved',           color: '#059669', bg: '#d1fae5' },
  not_achieved:       { ar: 'لم يتحقق',       en: 'Not Achieved',       color: '#dc2626', bg: '#fee2e2' },
};

const CATEGORY_CFG: Record<string, { ar: string; en: string; color: string }> = {
  financial:      { ar: 'مالي',           en: 'Financial',      color: '#c9983a' },
  operational:    { ar: 'تشغيلي',         en: 'Operational',    color: '#2563eb' },
  customer:       { ar: 'خدمة العملاء',   en: 'Customer',       color: '#7c3aed' },
  compliance:     { ar: 'امتثال',          en: 'Compliance',     color: '#059669' },
  risk_reduction: { ar: 'تخفيض المخاطر', en: 'Risk Reduction',  color: '#dc2626' },
  capability:     { ar: 'قدرات',           en: 'Capability',     color: '#0f766e' },
  other:          { ar: 'أخرى',            en: 'Other',          color: '#6b7280' },
  // Legacy BenefitType values
  strategic:      { ar: 'استراتيجي',      en: 'Strategic',      color: '#8b5cf6' },
  social:         { ar: 'اجتماعي',        en: 'Social',         color: '#10b981' },
};

const STATUS_FILTER_OPTS: { value: '' | BenefitStatus; ar: string; en: string }[] = [
  { value: '',                   ar: 'الكل',          en: 'All' },
  { value: 'planned',            ar: 'مخطط',          en: 'Planned' },
  { value: 'in_progress',        ar: 'جارٍ',           en: 'In Progress' },
  { value: 'realized',           ar: 'محقق',           en: 'Realized' },
  { value: 'partially_realized', ar: 'محقق جزئياً',   en: 'Partially' },
  { value: 'not_realized',       ar: 'لم يتحقق',      en: 'Not Realized' },
  { value: 'cancelled',          ar: 'ملغى',           en: 'Cancelled' },
];

const CATEGORY_FILTER_OPTS = [
  { value: '',             ar: 'كل التصنيفات',    en: 'All Categories' },
  { value: 'financial',    ar: 'مالي',            en: 'Financial' },
  { value: 'operational',  ar: 'تشغيلي',          en: 'Operational' },
  { value: 'customer',     ar: 'خدمة العملاء',    en: 'Customer' },
  { value: 'compliance',   ar: 'امتثال',           en: 'Compliance' },
  { value: 'risk_reduction',ar: 'تخفيض المخاطر', en: 'Risk Reduction' },
  { value: 'capability',   ar: 'قدرات',            en: 'Capability' },
  { value: 'other',        ar: 'أخرى',             en: 'Other' },
];

const BLANK: CreateBenefitInput = {
  name: '', category: 'other', status: 'planned',
  baselineValue: 0, targetValue: 0, actualValue: 0,
  unit: '', ownerName: '', notes: '',
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BenefitsPage() {
  const { user, profile, locale } = useAuth();
  const isAr = locale === 'ar';
  const dir  = isAr ? 'rtl' : 'ltr';

  // Data
  const [benefits,  setBenefits]  = useState<Benefit[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filters
  const [statusFilter,   setStatusFilter]   = useState<'' | BenefitStatus>('');
  const [categoryFilter, setCategoryFilter] = useState('');

  // Create form
  const [showForm,  setShowForm]  = useState(false);
  const [form,      setForm]      = useState<CreateBenefitInput>({ ...BLANK });
  const [saving,    setSaving]    = useState(false);
  const [formError, setFormError] = useState('');

  const draft = useFormDraft<CreateBenefitInput>({
    formKey: 'benefit:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });

  // Load
  useEffect(() => {
    if (!profile?.orgId) return;
    setLoading(true);
    const filters: BenefitFilters = {};
    if (statusFilter)   filters.status   = statusFilter;
    if (categoryFilter) filters.category = categoryFilter as Benefit['category'];
    getBenefits(profile.orgId, filters)
      .then(list => { setBenefits(list); setLoading(false); })
      .catch(err => { setLoadError(String(err)); setLoading(false); });
  }, [profile?.orgId, statusFilter, categoryFilter]);

  // Derived KPIs
  const total      = benefits.length;
  const realized   = benefits.filter(b => b.status === 'realized' || b.status === 'achieved').length;
  const inProgress = benefits.filter(b => b.status === 'in_progress' || b.status === 'tracking').length;
  const avgPct     = total
    ? Math.round(benefits.reduce((s, b) => {
        const t = b.targetValue ?? b.target ?? 0;
        const a = b.actualValue ?? b.actual ?? 0;
        return s + (t > 0 ? (a / t) * 100 : (b.achievementPercentage ?? 0));
      }, 0) / total)
    : 0;

  async function handleCreate() {
    if (!form.name.trim()) { setFormError(isAr ? 'اسم الفائدة مطلوب' : 'Name is required'); return; }
    if (!profile?.orgId || !user?.uid) return;
    setSaving(true); setFormError('');
    try {
      const id = await createBenefit(profile.orgId, user.uid, form);
      const newB: Benefit = {
        id, orgId: profile.orgId, ref: `BEN-${(total + 1).toString().padStart(3, '0')}`,
        name: form.name, description: { ar: form.name, en: form.name },
        owner: form.ownerName ?? '', type: (form.category ?? 'other') as Benefit['type'],
        baseline: form.baselineValue ?? 0, target: form.targetValue ?? 0,
        actual: form.actualValue ?? 0, achievementPercentage: 0,
        unit: form.unit ?? '', status: form.status ?? 'planned',
        category: form.category, baselineValue: form.baselineValue,
        targetValue: form.targetValue, actualValue: form.actualValue,
        ownerName: form.ownerName, notes: form.notes,
        createdAt: new Date(), updatedAt: new Date(), createdBy: user.uid, updatedBy: user.uid,
      };
      setBenefits(prev => [newB, ...prev]);
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK });
    } catch { setFormError(isAr ? 'فشل الحفظ' : 'Save failed'); }
    finally { setSaving(false); }
  }

  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };
  const inp: React.CSSProperties = { width: '100%', padding: '8px 11px', fontSize: 13, border: '1px solid #e2e8f4', borderRadius: 7, background: '#fff', color: '#0f1f3d', outline: 'none', boxSizing: 'border-box', fontFamily: 'inherit' };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={dir} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        {/* ── KPI cards ────────────────────────────────────────────────── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12 }}>
          {[
            { l: isAr ? 'إجمالي الفوائد' : 'Total Benefits',     v: total,      c: '#2d5aff' },
            { l: isAr ? 'محققة'          : 'Realized',            v: realized,   c: '#059669' },
            { l: isAr ? 'جارية'          : 'In Progress',         v: inProgress, c: '#2563eb' },
            { l: isAr ? 'متوسط التقدم'  : 'Avg Progress',        v: `${avgPct}%`, c: '#d97706' },
          ].map((s, i) => (
            <div key={i} style={{ background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 12, padding: '16px 18px', position: 'relative', overflow: 'hidden' }}>
              <div style={{ fontSize: 24, fontWeight: 800, color: s.c }}>{s.v}</div>
              <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 4 }}>{s.l}</div>
              <div style={{ position: 'absolute', top: 0, right: 0, width: 3, height: '100%', background: s.c, borderRadius: '0 12px 12px 0' }} />
            </div>
          ))}
        </div>

        {/* ── Toolbar: filters + add button ────────────────────────────── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as '' | BenefitStatus)}
              style={{ padding: '6px 10px', fontSize: 12, borderRadius: 7, border: '1px solid #e2e8f4', background: '#fff', cursor: 'pointer' }}>
              {STATUS_FILTER_OPTS.map(o => (
                <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
              ))}
            </select>
            <select value={categoryFilter} onChange={e => setCategoryFilter(e.target.value)}
              style={{ padding: '6px 10px', fontSize: 12, borderRadius: 7, border: '1px solid #e2e8f4', background: '#fff', cursor: 'pointer' }}>
              {CATEGORY_FILTER_OPTS.map(o => (
                <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
              ))}
            </select>
          </div>
          <button onClick={() => { setShowForm(!showForm); setFormError(''); setForm({ ...BLANK }); }}
            style={{ padding: '8px 16px', fontSize: 13, fontWeight: 600, background: 'var(--color-navy)', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer', whiteSpace: 'nowrap' }}>
            {showForm ? (isAr ? '✕ إلغاء' : '✕ Cancel') : (isAr ? '+ فائدة جديدة' : '+ New Benefit')}
          </button>
        </div>

        {/* ── Create form ───────────────────────────────────────────────── */}
        {showForm && (
          <div style={{ background: '#f8fff8', border: '1.5px solid #86efac', borderRadius: 14, padding: 20 }}>
            <h3 style={{ margin: '0 0 16px', fontSize: 14, fontWeight: 800, color: '#0f1f3d' }}>
              💎 {isAr ? 'تسجيل فائدة جديدة' : 'Register New Benefit'}
            </h3>
            <DraftNotice draft={draft} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'اسم الفائدة *' : 'Benefit Name *'}</label>
                <input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder={isAr ? 'مثال: تخفيض تكاليف التشغيل بنسبة 20%' : 'e.g. Reduce operational costs by 20%'} style={inp} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'التصنيف' : 'Category'}</label>
                <select value={form.category ?? 'other'} onChange={e => setForm(f => ({ ...f, category: e.target.value as Benefit['category'] }))} style={inp}>
                  {CATEGORY_FILTER_OPTS.filter(o => o.value).map(o => (
                    <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الحالة' : 'Status'}</label>
                <select value={form.status ?? 'planned'} onChange={e => setForm(f => ({ ...f, status: e.target.value as BenefitStatus }))} style={inp}>
                  {STATUS_FILTER_OPTS.filter(o => o.value).map(o => (
                    <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'القيمة الأساسية' : 'Baseline Value'}</label>
                <input type="number" value={form.baselineValue ?? ''} min="0"
                  onChange={e => setForm(f => ({ ...f, baselineValue: Number(e.target.value) }))} style={inp} placeholder="0" />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'القيمة المستهدفة' : 'Target Value'}</label>
                <input type="number" value={form.targetValue ?? ''} min="0"
                  onChange={e => setForm(f => ({ ...f, targetValue: Number(e.target.value) }))} style={inp} placeholder="0" />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'القيمة الفعلية' : 'Actual Value'}</label>
                <input type="number" value={form.actualValue ?? ''} min="0"
                  onChange={e => setForm(f => ({ ...f, actualValue: Number(e.target.value) }))} style={inp} placeholder="0" />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الوحدة' : 'Unit'}</label>
                <input value={form.unit ?? ''} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                  placeholder={isAr ? 'مثال: ريال، %، ساعة' : 'e.g. SAR, %, hours'} style={inp} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'المالك' : 'Owner'}</label>
                <input value={form.ownerName ?? ''} onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))}
                  placeholder={isAr ? 'اسم المالك' : 'Owner name'} style={inp} />
              </div>
              <div style={{ gridColumn: '1/-1' }}>
                <label style={lbl}>{isAr ? 'ملاحظات' : 'Notes'}</label>
                <input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder={isAr ? 'ملاحظات أو طريقة القياس...' : 'Notes or measurement method...'} style={inp} />
              </div>
            </div>
            {formError && <p style={{ color: '#dc2626', fontSize: 12, marginTop: 8 }}>⚠️ {formError}</p>}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 16, alignItems: 'center', flexWrap: 'wrap' }}>
              <SaveDraftButton draft={draft} />
              <button onClick={() => setShowForm(false)} style={{ padding: '9px 20px', fontSize: 13, background: 'transparent', border: '1px solid #e2e8f4', borderRadius: 8, cursor: 'pointer', color: '#4a5673' }}>
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button onClick={handleCreate} disabled={saving}
                style={{ padding: '9px 24px', fontSize: 13, fontWeight: 700, background: saving ? '#94a3b8' : '#059669', color: '#fff', border: 'none', borderRadius: 8, cursor: saving ? 'not-allowed' : 'pointer' }}>
                {saving ? (isAr ? '⏳ جار الحفظ...' : '⏳ Saving...') : (isAr ? '✅ حفظ الفائدة' : '✅ Save Benefit')}
              </button>
            </div>
          </div>
        )}

        {/* ── States ───────────────────────────────────────────────────── */}
        {loading && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {[1, 2, 3, 4].map(i => (
              <div key={i} style={{ height: 160, background: 'var(--color-bg-card)', border: '1px solid var(--color-border)', borderRadius: 14 }} />
            ))}
          </div>
        )}

        {!loading && loadError && (
          <div style={{ background: '#fee2e2', border: '1px solid #fca5a5', borderRadius: 12, padding: '16px 20px', color: '#991b1b' }}>
            <strong>Error: </strong>{loadError}
          </div>
        )}

        {!loading && !loadError && benefits.length === 0 && (
          <div style={{ textAlign: 'center', padding: '64px 20px', color: 'var(--color-text-muted)' }}>
            <div style={{ fontSize: 44, marginBottom: 12 }}>💎</div>
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
              {isAr ? 'لا توجد فوائد مسجلة' : 'No benefits recorded yet'}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              {isAr ? 'أضف فوائد لتتبع قيمة المشاريع' : 'Add benefits to track project value delivery'}
            </div>
          </div>
        )}

        {/* ── Benefits grid ─────────────────────────────────────────────── */}
        {!loading && !loadError && benefits.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
            {benefits.map(b => {
              const nameDisplay = b.name || b.description?.ar || '—';
              const catKey  = b.category ?? b.type ?? 'other';
              const catCfg  = CATEGORY_CFG[catKey] ?? CATEGORY_CFG.other;
              const stCfg   = STATUS_CFG[b.status ?? 'planned'] ?? STATUS_CFG.planned;
              const baseline = b.baselineValue ?? b.baseline ?? 0;
              const target   = b.targetValue   ?? b.target   ?? 0;
              const actual   = b.actualValue   ?? b.actual   ?? 0;
              const pct = target > 0
                ? Math.min(100, Math.round((actual / target) * 100))
                : (b.achievementPercentage ?? 0);

              return (
                <div key={b.id} style={{
                  background: 'var(--color-bg-card)', border: '1px solid var(--color-border)',
                  borderRadius: 14, padding: 20, borderRight: `3px solid ${catCfg.color}`,
                }}>
                  {/* Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: 9, fontWeight: 700, color: 'var(--color-text-muted)' }}>{b.ref}</span>
                        <span style={{ fontSize: 11, fontWeight: 600, color: catCfg.color, background: `${catCfg.color}14`, padding: '1px 7px', borderRadius: 99 }}>
                          {isAr ? catCfg.ar : catKey}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 4, color: 'var(--color-navy)' }}>
                        {nameDisplay}
                      </div>
                      {b.projectId && (
                        <div style={{ fontSize: 11, color: 'var(--color-text-muted)', marginTop: 2 }}>
                          {isAr ? 'مشروع:' : 'Project:'} <strong style={{ color: '#2d5aff' }}>{b.projectId.slice(0, 8)}…</strong>
                        </div>
                      )}
                      {(b.owner || b.ownerName) && (
                        <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>
                          👤 {b.ownerName || b.owner}
                        </div>
                      )}
                    </div>
                    <span style={{ background: stCfg.bg, color: stCfg.color, borderRadius: 99, padding: '2px 9px', fontSize: 10, fontWeight: 700, flexShrink: 0 }}>
                      {isAr ? stCfg.ar : stCfg.en}
                    </span>
                  </div>

                  {/* Values */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, padding: '10px 0', borderTop: '1px solid var(--color-border)', borderBottom: '1px solid var(--color-border)', marginBottom: 10 }}>
                    {[
                      [isAr ? 'الأساس' : 'Baseline', baseline],
                      [isAr ? 'المستهدف' : 'Target',   target],
                      [isAr ? 'الفعلي' : 'Actual',     actual],
                    ].map(([label, val]) => (
                      <div key={label as string} style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 9, color: 'var(--color-text-muted)', marginBottom: 3 }}>{label}</div>
                        <div style={{ fontSize: 15, fontWeight: 800 }}>
                          {val}{b.unit ? ` ${b.unit}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Progress */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5, fontSize: 12 }}>
                    <span style={{ color: 'var(--color-text-muted)' }}>
                      {isAr ? 'نسبة التقدم نحو الهدف' : 'Progress to target'}
                    </span>
                    <span style={{ fontWeight: 700, color: catCfg.color }}>{pct}%</span>
                  </div>
                  <div style={{ height: 6, background: '#f0f4f8', borderRadius: 3, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${pct}%`, background: catCfg.color, borderRadius: 3 }} />
                  </div>

                  {/* Notes */}
                  {b.notes && (
                    <div style={{ marginTop: 8, fontSize: 11, color: '#64748b', fontStyle: 'italic' }}>
                      💡 {b.notes}
                    </div>
                  )}

                  {/* Traceability chips */}
                  {(b.requestId || b.strategicObjectiveId) && (
                    <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {b.requestId && (
                        <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 10, background: '#dbeafe', color: '#1d4ed8' }}>
                          📥 {isAr ? 'طلب:' : 'Request:'} {b.requestId.slice(0, 8)}…
                        </span>
                      )}
                      {b.strategicObjectiveId && (
                        <span style={{ fontSize: 10, padding: '2px 7px', borderRadius: 10, background: '#fef3c7', color: '#92400e' }}>
                          🎯 {isAr ? 'هدف:' : 'Objective:'} {b.strategicObjectiveId}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
