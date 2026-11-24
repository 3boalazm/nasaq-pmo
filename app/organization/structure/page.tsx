'use client';

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { AppShell } from '@/components/layout/AppShell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  listUniversityEntities,
  createUniversityEntity,
  type CreateEntityInput,
} from '@/lib/services/organizationService';
import type { UniversityEntity, UniversityEntityType } from '@/lib/types';

const PAGE_TITLE = { ar: 'الهيكل التنظيمي', en: 'Organizational Structure' };

const TYPE_META: Record<UniversityEntityType, { ar: string; en: string; color: string; bg: string; icon: string }> = {
  university: { ar: 'الجامعة',     en: 'University',    color: '#7c3aed', bg: '#ede9fe', icon: '🎓' },
  center:     { ar: 'المركز',      en: 'Center',        color: '#c9983a', bg: '#fef3c7', icon: '🖥️' },
  department: { ar: 'إدارة',       en: 'Department',    color: '#2563eb', bg: '#dbeafe', icon: '🏢' },
  deanship:   { ar: 'عمادة',       en: 'Deanship',      color: '#0891b2', bg: '#e0f2fe', icon: '🏛️' },
  college:    { ar: 'كلية',        en: 'College',       color: '#059669', bg: '#d1fae5', icon: '🏫' },
  unit:       { ar: 'وحدة / قسم',  en: 'Unit',          color: '#6b7280', bg: '#f3f4f6', icon: '⚙️' },
  committee:  { ar: 'لجنة',        en: 'Committee',     color: '#dc2626', bg: '#fee2e2', icon: '🏛️' },
  other:      { ar: 'أخرى',        en: 'Other',         color: '#9ca3af', bg: '#f9fafb', icon: '📌' },
};

const TYPE_OPTIONS: UniversityEntityType[] = ['university','center','college','deanship','department','unit','committee','other'];

const BLANK: CreateEntityInput = { nameAr: '', nameEn: '', type: 'department', code: '', parentEntityId: '', headName: '', email: '' };

type State = { status: 'loading' } | { status: 'done'; entities: UniversityEntity[] };

function EntityRow({ e, children, isAr, depth = 0 }: { e: UniversityEntity; children: UniversityEntity[]; isAr: boolean; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);
  const meta = TYPE_META[e.type] ?? TYPE_META.other;
  return (
    <div style={{ marginInlineStart: depth > 0 ? 22 : 0 }}>
      <div onClick={() => children.length && setOpen(o => !o)} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 13px', borderRadius: 9, marginBottom: 3, border: `1px solid ${meta.color}25`, background: depth === 0 ? meta.bg : 'var(--color-bg-card)', cursor: children.length ? 'pointer' : 'default', transition: 'background .15s' }}>
        <span style={{ fontSize: 16, flexShrink: 0 }}>{meta.icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: depth < 2 ? 700 : 500, color: 'var(--navy-mid)', lineHeight: 1.3 }}>{isAr ? e.name.ar : e.name.en}</div>
          {e.code && <div style={{ fontSize: 10, fontFamily: 'monospace', color: 'var(--color-text-muted)' }}>{e.code}</div>}
        </div>
        <span style={{ fontSize: 10, fontWeight: 700, color: meta.color, background: meta.bg, padding: '2px 8px', borderRadius: 99, flexShrink: 0 }}>{isAr ? meta.ar : meta.en}</span>
        {children.length > 0 && <span style={{ fontSize: 11, color: 'var(--color-text-muted)', flexShrink: 0 }}>{open ? '▲' : '▼'} {children.length}</span>}
      </div>
      {open && children.length > 0 && (
        <div style={{ borderInlineStart: `2px solid ${meta.color}35`, marginInlineStart: 18, paddingInlineStart: 3 }}>
          {children.map(c => <EntityRow key={c.id} e={c} children={[]} isAr={isAr} depth={depth + 1} />)}
        </div>
      )}
    </div>
  );
}

