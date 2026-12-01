'use client';

/**
 * SLA policies — UI v2. Refs 18 ("track due billings" table with status chips),
 * 7 (ring), 4 (dark sub-nav). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Timer, Zap, Wrench, Activity } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs, ORG_EDIT_ROLES } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { listSLAs, createSLA, type CreateSLAInput } from '@/lib/services/organizationService';
import type { ServiceLevelAgreement, SLAStatus } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Stagger, Rise, KpiCard, EmptyState, Skeleton, Modal, Alert, DataTable, Ring,
  Field, FormGrid, Input, StatusChip, C, fmtNum,
  type Column, type Lang, type StatusMeta,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'سياسات مستوى الخدمة (SLA)', en: 'SLA Policies' };
type State = { status: 'loading' } | { status: 'done'; slas: ServiceLevelAgreement[] };
const STATUS_META: Record<SLAStatus, StatusMeta> = {
  active:     { ar: 'سارية',  en: 'Active',     tone: 'ok' },
  expired:    { ar: 'منتهية', en: 'Expired',    tone: 'bad' },
  draft:      { ar: 'مسودة',  en: 'Draft',      tone: 'warn' },
  terminated: { ar: 'ملغاة',  en: 'Terminated', tone: 'neutral' },
};
const BLANK: CreateSLAInput = { titleAr: '', titleEn: '', responseTimeHours: 24, resolutionTimeHours: 120 };

function HLabel({ h, isAr }: { h: number; isAr: boolean }) {
  if (h < 24) return <>{h}{' '}{isAr ? 'س' : 'h'}</>;
  const d = Math.round(h / 24);
  return <>{d}{' '}{isAr ? (d === 1 ? 'يوم' : 'أيام') : (d === 1 ? 'day' : 'days')}</>;
}

/** Range slider styled with v2 tokens */
function Range({ value, min, max, onChange, label }: { value: number; min: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <input type="range" aria-label={label} min={min} max={max} value={value} onChange={e => onChange(Number(e.target.value))}
      className="w-full h-2 rounded-full appearance-none cursor-pointer bg-surface-3 accent-brand" />
  );
}

