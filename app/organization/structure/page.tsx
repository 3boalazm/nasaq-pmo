'use client';

/**
 * Organization structure — UI v2. Refs 2/14/16 (entity map sized by child units),
 * 4 (dark sub-nav). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Plus, Network, ChevronDown, Mail, UserRound } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs, ORG_EDIT_ROLES } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  listUniversityEntities,
  createUniversityEntity,
  type CreateEntityInput,
} from '@/lib/services/organizationService';
import type { UniversityEntity, UniversityEntityType } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, Stagger, Rise, KpiCard, EntityMap, EmptyState, Skeleton, Modal, Alert,
  Field, FormGrid, Input, Select, StatusChip, cn, motion, AnimatePresence, EASE,
  type MapNode, type Lang, type StatusMeta,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'الهيكل التنظيمي', en: 'Organizational Structure' };

const TYPE_META: Record<UniversityEntityType, StatusMeta> = {
  university: { ar: 'الجامعة',    en: 'University', tone: 'violet' },
  center:     { ar: 'المركز',     en: 'Center',     tone: 'accent' },
  department: { ar: 'إدارة',      en: 'Department', tone: 'info' },
  deanship:   { ar: 'عمادة',      en: 'Deanship',   tone: 'brand' },
  college:    { ar: 'كلية',       en: 'College',    tone: 'ok' },
  unit:       { ar: 'وحدة / قسم', en: 'Unit',       tone: 'neutral' },
  committee:  { ar: 'لجنة',       en: 'Committee',  tone: 'bad' },
  other:      { ar: 'أخرى',       en: 'Other',      tone: 'neutral' },
};

const TYPE_OPTIONS: UniversityEntityType[] = ['university','center','college','deanship','department','unit','committee','other'];

const BLANK: CreateEntityInput = { nameAr: '', nameEn: '', type: 'department', code: '', parentEntityId: '', headName: '', email: '' };

type State = { status: 'loading' } | { status: 'done'; entities: UniversityEntity[] };

function EntityRow({ e, byParent, lang, depth = 0 }: { e: UniversityEntity; byParent: Record<string, UniversityEntity[]>; lang: Lang; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);
  const children = byParent[e.id] ?? [];
  const isAr = lang === 'ar';
  return (
    <li>
      <button type="button" onClick={() => children.length && setOpen(o => !o)}
        className={cn('w-full flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-start transition-colors',
          depth === 0 ? 'bg-brand-soft/70 hover:bg-brand-soft' : 'hover:bg-surface-2',
          children.length ? 'cursor-pointer' : 'cursor-default')}>
        <span className={cn('grid place-items-center size-8 rounded-xl shrink-0 text-[12px] font-semibold',
          depth === 0 ? 'bg-night text-white' : 'bg-surface-3 text-ink-2')}>
          {(isAr ? e.name.ar : e.name.en || e.name.ar)?.trim().slice(0, 1) || '·'}
        </span>
        <div className="min-w-0 flex-1">
          <div className={cn('text-[13px] leading-snug truncate', depth < 2 ? 'font-semibold' : 'font-medium')}>{isAr ? e.name.ar : e.name.en}</div>
          <div className="flex flex-wrap items-center gap-x-3 text-[11px] text-ink-3">
            {e.code && <span className="num">{e.code}</span>}
            {e.headName && <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{e.headName}</span>}
            {e.email && <span className="inline-flex items-center gap-1 num" dir="ltr"><Mail className="size-3" />{e.email}</span>}
          </div>
        </div>
        <StatusChip map={TYPE_META} value={e.type in TYPE_META ? e.type : 'other'} lang={lang} size="xs" dot={false} />
        {children.length > 0 && (
          <span className="inline-flex items-center gap-1 text-[11px] text-ink-3 shrink-0 num">
            {children.length}
            <ChevronDown className={cn('size-3.5 transition-transform duration-300', open && 'rotate-180')} />
          </span>
        )}
      </button>
      <AnimatePresence initial={false}>
        {open && children.length > 0 && (
          <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.3, ease: EASE }}
            className="overflow-hidden ms-5 ps-3 border-s-2 border-line space-y-0.5 mt-0.5">
            {children.map(c => <EntityRow key={c.id} e={c} byParent={byParent} lang={lang} depth={depth + 1} />)}
          </motion.ul>
        )}
      </AnimatePresence>
    </li>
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
  const lang: Lang = locale;
  const isAr = lang === 'ar';

  const canEdit = ORG_EDIT_ROLES.includes(profile?.role ?? '');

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

  const entities = state.status === 'done' ? state.entities : [];

  const { byParent, roots, nodes } = useMemo(() => {
    const byParent: Record<string, UniversityEntity[]> = {};
    for (const e of entities) {
      const key = e.parentEntityId ?? '__root__';
      byParent[key] = byParent[key] ?? [];
      byParent[key].push(e);
    }
    const roots = byParent['__root__'] ?? [];
    const descendants = (id: string, seen = new Set<string>()): number => {
      if (seen.has(id)) return 0;
      seen.add(id);
      return (byParent[id] ?? []).reduce((s, c) => s + 1 + descendants(c.id, seen), 0);
    };
    // One root (e.g. the university) → map its direct units; otherwise map the roots.
    const level = roots.length === 1 && (byParent[roots[0].id]?.length ?? 0) > 0 ? byParent[roots[0].id] : roots;
    const nodes: MapNode[] = level.map(e => {
      const n = descendants(e.id);
      return {
        id: e.id,
        label: (lang === 'ar' ? e.name.ar : e.name.en) || e.name.ar,
        weight: n,
        health: e.isActive === false ? 'none' : n > 0 ? 'good' : 'none',
        sub: TYPE_META[e.type]?.[lang] ?? e.type,
        note: e.headName || undefined,
      };
    });
    return { byParent, roots, nodes };
  }, [entities, lang]);

  const typeCount = (t: UniversityEntityType) => entities.filter(e => e.type === t).length;

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'الهيكل التنظيمي' : 'Organizational structure'}
        subtitle={state.status === 'done'
          ? (isAr ? `${state.entities.length} كيان تنظيمي في مساحة العمل.` : `${state.entities.length} organizational units in this workspace.`)
          : (isAr ? 'الجهات والإدارات وتسلسلها.' : 'Units, departments and their hierarchy.')}
        actions={canEdit ? <Button onClick={() => setShowForm(s => !s)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة جهة' : 'Add unit'}</Button> : undefined}
      />
      <OrgTabs lang={lang} />

      {state.status === 'loading' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-36 rounded-card" />)}</div>
          <Skeleton className="h-[360px] rounded-card" />
        </div>
      )}

      {state.status === 'done' && state.entities.length === 0 && (
        <Rise>
          <Card>
            <EmptyState lang={lang} icon={<Network className="size-6" />}
              title={isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}
              body={isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
              action={canEdit ? <Button onClick={() => setShowForm(true)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة أول كيان تنظيمي' : 'Add the first unit'}</Button> : undefined} />
          </Card>
        </Rise>
      )}

      {state.status === 'done' && state.entities.length > 0 && (
        <>
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <KpiCard tone="night" label={isAr ? 'كل الكيانات' : 'All units'} value={entities.length} icon={<Network className="size-4" />} />
            <KpiCard label={isAr ? 'الإدارات' : 'Departments'} value={typeCount('department')} />
            <KpiCard label={isAr ? 'الوحدات والأقسام' : 'Units & sections'} value={typeCount('unit')} />
            <KpiCard label={isAr ? 'الكليات والعمادات' : 'Colleges & deanships'} value={typeCount('college') + typeCount('deanship')} />
          </Stagger>

          <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Rise className="xl:col-span-7">
              <Card className="h-full">
                <CardHead title={isAr ? 'خريطة المنظمة' : 'Organization map'}
                  subtitle={isAr ? 'كل جهة بحجم عدد الوحدات التابعة لها' : 'Each unit sized by the number of units under it'} />
                <EntityMap nodes={nodes} lang={lang} height={420} />
              </Card>
            </Rise>
            <Rise className="xl:col-span-5">
              <Card className="h-full">
                <CardHead title={isAr ? 'شجرة الهيكل' : 'Structure tree'} subtitle={isAr ? 'اضغط على الجهة لعرض الوحدات التابعة' : 'Click a unit to show what sits under it'}
                  action={<Chip size="xs">{entities.length}</Chip>} />
                <ul className="space-y-1 max-h-[440px] overflow-y-auto pe-1">
                  {roots.map(root => <EntityRow key={root.id} e={root} byParent={byParent} lang={lang} depth={0} />)}
                </ul>
              </Card>
            </Rise>
          </Stagger>
        </>
      )}

      {/* Add form */}
      <Modal
        open={showForm}
        onOpenChange={v => { if (!v) { setShowForm(false); setFormError(''); } else setShowForm(true); }}
        title={isAr ? 'إضافة كيان تنظيمي جديد' : 'New organizational unit'}
        subtitle={isAr ? 'الحقول المعلّمة بنجمة مطلوبة' : 'Fields marked with a star are required'}
        footer={<>
          <Button onClick={handleAdd} loading={saving}>{isAr ? 'حفظ' : 'Save'}</Button>
          <Button variant="ghost" onClick={() => { setShowForm(false); setFormError(''); }}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
          <div className="flex-1" />
          <SaveDraftButton draft={draft} />
        </>}
      >
        <DraftNotice draft={draft} />
        <FormGrid>
          <Field label={isAr ? 'الاسم (عربي)' : 'Name (Arabic)'} required>
            <Input dir="rtl" value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))} placeholder={isAr ? 'اسم الكيان' : 'Unit name'} invalid={!!formError && !form.nameAr.trim()} />
          </Field>
          <Field label={isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}>
            <Input dir="ltr" value={form.nameEn ?? ''} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} placeholder="Unit name" />
          </Field>
          <Field label={isAr ? 'النوع' : 'Type'} required>
            <Select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as UniversityEntityType }))}>
              {TYPE_OPTIONS.map(t => <option key={t} value={t}>{TYPE_META[t][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'الرمز المختصر' : 'Code'}>
            <Input value={form.code ?? ''} onChange={e => setForm(f => ({ ...f, code: e.target.value }))} placeholder="e.g. CITC" />
          </Field>
          <Field label={isAr ? 'الجهة الأم' : 'Parent unit'}>
            <Select value={form.parentEntityId ?? ''} onChange={e => setForm(f => ({ ...f, parentEntityId: e.target.value || undefined }))}>
              <option value="">{isAr ? '— بدون جهة أم' : '— No parent'}</option>
              {state.status === 'done' && state.entities.map(e => (
                <option key={e.id} value={e.id}>{isAr ? e.name.ar : e.name.en}</option>
              ))}
            </Select>
          </Field>
          <Field label={isAr ? 'اسم المسؤول' : 'Head name'}>
            <Input value={form.headName ?? ''} onChange={e => setForm(f => ({ ...f, headName: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'البريد الإلكتروني' : 'Email'}>
            <Input type="email" dir="ltr" value={form.email ?? ''} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
          </Field>
        </FormGrid>
        {formError && <Alert tone="bad" className="mt-4">{formError}</Alert>}
      </Modal>
    </AppShell>
  );
}
