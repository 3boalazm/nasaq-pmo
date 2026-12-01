'use client';

/**
 * Benefits realization — UI v2. Ref 9: KPI cards, area chart of realization
 * over a chosen period, and a dark card with glass tiles for target vs
 * realized. See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useMemo, useState } from 'react';
import { Plus, X, Gem, CircleCheckBig, Loader, Gauge as GaugeIcon, UserRound, FolderKanban, Inbox, Target, Lightbulb, Check, AlertTriangle } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import {
  getBenefits, createBenefit,
  type CreateBenefitInput, type BenefitFilters,
} from '@/lib/services/benefitService';
import type { Benefit, BenefitStatus } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, StatusChip, Stagger, Rise, KpiCard, FilterBar, SelectPill,
  LineChart, Legend, StatStrip, EmptyState, ErrorState, Skeleton, CountUp,
  Field, FormGrid, Input, Select, FormActions, Alert,
  BENEFIT_STATUS, C, toDate, fmtNum, cn, motion, AnimatePresence, EASE,
  type Lang, type Tone,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'تحقيق المنافع', en: 'Benefits realization' };

// ─── Label maps ───────────────────────────────────────────────────────────────

const CATEGORY_CFG: Record<string, { ar: string; en: string; tone: Tone }> = {
  financial:      { ar: 'مالي',            en: 'Financial',      tone: 'warn' },
  operational:    { ar: 'تشغيلي',          en: 'Operational',    tone: 'info' },
  customer:       { ar: 'خدمة المستفيدين', en: 'Customer',       tone: 'violet' },
  compliance:     { ar: 'امتثال',           en: 'Compliance',     tone: 'ok' },
  risk_reduction: { ar: 'خفض المخاطر',     en: 'Risk reduction', tone: 'bad' },
  capability:     { ar: 'قدرات',            en: 'Capability',     tone: 'brand' },
  other:          { ar: 'أخرى',             en: 'Other',          tone: 'neutral' },
  // Legacy BenefitType values
  strategic:      { ar: 'استراتيجي',       en: 'Strategic',      tone: 'violet' },
  social:         { ar: 'اجتماعي',         en: 'Social',         tone: 'ok' },
};

const BAR_CLASS: Record<Tone, string> = {
  warn: 'bg-warn', info: 'bg-info', violet: 'bg-violet', ok: 'bg-ok', bad: 'bg-bad', brand: 'bg-brand',
  neutral: 'bg-ink-3', accent: 'bg-accent', dark: 'bg-night',
};

const STATUS_FILTER_OPTS: { value: '' | BenefitStatus; ar: string; en: string }[] = [
  { value: '',                   ar: 'كل الحالات',     en: 'All statuses' },
  { value: 'planned',            ar: 'مخطط',           en: 'Planned' },
  { value: 'in_progress',        ar: 'قيد التحقق',     en: 'In progress' },
  { value: 'realized',           ar: 'متحقق',          en: 'Realized' },
  { value: 'partially_realized', ar: 'متحقق جزئيًا',   en: 'Partially realized' },
  { value: 'not_realized',       ar: 'غير متحقق',      en: 'Not realized' },
  { value: 'cancelled',          ar: 'ملغي',           en: 'Cancelled' },
];

const CATEGORY_FILTER_OPTS = [
  { value: '',              ar: 'كل التصنيفات',     en: 'All categories' },
  { value: 'financial',     ar: 'مالي',             en: 'Financial' },
  { value: 'operational',   ar: 'تشغيلي',           en: 'Operational' },
  { value: 'customer',      ar: 'خدمة المستفيدين',  en: 'Customer' },
  { value: 'compliance',    ar: 'امتثال',            en: 'Compliance' },
  { value: 'risk_reduction',ar: 'خفض المخاطر',      en: 'Risk reduction' },
  { value: 'capability',    ar: 'قدرات',             en: 'Capability' },
  { value: 'other',         ar: 'أخرى',              en: 'Other' },
];

const BLANK: CreateBenefitInput = {
  name: '', category: 'other', status: 'planned',
  baselineValue: 0, targetValue: 0, actualValue: 0,
  unit: '', ownerName: '', notes: '',
};

type Period = '6' | '12';

function pctOf(b: Benefit): number {
  const target = b.targetValue ?? b.target ?? 0;
  const actual = b.actualValue ?? b.actual ?? 0;
  return target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : (b.achievementPercentage ?? 0);
}

const isRealized = (b: Benefit) => b.status === 'realized' || b.status === 'achieved';

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BenefitsPage() {
  const { user, profile, locale } = useAuth();
  const lang: Lang = locale;
  const isAr = lang === 'ar';

  // Data
  const [benefits,  setBenefits]  = useState<Benefit[]>([]);
  const [loading,   setLoading]   = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filters
  const [statusFilter,   setStatusFilter]   = useState<'' | BenefitStatus>('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [period, setPeriod] = useState<Period>('6');
  const [reloadTick, setReloadTick] = useState(0);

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
  }, [profile?.orgId, statusFilter, categoryFilter, reloadTick]);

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
    if (!form.name.trim()) { setFormError(isAr ? 'اسم المنفعة مطلوب.' : 'Name is required.'); return; }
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
    } catch { setFormError(isAr ? 'تعذّر حفظ المنفعة.' : 'Save failed.'); }
    finally { setSaving(false); }
  }

  // Realization over time: cumulative registered vs realized, per month
  const trend = useMemo(() => {
    const n = Number(period);
    const now = new Date();
    const starts = Array.from({ length: n }, (_, i) => new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1));
    const ends = starts.map((_, i) => starts[i + 1] ?? new Date(now.getFullYear(), now.getMonth() + 1, 1));
    const created = benefits.map(b => toDate(b.createdAt));
    const done = benefits.map(b => (isRealized(b) ? toDate(b.actualRealizationDate) ?? toDate(b.updatedAt) ?? toDate(b.createdAt) : null));
    return {
      labels: starts.map(s => s.toLocaleDateString(isAr ? 'ar-EG-u-nu-latn' : 'en-GB', { month: 'short' })),
      registered: ends.map(e => created.filter(d => d && d < e).length),
      realized: ends.map(e => done.filter(d => d && d < e).length),
    };
  }, [benefits, period, isAr]);

  const full    = benefits.filter(b => pctOf(b) >= 100).length;
  const partial = benefits.filter(b => { const p = pctOf(b); return p > 0 && p < 100; }).length;
  const none    = benefits.filter(b => pctOf(b) <= 0).length;
  const top = [...benefits].sort((a, b) => pctOf(b) - pctOf(a)).slice(0, 3);

  const activeFilters = (statusFilter ? 1 : 0) + (categoryFilter ? 1 : 0);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'تحقيق المنافع' : 'Benefits realization'}
        subtitle={isAr ? 'المنافع المتوقعة من المشاريع: خط الأساس والمستهدف وما تحقق فعليًا.' : 'The benefits projects are expected to deliver: baseline, target and what has actually been realized.'}
        actions={
          <Button variant={showForm ? 'secondary' : 'primary'} icon={showForm ? <X className="size-4" /> : <Plus className="size-4" />}
            onClick={() => { setShowForm(!showForm); setFormError(''); setForm({ ...BLANK }); }}>
            {showForm ? (isAr ? 'إلغاء' : 'Cancel') : (isAr ? 'منفعة جديدة' : 'New benefit')}
          </Button>
        }
      />

      {/* ── KPI cards ────────────────────────────────────────────────── */}
      <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-5">
        <KpiCard tone="feature" label={isAr ? 'إجمالي المنافع' : 'Total benefits'} value={total} icon={<Gem className="size-4" />}
          hint={activeFilters ? (isAr ? 'ضمن الفلاتر الحالية' : 'Within the current filters') : (isAr ? 'كل المنافع المسجلة' : 'All recorded benefits')} />
        <KpiCard label={isAr ? 'متحققة' : 'Realized'} value={realized} icon={<CircleCheckBig className="size-4" />}
          hint={total ? (isAr ? `${fmtNum(Math.round((realized / total) * 100), lang)}% من الإجمالي` : `${Math.round((realized / total) * 100)}% of all`) : undefined} />
        <KpiCard label={isAr ? 'قيد التحقق' : 'In progress'} value={inProgress} icon={<Loader className="size-4" />} />
        <KpiCard tone="accent" label={isAr ? 'متوسط التقدم' : 'Average progress'} value={avgPct} unit="%" icon={<GaugeIcon className="size-4" />}
          hint={isAr ? 'الفعلي ÷ المستهدف' : 'Actual ÷ target'} />
      </Stagger>

      {/* ── Filters ──────────────────────────────────────────────────── */}
      <FilterBar lang={lang} active={activeFilters} onClear={() => { setStatusFilter(''); setCategoryFilter(''); }}>
        <SelectPill<'' | BenefitStatus> value={statusFilter} onChange={setStatusFilter} label={isAr ? 'الحالة' : 'Status'}
          options={STATUS_FILTER_OPTS.map(o => ({ value: o.value, label: isAr ? o.ar : o.en }))} />
        <SelectPill value={categoryFilter} onChange={setCategoryFilter} label={isAr ? 'التصنيف' : 'Category'}
          options={CATEGORY_FILTER_OPTS.map(o => ({ value: o.value, label: isAr ? o.ar : o.en }))} />
      </FilterBar>

      {/* ── Create form ──────────────────────────────────────────────── */}
      <AnimatePresence initial={false}>
        {showForm && (
          <motion.div key="form" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.3, ease: EASE }} className="mb-5">
            <Card className="ring-2 ring-accent/60">
              <CardHead icon={<Gem className="size-4" />} title={isAr ? 'تسجيل منفعة جديدة' : 'Register a new benefit'}
                subtitle={isAr ? 'حدّد خط الأساس والمستهدف والقيمة الفعلية ووحدة القياس.' : 'Set the baseline, target, actual value and unit.'} />
              <DraftNotice draft={draft} />
              <FormGrid>
                <Field label={isAr ? 'اسم المنفعة' : 'Benefit name'} required className="sm:col-span-2">
                  <Input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder={isAr ? 'مثال: خفض تكاليف التشغيل بنسبة ٢٠%' : 'e.g. Reduce operating costs by 20%'} />
                </Field>
                <Field label={isAr ? 'التصنيف' : 'Category'}>
                  <Select value={form.category ?? 'other'} onChange={e => setForm(f => ({ ...f, category: e.target.value as Benefit['category'] }))}>
                    {CATEGORY_FILTER_OPTS.filter(o => o.value).map(o => (
                      <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={isAr ? 'الحالة' : 'Status'}>
                  <Select value={form.status ?? 'planned'} onChange={e => setForm(f => ({ ...f, status: e.target.value as BenefitStatus }))}>
                    {STATUS_FILTER_OPTS.filter(o => o.value).map(o => (
                      <option key={o.value} value={o.value}>{isAr ? o.ar : o.en}</option>
                    ))}
                  </Select>
                </Field>
                <Field label={isAr ? 'قيمة خط الأساس' : 'Baseline value'}>
                  <Input type="number" value={form.baselineValue ?? ''} min="0"
                    onChange={e => setForm(f => ({ ...f, baselineValue: Number(e.target.value) }))} placeholder="0" />
                </Field>
                <Field label={isAr ? 'القيمة المستهدفة' : 'Target value'}>
                  <Input type="number" value={form.targetValue ?? ''} min="0"
                    onChange={e => setForm(f => ({ ...f, targetValue: Number(e.target.value) }))} placeholder="0" />
                </Field>
                <Field label={isAr ? 'القيمة الفعلية' : 'Actual value'}>
                  <Input type="number" value={form.actualValue ?? ''} min="0"
                    onChange={e => setForm(f => ({ ...f, actualValue: Number(e.target.value) }))} placeholder="0" />
                </Field>
                <Field label={isAr ? 'وحدة القياس' : 'Unit'}>
                  <Input value={form.unit ?? ''} onChange={e => setForm(f => ({ ...f, unit: e.target.value }))}
                    placeholder={isAr ? 'مثال: ريال، %، ساعة' : 'e.g. SAR, %, hours'} />
                </Field>
                <Field label={isAr ? 'المالك' : 'Owner'}>
                  <Input value={form.ownerName ?? ''} onChange={e => setForm(f => ({ ...f, ownerName: e.target.value }))}
                    placeholder={isAr ? 'اسم المالك' : 'Owner name'} />
                </Field>
                <Field label={isAr ? 'ملاحظات' : 'Notes'} className="sm:col-span-2">
                  <Input value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    placeholder={isAr ? 'ملاحظات أو طريقة القياس…' : 'Notes or measurement method…'} />
                </Field>
              </FormGrid>
              {formError && <Alert tone="bad" className="mt-4" icon={<AlertTriangle className="size-4" />}>{formError}</Alert>}
              <FormActions>
                <Button onClick={handleCreate} loading={saving} disabled={saving} icon={<Check className="size-4" />}>
                  {saving ? (isAr ? 'جارٍ الحفظ…' : 'Saving…') : (isAr ? 'حفظ المنفعة' : 'Save benefit')}
                </Button>
                <SaveDraftButton draft={draft} />
                <Button variant="ghost" onClick={() => setShowForm(false)}>{isAr ? 'إلغاء' : 'Cancel'}</Button>
              </FormActions>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── States ───────────────────────────────────────────────────── */}
      {loading && (
        <div className="grid md:grid-cols-2 gap-4" aria-busy="true">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-44 rounded-card" />)}
        </div>
      )}

      {!loading && loadError && (
        <ErrorState lang={lang} message={loadError} onRetry={() => { setLoadError(''); setReloadTick(t => t + 1); }} />
      )}

      {!loading && !loadError && benefits.length === 0 && (
        <Card>
          <EmptyState lang={lang} icon={<Gem className="size-6" />}
            title={isAr ? 'لا توجد منافع مسجلة' : 'No benefits recorded yet'}
            body={activeFilters
              ? (isAr ? 'لا توجد منافع تطابق الفلاتر الحالية.' : 'No benefits match the current filters.')
              : (isAr ? 'أضف المنافع لتتبع القيمة التي تحققها المشاريع.' : 'Add benefits to track the value projects deliver.')}
            action={activeFilters
              ? <Button variant="secondary" onClick={() => { setStatusFilter(''); setCategoryFilter(''); }}>{isAr ? 'مسح الفلاتر' : 'Clear filters'}</Button>
              : <Button icon={<Plus className="size-4" />} onClick={() => { setShowForm(true); setFormError(''); }}>{isAr ? 'منفعة جديدة' : 'New benefit'}</Button>} />
        </Card>
      )}

      {!loading && !loadError && benefits.length > 0 && (
        <>
          <Stagger className="grid grid-cols-1 xl:grid-cols-12 gap-4 mb-5">
            {/* Realization over time (ref 9 area chart) */}
            <Rise className="xl:col-span-7">
              <Card className="h-full">
                <CardHead title={isAr ? 'تحقق المنافع عبر الزمن' : 'Realization over time'}
                  subtitle={isAr ? 'العدد التراكمي للمنافع المسجلة والمتحققة' : 'Cumulative benefits registered and realized'}
                  action={
                    <SelectPill<Period> value={period} onChange={setPeriod} label={isAr ? 'الفترة' : 'Period'} options={[
                      { value: '6', label: isAr ? 'آخر ٦ أشهر' : 'Last 6 months' },
                      { value: '12', label: isAr ? 'آخر ١٢ شهرًا' : 'Last 12 months' },
                    ]} />
                  } />
                <LineChart height={210} labels={trend.labels} format={n => fmtNum(n, lang)} series={[
                  { data: trend.registered, color: C.info, dashed: true, label: isAr ? 'مسجلة' : 'Registered' },
                  { data: trend.realized, color: C.brand, area: true, label: isAr ? 'متحققة' : 'Realized' },
                ]} />
                <Legend className="mt-3" items={[
                  { label: isAr ? 'متحققة' : 'Realized', color: C.brand, value: trend.realized[trend.realized.length - 1] },
                  { label: isAr ? 'مسجلة' : 'Registered', color: C.info, value: trend.registered[trend.registered.length - 1] },
                ]} />
              </Card>
            </Rise>

            {/* Target vs realized (ref 9 dark card with glass tiles) */}
            <Rise className="xl:col-span-5">
              <Card tone="night" className="h-full">
                <CardHead icon={<Target className="size-4" />} title={isAr ? 'المستهدف مقابل المتحقق' : 'Target vs realized'}
                  subtitle={isAr ? 'نسبة الفعلي إلى المستهدف لكل منفعة' : 'Actual against target for each benefit'} />
                <div className="flex items-baseline gap-2">
                  <span className="num text-[52px] leading-none font-light"><CountUp value={avgPct} /></span>
                  <span className="text-white/60 text-sm">% {isAr ? 'متوسط الإنجاز' : 'average'}</span>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-5">
                  <GlassTile label={isAr ? 'بلغت المستهدف' : 'On target'} value={full} />
                  <GlassTile label={isAr ? 'جزئيًا' : 'Partly'} value={partial} />
                  <GlassTile label={isAr ? 'لم تبدأ' : 'Not started'} value={none} />
                </div>
                <div className="mt-5 space-y-3">
                  {top.map((b, i) => {
                    const p = pctOf(b);
                    return (
                      <div key={b.id} className="rounded-2xl bg-white/[.07] border border-white/10 backdrop-blur px-3.5 py-2.5">
                        <div className="flex items-center justify-between gap-2 text-[12.5px]">
                          <span className="truncate">{b.name || b.description?.ar || '—'}</span>
                          <span className="num font-medium shrink-0">{p}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-white/10 overflow-hidden mt-2">
                          <motion.div initial={{ width: 0 }} animate={{ width: `${p}%` }} transition={{ duration: 0.9, ease: EASE, delay: 0.1 + i * 0.08 }}
                            className={cn('h-full rounded-full', p >= 100 ? 'bg-accent' : 'bg-white/80')} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Card>
            </Rise>
          </Stagger>

          {/* ── Benefits grid ─────────────────────────────────────────── */}
          <Stagger className="grid md:grid-cols-2 gap-4">
            {benefits.map(b => {
              const nameDisplay = b.name || b.description?.ar || '—';
              const catKey  = b.category ?? b.type ?? 'other';
              const catCfg  = CATEGORY_CFG[catKey] ?? CATEGORY_CFG.other;
              const baseline = b.baselineValue ?? b.baseline ?? 0;
              const target   = b.targetValue   ?? b.target   ?? 0;
              const actual   = b.actualValue   ?? b.actual   ?? 0;
              const pct = pctOf(b);
              const unit = b.unit ? ` ${b.unit}` : '';

              return (
                <Rise key={b.id}>
                  <Card className="h-full">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="num text-[10.5px] text-ink-3">{b.ref}</span>
                          <Chip tone={catCfg.tone} size="xs">{isAr ? catCfg.ar : catCfg.en}</Chip>
                        </div>
                        <h3 className="text-[14.5px] font-semibold mt-1.5 leading-snug">{nameDisplay}</h3>
                        <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[11.5px] text-ink-3">
                          {b.projectId && <span className="inline-flex items-center gap-1"><FolderKanban className="size-3" />{isAr ? 'مشروع:' : 'Project:'} <span className="num">{b.projectId.slice(0, 8)}…</span></span>}
                          {(b.owner || b.ownerName) && <span className="inline-flex items-center gap-1"><UserRound className="size-3" />{b.ownerName || b.owner}</span>}
                        </div>
                      </div>
                      <StatusChip map={BENEFIT_STATUS} value={b.status ?? 'planned'} lang={lang} size="xs" />
                    </div>

                    <StatStrip className="mt-4" items={[
                      { label: isAr ? 'خط الأساس' : 'Baseline', value: `${fmtNum(baseline, lang)}${unit}` },
                      { label: isAr ? 'المستهدف' : 'Target',   value: `${fmtNum(target, lang)}${unit}` },
                      { label: isAr ? 'الفعلي' : 'Actual',     value: `${fmtNum(actual, lang)}${unit}` },
                    ]} />

                    <div className="flex items-center justify-between text-[12px] mt-4 mb-1.5">
                      <span className="text-ink-3">{isAr ? 'نسبة التقدم نحو المستهدف' : 'Progress to target'}</span>
                      <span className="num font-medium">{pct}%</span>
                    </div>
                    <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
                      <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.9, ease: EASE }}
                        className={cn('h-full rounded-full', BAR_CLASS[catCfg.tone])} />
                    </div>

                    {b.notes && (
                      <p className="flex items-start gap-1.5 mt-3 text-[12px] text-ink-3"><Lightbulb className="size-3.5 mt-0.5 shrink-0 text-warn" />{b.notes}</p>
                    )}

                    {/* Traceability chips */}
                    {(b.requestId || b.strategicObjectiveId) && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {b.requestId && <Chip tone="info" size="xs" icon={<Inbox className="size-3" />}>{isAr ? 'طلب:' : 'Request:'} <span className="num">{b.requestId.slice(0, 8)}…</span></Chip>}
                        {b.strategicObjectiveId && <Chip tone="warn" size="xs" icon={<Target className="size-3" />}>{isAr ? 'هدف:' : 'Objective:'} {b.strategicObjectiveId}</Chip>}
                      </div>
                    )}
                  </Card>
                </Rise>
              );
            })}
          </Stagger>
        </>
      )}
    </AppShell>
  );
}

/** Frosted tile on a dark card (ref 9) */
function GlassTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl bg-white/10 border border-white/15 backdrop-blur-md p-3">
      <div className="text-[11px] text-white/65 truncate">{label}</div>
      <div className="num text-[24px] font-light mt-1"><CountUp value={value} /></div>
    </div>
  );
}