/** Uptime target as a ring (ref 7); a dash when no target is set */
function UptimeRing({ value, size = 44 }: { value?: number; size?: number }) {
  if (value === undefined) return <span className="text-ink-3">—</span>;
  return (
    <div className="flex items-center gap-2">
      <Ring value={value} size={size} stroke={5} color={value >= 99 ? C.ok : value >= 95 ? C.warn : C.bad}>
        <span className="num text-[9.5px] font-medium">{Math.round(value)}</span>
      </Ring>
      <span className="num text-[12.5px] font-medium">{value}%</span>
    </div>
  );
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
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const canEdit = ORG_EDIT_ROLES.includes(profile?.role ?? '');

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

  const slas = state.status === 'done' ? state.slas : [];
  const avg = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);
  const avgResponse = Math.round(avg(slas.map(s => s.responseTimeHours)));
  const avgResolution = Math.round(avg(slas.map(s => s.resolutionTimeHours)));
  const uptimes = slas.map(s => s.uptimeTarget).filter((u): u is number => u !== undefined);
  const avgUptime = uptimes.length ? Math.round(avg(uptimes) * 10) / 10 : null;

  const columns: Column<ServiceLevelAgreement>[] = [
    {
      key: 'title', header: isAr ? 'الاتفاقية' : 'Policy', sort: s => (isAr ? s.title.ar : s.title.en) ?? '',
      cell: s => (
        <div className="min-w-[220px]">
          <div className="font-medium truncate max-w-[320px]">{isAr ? s.title.ar : s.title.en}</div>
          <div className="text-[11.5px] text-ink-3 num">{s.ref}{s.notes ? ` · ${s.notes}` : ''}</div>
        </div>
      ),
    },
    {
      key: 'response', header: isAr ? 'الاستجابة' : 'Response', sort: s => s.responseTimeHours,
      cell: s => <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-info/12 text-info text-[12px] num"><Zap className="size-3.5" /><HLabel h={s.responseTimeHours} isAr={isAr} /></span>,
    },
    {
      key: 'resolution', header: isAr ? 'الحل' : 'Resolution', sort: s => s.resolutionTimeHours,
      cell: s => <span className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-ok/12 text-ok text-[12px] num"><Wrench className="size-3.5" /><HLabel h={s.resolutionTimeHours} isAr={isAr} /></span>,
    },
    { key: 'uptime', header: isAr ? 'الإتاحة المستهدفة' : 'Uptime target', hideBelow: 'md', sort: s => s.uptimeTarget ?? -1, cell: s => <UptimeRing value={s.uptimeTarget} /> },
    { key: 'status', header: isAr ? 'الحالة' : 'Status', sort: s => s.status, cell: s => <StatusChip map={STATUS_META} value={s.status} lang={lang} size="xs" /> },
  ];

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'سياسات مستوى الخدمة' : 'SLA policies'}
        subtitle={state.status === 'done'
          ? (isAr ? `${state.slas.length} اتفاقية بأوقات الاستجابة والحل ونسبة الإتاحة.` : `${state.slas.length} policies with response, resolution and uptime targets.`)
          : (isAr ? 'أوقات الاستجابة والحل والإتاحة.' : 'Response, resolution and uptime targets.')}
        actions={canEdit ? <Button onClick={() => setShowForm(s => !s)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة اتفاقية SLA' : 'Add SLA policy'}</Button> : undefined}
      />
      <OrgTabs lang={lang} />

      {state.status === 'loading' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-36 rounded-card" />)}</div>
          <Skeleton className="h-[240px] rounded-card" />
        </div>
      )}

      {state.status === 'done' && state.slas.length === 0 && (
        <Rise>
          <Card>
            <EmptyState lang={lang} icon={<Timer className="size-6" />}
              title={isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}
              body={isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
              action={canEdit ? <Button onClick={() => setShowForm(true)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة اتفاقية SLA' : 'Add SLA policy'}</Button> : undefined} />
          </Card>
        </Rise>
      )}

      {state.status === 'done' && state.slas.length > 0 && (
        <>
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <KpiCard tone="night" label={isAr ? 'كل الاتفاقيات' : 'All policies'} value={slas.length} icon={<Timer className="size-4" />}
              hint={isAr ? `${fmtNum(slas.filter(s => s.status === 'active').length, lang)} سارية` : `${slas.filter(s => s.status === 'active').length} active`} />
            <KpiCard label={isAr ? 'متوسط الاستجابة' : 'Avg. response'} value={avgResponse} unit={isAr ? 'ساعة' : 'h'} icon={<Zap className="size-4" />} />
            <KpiCard label={isAr ? 'متوسط الحل' : 'Avg. resolution'} value={avgResolution} unit={isAr ? 'ساعة' : 'h'} icon={<Wrench className="size-4" />} />
            <Rise className="min-w-0">
              <Card className="h-full flex items-center gap-4">
                <Ring value={avgUptime ?? 0} size={92} stroke={9} color={C.brand}>
                  <span className="num text-[16px] font-medium">{avgUptime == null ? '—' : `${avgUptime}%`}</span>
                </Ring>
                <div className="min-w-0">
                  <div className="text-[13.5px] font-medium text-ink-2 inline-flex items-center gap-1.5"><Activity className="size-4" />{isAr ? 'متوسط الإتاحة' : 'Avg. uptime'}</div>
                  <div className="text-[11.5px] text-ink-3 mt-1">{isAr ? `من ${fmtNum(uptimes.length, lang)} اتفاقية محددة الهدف` : `Across ${uptimes.length} policies with a target`}</div>
                </div>
              </Card>
            </Rise>
          </Stagger>

          <Rise>
            <Card>
              <CardHead title={isAr ? 'متابعة الاتفاقيات' : 'Track policies'} subtitle={isAr ? 'أوقات الاستجابة والحل والإتاحة لكل اتفاقية' : 'Response, resolution and uptime for every policy'} />
              <DataTable lang={lang} rows={slas} columns={columns} rowKey={s => s.id} exportName="sla-policies" initialSort={{ key: 'response', dir: 'asc' }} />
            </Card>
          </Rise>
        </>
      )}

      <Modal
        open={showForm}
        onOpenChange={v => { if (!v) { setShowForm(false); setFormError(''); } else setShowForm(true); }}
        title={isAr ? 'اتفاقية SLA جديدة' : 'New SLA policy'}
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
          <Field label={isAr ? 'العنوان (عربي)' : 'Title (Arabic)'} required>
            <Input dir="rtl" value={form.titleAr} onChange={e => setForm(f => ({ ...f, titleAr: e.target.value }))} invalid={!!formError && !form.titleAr.trim()} />
          </Field>
          <Field label={isAr ? 'العنوان (إنجليزي)' : 'Title (English)'}>
            <Input dir="ltr" value={form.titleEn ?? ''} onChange={e => setForm(f => ({ ...f, titleEn: e.target.value }))} />
          </Field>
          <Field label={isAr ? `وقت الاستجابة (ساعات): ${form.responseTimeHours}` : `Response time (hours): ${form.responseTimeHours}`}
            hint={<HLabel h={form.responseTimeHours} isAr={isAr} />}>
            <Range label={isAr ? 'وقت الاستجابة' : 'Response time'} min={1} max={168} value={form.responseTimeHours} onChange={n => setForm(f => ({ ...f, responseTimeHours: n }))} />
          </Field>
          <Field label={isAr ? `وقت الحل (ساعات): ${form.resolutionTimeHours}` : `Resolution time (hours): ${form.resolutionTimeHours}`}
            hint={<HLabel h={form.resolutionTimeHours} isAr={isAr} />}>
            <Range label={isAr ? 'وقت الحل' : 'Resolution time'} min={1} max={720} value={form.resolutionTimeHours} onChange={n => setForm(f => ({ ...f, resolutionTimeHours: n }))} />
          </Field>
          <Field label={isAr ? 'نسبة الإتاحة المستهدفة (%)' : 'Uptime target (%)'}>
            <Input type="number" min={0} max={100} step={0.1} value={form.uptimeTarget ?? ''} onChange={e => setForm(f => ({ ...f, uptimeTarget: e.target.value ? Number(e.target.value) : undefined }))} placeholder="e.g. 99.9" />
          </Field>
          <Field label={isAr ? 'ملاحظات' : 'Notes'}>
            <Input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} />
          </Field>
        </FormGrid>
        {formError && <Alert tone="bad" className="mt-4">{formError}</Alert>}
      </Modal>
    </AppShell>
  );
}