export default function StructurePage() {
  const { profile, locale, user } = useAuth();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<CreateEntityInput>({ ...BLANK });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const draft = useFormDraft<CreateEntityInput>({
    formKey: 'org:entity:new', value: form, onRestore: setForm,
    open: showForm, onFound: () => setShowForm(true),
  });
  const isAr = locale === 'ar';

  const canEdit = ['org_admin','platform_admin','pmo_director'].includes(profile?.role ?? '');

  const load = useCallback(() => {
    if (!profile?.orgId) return;
    setState({ status: 'loading' });
    listUniversityEntities(profile.orgId)
      .then(entities => setState({ status: 'done', entities }))
      .catch(() => setState({ status: 'done', entities: [] }));
  }, [profile?.orgId]);

  useEffect(() => { load(); }, [load]);

  async function handleAdd() {
    if (!form.nameAr.trim()) { setFormError(isAr ? 'الاسم مطلوب' : 'Name is required'); return; }
    if (!profile?.orgId || !user) return;
    setSaving(true);
    setFormError('');
    try {
      await createUniversityEntity(profile.orgId, user.uid, form);
      void draft.clear();
      setShowForm(false);
      setForm({ ...BLANK });
      load();
    } catch (e) { setFormError(String(e)); }
    finally { setSaving(false); }
  }

  const inp: React.CSSProperties = { width: '100%', padding: '8px 11px', fontSize: 13, border: '1px solid var(--color-border)', borderRadius: 7, background: 'var(--color-bg-card)', boxSizing: 'border-box', fontFamily: 'inherit' };
  const lbl: React.CSSProperties = { display: 'block', fontSize: 12, fontWeight: 600, color: '#374151', marginBottom: 4 };

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <div dir={isAr ? 'rtl' : 'ltr'} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>

        <div style={{ fontSize: 12, color: 'var(--color-text-muted)', display: 'flex', gap: 6, alignItems: 'center' }}>
          <Link href="/organization" style={{ color: 'inherit', textDecoration: 'none' }}>{isAr ? 'ملف المنظمة' : 'Organization'}</Link>
          <span>›</span>
          <span style={{ color: 'var(--color-gold)', fontWeight: 600 }}>{isAr ? 'الهيكل' : 'Structure'}</span>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ fontSize: 14, color: 'var(--color-text-muted)' }}>
            {state.status === 'done' ? (isAr ? `${state.entities.length} كيان تنظيمي` : `${state.entities.length} entities`) : ''}
          </div>
          {canEdit && (
            <button onClick={() => setShowForm(s => !s)} style={{ padding: '7px 18px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
              {isAr ? '+ إضافة جهة' : '+ Add Entity'}
            </button>
          )}
        </div>

        {/* Add form */}
        {showForm && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px solid var(--gold-border)', borderRadius: 12, padding: 18 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-mid)', marginBottom: 14 }}>{isAr ? '➕ إضافة كيان تنظيمي جديد' : '➕ New Organizational Entity'}</div>
            <DraftNotice draft={draft} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 12 }}>
              <div>
                <label style={lbl}>{isAr ? 'الاسم (عربي) *' : 'Name (Arabic) *'}</label>
                <input dir="rtl" value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))} placeholder={isAr ? 'اسم الكيان...' : 'Entity name...'} style={inp} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}</label>
                <input dir="ltr" value={form.nameEn ?? ''} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} placeholder="Entity name..." style={inp} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'النوع *' : 'Type *'}</label>
                <select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as UniversityEntityType }))} style={inp}>
                  {TYPE_OPTIONS.map(t => <option key={t} value={t}>{isAr ? TYPE_META[t].ar : TYPE_META[t].en}</option>)}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الرمز المختصر' : 'Code'}</label>
                <input value={form.code ?? ''} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} placeholder="e.g. CITC" style={inp} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'الجهة الأم (ID)' : 'Parent Entity (ID)'}</label>
                <select value={form.parentEntityId ?? ''} onChange={e => setForm(f => ({ ...f, parentEntityId: e.target.value || undefined }))} style={inp}>
                  <option value="">{isAr ? '— بدون جهة أم' : '— No parent'}</option>
                  {state.status === 'done' && state.entities.map(e => (
                    <option key={e.id} value={e.id}>{isAr ? e.name.ar : e.name.en}</option>
                  ))}
                </select>
              </div>
              <div>
                <label style={lbl}>{isAr ? 'اسم المسؤول' : 'Head Name'}</label>
                <input value={form.headName ?? ''} onChange={e => setForm(f => ({ ...f, headName: e.target.value }))} style={inp} />
              </div>
              <div>
                <label style={lbl}>{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                <input type="email" dir="ltr" value={form.email ?? ''} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} style={inp} />
              </div>
            </div>
            {formError && <div style={{ color: '#dc2626', fontSize: 12, marginBottom: 10 }}>⚠️ {formError}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', alignItems: 'center', flexWrap: 'wrap' }}>
              <SaveDraftButton draft={draft} style={{ padding: '7px 14px', fontSize: 12 }} />
              <button onClick={() => { setShowForm(false); setFormError(''); }} style={{ padding: '7px 16px', fontSize: 12, background: 'transparent', border: '1px solid var(--color-border)', borderRadius: 7, cursor: 'pointer' }}>{isAr ? 'إلغاء' : 'Cancel'}</button>
              <button onClick={handleAdd} disabled={saving} style={{ padding: '7px 18px', fontSize: 12, fontWeight: 700, background: saving ? '#94a3b8' : 'var(--navy-mid)', color: '#fff', border: 'none', borderRadius: 7, cursor: saving ? 'not-allowed' : 'pointer' }}>
                {saving ? '⏳' : (isAr ? '✅ حفظ' : '✅ Save')}
              </button>
            </div>
          </div>
        )}

        {state.status === 'loading' && <div className="skeleton" style={{ height: 360, borderRadius: 14 }} />}

        {state.status === 'done' && state.entities.length === 0 && (
          <div style={{ background: 'var(--color-bg-card)', border: '1px dashed var(--color-border)', borderRadius: 14, padding: '48px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: 36, marginBottom: 12 }}>🏗️</div>
            <p style={{ margin: '0 0 6px', fontWeight: 600, color: 'var(--navy-mid)' }}>{isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}</p>
            <p style={{ margin: '0 0 20px', fontSize: 13, color: 'var(--color-text-muted)' }}>
              {isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
            </p>
            {canEdit && (
              <button onClick={() => setShowForm(true)} style={{ padding: '8px 20px', background: 'var(--gold)', color: 'var(--navy)', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 700, cursor: 'pointer' }}>
                {isAr ? '+ إضافة أول كيان تنظيمي' : '+ Add First Entity'}
              </button>
            )}
          </div>
        )}

        {state.status === 'done' && state.entities.length > 0 && (() => {
          const byParent: Record<string, UniversityEntity[]> = {};
          for (const e of state.entities) {
            const key = e.parentEntityId ?? '__root__';
            byParent[key] = byParent[key] ?? [];
            byParent[key].push(e);
          }
          const roots = byParent['__root__'] ?? [];
          return (
            <div className="card" style={{ padding: '20px 22px' }}>
              {roots.map(root => (
                <EntityRow key={root.id} e={root} children={byParent[root.id] ?? []} isAr={isAr} depth={0} />
              ))}
            </div>
          );
        })()}
      </div>
    </AppShell>
  );
}
