'use client';

/**
 * Committees — UI v2. Refs 18 (week-calendar pills for meeting rhythm),
 * 3 (committee list with frequency), 4 (dark sub-nav). See docs/ui-v2/references.md.
 */

export const dynamic = 'force-dynamic';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, Users2, UserRound, CalendarClock, CircleCheck } from 'lucide-react';
import { AppShell } from '@/components/shell/Shell';
import { OrgTabs, ORG_EDIT_ROLES } from '@/components/org/OrgTabs';
import { useAuth } from '@/lib/auth/AuthContext';
import { useFormDraft } from '@/lib/hooks/useFormDraft';
import { DraftNotice, SaveDraftButton } from '@/components/forms/DraftControls';
import { listCommittees, createCommittee, type CreateCommitteeInput } from '@/lib/services/organizationService';
import type { Committee, CommitteeType } from '@/lib/types';
import {
  PageHeader, Card, CardHead, Button, Chip, Stagger, Rise, KpiCard, EmptyState, Skeleton, Modal, Alert,
  Field, FormGrid, Input, Select, StatusChip, cn, motion, EASE,
  type Lang, type StatusMeta,
} from '@/components/nq';

const PAGE_TITLE = { ar: 'اللجان', en: 'Committees' };
type State = { status: 'loading' } | { status: 'done'; committees: Committee[] };
type Freq = Committee['meetingFrequency'];

const TYPE_META: Record<CommitteeType, StatusMeta> = {
  steering:    { ar: 'توجيهية',    en: 'Steering',    tone: 'violet' },
  executive:   { ar: 'تنفيذية',    en: 'Executive',   tone: 'warn' },
  governance:  { ar: 'حوكمة',      en: 'Governance',  tone: 'brand' },
  technical:   { ar: 'فنية',       en: 'Technical',   tone: 'info' },
  evaluation:  { ar: 'تقييم',      en: 'Evaluation',  tone: 'ok' },
  pmo_review:  { ar: 'مراجعة PMO', en: 'PMO review',  tone: 'bad' },
  procurement: { ar: 'مشتريات',    en: 'Procurement', tone: 'neutral' },
};
const FREQ_META: Record<Freq, { ar: string; en: string; short: { ar: string; en: string } }> = {
  weekly:    { ar: 'أسبوعي',     en: 'Weekly',    short: { ar: 'أسبوع', en: '1w' } },
  bi_weekly: { ar: 'نصف شهري',   en: 'Bi-weekly', short: { ar: 'أسبوعان', en: '2w' } },
  monthly:   { ar: 'شهري',       en: 'Monthly',   short: { ar: 'شهر', en: '1m' } },
  quarterly: { ar: 'ربع سنوي',   en: 'Quarterly', short: { ar: 'ربع', en: '3m' } },
  as_needed: { ar: 'عند الحاجة', en: 'As needed', short: { ar: 'حسب الحاجة', en: 'ad hoc' } },
};
const FREQS = Object.keys(FREQ_META) as Freq[];
const ACTIVE_META: Record<string, StatusMeta> = {
  yes: { ar: 'نشطة', en: 'Active', tone: 'ok' },
  no:  { ar: 'غير نشطة', en: 'Inactive', tone: 'neutral' },
};
const BLANK: CreateCommitteeInput = { nameAr: '', nameEn: '', type: 'governance', meetingFrequency: 'monthly', chairName: '' };

/** Frequency as a strip of pills, the committee's own rhythm highlighted (ref 18) */
function FreqPills({ value, lang }: { value: Freq; lang: Lang }) {
  return (
    <div className="flex items-center gap-1 overflow-x-auto">
      {FREQS.map(f => (
        <span key={f} title={FREQ_META[f][lang]}
          className={cn('h-6 px-2.5 rounded-full text-[10.5px] whitespace-nowrap inline-flex items-center transition-colors',
            f === value ? 'bg-accent text-accent-ink font-semibold' : 'bg-surface-2 text-ink-3')}>
          {FREQ_META[f].short[lang]}
        </span>
      ))}
    </div>
  );
}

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
  const lang: Lang = locale;
  const isAr = lang === 'ar';
  const canEdit = ORG_EDIT_ROLES.includes(profile?.role ?? '');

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

  const committees = state.status === 'done' ? state.committees : [];
  const name = (c: Committee) => (isAr ? c.name.ar : c.name.en);

  return (
    <AppShell pageTitle={PAGE_TITLE}>
      <PageHeader
        title={isAr ? 'اللجان' : 'Committees'}
        subtitle={state.status === 'done'
          ? (isAr ? `${state.committees.length} لجنة، بأنواعها ودورية اجتماعاتها.` : `${state.committees.length} committees, their types and meeting rhythm.`)
          : (isAr ? 'لجان الحوكمة ودورية اجتماعاتها.' : 'Governance committees and their meeting rhythm.')}
        actions={canEdit ? <Button onClick={() => setShowForm(s => !s)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة لجنة' : 'Add committee'}</Button> : undefined}
      />
      <OrgTabs lang={lang} />

      {state.status === 'loading' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">{[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-36 rounded-card" />)}</div>
          <Skeleton className="h-[280px] rounded-card" />
        </div>
      )}

      {state.status === 'done' && state.committees.length === 0 && (
        <Rise>
          <Card>
            <EmptyState lang={lang} icon={<Users2 className="size-6" />}
              title={isAr ? 'لا توجد بيانات حتى الآن' : 'No data yet'}
              body={isAr ? 'لا توجد بيانات حتى الآن. يمكنك إضافة البيانات يدويًا أو استيرادها لاحقًا.' : 'No data yet. You can add records manually or import them later.'}
              action={canEdit ? <Button onClick={() => setShowForm(true)} icon={<Plus className="size-4" />}>{isAr ? 'إضافة لجنة' : 'Add committee'}</Button> : undefined} />
          </Card>
        </Rise>
      )}

      {state.status === 'done' && state.committees.length > 0 && (
        <>
          <Stagger className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-4">
            <KpiCard tone="night" label={isAr ? 'كل اللجان' : 'All committees'} value={committees.length} icon={<Users2 className="size-4" />} />
            <KpiCard label={isAr ? 'نشطة' : 'Active'} value={committees.filter(c => c.isActive).length} icon={<CircleCheck className="size-4" />} />
            <KpiCard label={isAr ? 'اجتماعات أسبوعية' : 'Meet weekly'} value={committees.filter(c => c.meetingFrequency === 'weekly' || c.meetingFrequency === 'bi_weekly').length} icon={<CalendarClock className="size-4" />} />
            <KpiCard label={isAr ? 'اجتماعات شهرية' : 'Meet monthly'} value={committees.filter(c => c.meetingFrequency === 'monthly').length} icon={<CalendarClock className="size-4" />} />
          </Stagger>

          {/* Meeting rhythm: one column per frequency with committee pills (ref 18) */}
          <Rise className="mb-4">
            <Card>
              <CardHead title={isAr ? 'إيقاع الاجتماعات' : 'Meeting rhythm'} subtitle={isAr ? 'اللجان موزعة حسب دورية اجتماعاتها' : 'Committees grouped by how often they meet'} />
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {FREQS.map((f, fi) => {
                  const list = committees.filter(c => c.meetingFrequency === f);
                  return (
                    <div key={f} className="rounded-inner bg-surface-2 p-2.5 min-h-[140px]">
                      <div className="flex items-center justify-between px-1 mb-2">
                        <span className="text-[12px] font-medium text-ink-2">{FREQ_META[f][lang]}</span>
                        <span className="num text-[11px] text-ink-3">{list.length}</span>
                      </div>
                      <div className="space-y-1.5">
                        {list.length === 0 && <div className="h-8 rounded-full hatch border border-line opacity-60" />}
                        {list.map((c, i) => (
                          <motion.div key={c.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, ease: EASE, delay: fi * 0.05 + i * 0.03 }}
                            title={name(c)}
                            className={cn('h-8 rounded-full px-3 text-[11.5px] flex items-center gap-1.5 truncate',
                              c.isActive ? (i === 0 ? 'bg-night text-white' : 'bg-brand-soft text-brand') : 'bg-surface border border-line text-ink-3')}>
                            <span className={cn('size-1.5 rounded-full shrink-0', c.isActive ? (i === 0 ? 'bg-accent' : 'bg-brand') : 'bg-ink-3')} />
                            <span className="truncate">{name(c)}</span>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          </Rise>

          <Stagger className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {committees.map(c => (
              <Rise key={c.id}>
                <Card className="h-full flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusChip map={TYPE_META} value={c.type} lang={lang} size="xs" dot={false} />
                      <StatusChip map={ACTIVE_META} value={c.isActive ? 'yes' : 'no'} lang={lang} size="xs" />
                    </div>
                    <span className="num text-[11px] text-ink-3">{c.ref}</span>
                  </div>
                  <h3 className="font-semibold text-[15px] leading-snug mt-3">{name(c)}</h3>
                  {c.chairName
                    ? <div className="inline-flex items-center gap-1.5 text-[12px] text-ink-3 mt-1"><UserRound className="size-3.5" />{c.chairName}</div>
                    : <div className="text-[12px] text-ink-3 mt-1">{isAr ? 'لم يُحدَّد رئيس اللجنة' : 'No chair assigned'}</div>}
                  <div className="mt-auto pt-4">
                    <div className="flex items-center justify-between text-[11.5px] text-ink-3 mb-1.5">
                      <span>{isAr ? 'دورية الاجتماعات' : 'Meeting frequency'}</span>
                      <Chip size="xs" tone="dark">{FREQ_META[c.meetingFrequency]?.[lang] ?? c.meetingFrequency}</Chip>
                    </div>
                    <FreqPills value={c.meetingFrequency} lang={lang} />
                  </div>
                </Card>
              </Rise>
            ))}
          </Stagger>
        </>
      )}

      <Modal
        open={showForm}
        onOpenChange={v => { if (!v) { setShowForm(false); setFormError(''); } else setShowForm(true); }}
        title={isAr ? 'لجنة جديدة' : 'New committee'}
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
            <Input dir="rtl" value={form.nameAr} onChange={e => setForm(f => ({ ...f, nameAr: e.target.value }))} invalid={!!formError && !form.nameAr.trim()} />
          </Field>
          <Field label={isAr ? 'الاسم (إنجليزي)' : 'Name (English)'}>
            <Input dir="ltr" value={form.nameEn ?? ''} onChange={e => setForm(f => ({ ...f, nameEn: e.target.value }))} />
          </Field>
          <Field label={isAr ? 'النوع' : 'Type'}>
            <Select value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value as CommitteeType }))}>
              {(Object.keys(TYPE_META) as CommitteeType[]).map(t => <option key={t} value={t}>{TYPE_META[t][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'دورية الاجتماعات' : 'Meeting frequency'}>
            <Select value={form.meetingFrequency} onChange={e => setForm(f => ({ ...f, meetingFrequency: e.target.value as Freq }))}>
              {FREQS.map(k => <option key={k} value={k}>{FREQ_META[k][lang]}</option>)}
            </Select>
          </Field>
          <Field label={isAr ? 'رئيس اللجنة' : 'Chair name'}>
            <Input value={form.chairName ?? ''} onChange={e => setForm(f => ({ ...f, chairName: e.target.value }))} />
          </Field>
        </FormGrid>
        {formError && <Alert tone="bad" className="mt-4">{formError}</Alert>}
      </Modal>
    </AppShell>
  );
}
