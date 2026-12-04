'use client';

/**
 * Profiles and settings. A profile fills a request; a run copies what it uses,
 * so editing a profile never changes a past run. The explanation opt-in is off
 * until someone turns it on, and says what would be sent.
 */
import React, { useState } from 'react';
import { Plus, SlidersHorizontal, Pencil } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import { errorCode, listProfiles, profiles as profileApi, settings as settingsApi, type Settings } from '@/lib/optimization/client';
import { SCORE_DIMENSIONS, type OptimizationProfile, type ScoreDimension } from '@/lib/optimization/types';
import { canAct, DIMENSION_LABEL } from '@/lib/optimization/view';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Card, CardHead, Rise, Button, Chip, Alert, Modal, Field, FormGrid, Input, Select, Toggle,
  EmptyState, ErrorState, PageSkeleton, fmtNum, useLoad, type Lang,
} from '@/components/nq';
import { ApiAlert, EngineNote, PAGE_ROLES, ViewOnlyNote, currencyLabel } from '@/components/optimization/common';

const PAGE_TITLE = { ar: 'ملفات الأوزان والإعدادات', en: 'Profiles & settings' };

export default function OptimizationSettingsPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const acts = canAct(profile?.role);
  const [state, reload] = useLoad(profile?.orgId ? () => Promise.all([listProfiles(profile.orgId), settingsApi.get()]) : null, [profile?.orgId]);
  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      <PageHeader title={PAGE_TITLE[lang]} />
      {profile && !acts && <ViewOnlyNote lang={lang} />}
      {state.status === 'loading' && <PageSkeleton kpis={0} />}
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {state.status === 'ready' && <View items={state.data[0]} settings={state.data[1]} lang={lang} acts={acts} reload={reload} />}
    </AppShell>
  );
}

function View({ items, settings, lang, acts, reload }: { items: OptimizationProfile[]; settings: Settings; lang: Lang; acts: boolean; reload: () => void }) {
  const isAr = lang === 'ar';
  const [editing, setEditing] = useState<OptimizationProfile | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const setExplain = async (explain: boolean) => {
    if (!acts || saving) return;
    setSaving(true); setError(null);
    try { await settingsApi.put(explain); reload(); } catch (e) { setError(errorCode(e)); } finally { setSaving(false); }
  };

  return (
    <>
      {!settings.engineConfigured && <EngineNote lang={lang} />}
      <Rise>
        <Card className="mb-4">
          <CardHead title={isAr ? 'ملفات الأوزان' : 'Weight profiles'}
            subtitle={isAr ? 'تعديل ملف لا يغيّر أي تشغيل سابق.' : 'Editing a profile never changes a past run.'}
            action={<Button size="sm" disabled={!acts} icon={<Plus className="size-3.5" />} onClick={() => setEditing('new')}>{isAr ? 'ملف جديد' : 'New profile'}</Button>} />
          {items.length === 0 ? (
            <EmptyState lang={lang} compact icon={<SlidersHorizontal className="size-6" />} title={isAr ? 'لا توجد ملفات أوزان' : 'No weight profiles'}
              body={isAr ? 'بدون ملف، يُشغَّل المحسّن على الدرجة الإجمالية لكل مشروع.' : 'Without a profile the optimizer runs on each project\'s overall score.'} />
          ) : (
            <ul className="divide-y divide-line">
              {items.map(p => (
                <li key={p.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="flex-1 min-w-[200px]">
                    <div className="font-medium">{p.name}</div>
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      <Chip size="xs">{currencyLabel(p.currency, lang)}</Chip>
                      {p.objective.mode === 'overall_only'
                        ? <Chip size="xs" tone="brand">{DIMENSION_LABEL.overall[lang]}</Chip>
                        : Object.entries(p.objective.weights).map(([k, w]) => <Chip size="xs" tone="brand" key={k}>{DIMENSION_LABEL[k as ScoreDimension]?.[lang] ?? k} · <span className="num">{fmtNum(w, lang)}</span></Chip>)}
                      <Chip size="xs">{isAr ? 'أقصى عدد' : 'Max'}: {p.maxSelected === null ? '—' : fmtNum(p.maxSelected, lang)}</Chip>
                      <Chip size="xs">{isAr ? 'المهلة' : 'Time limit'}: <span className="num">{fmtNum(p.timeLimitS, lang)}</span> {isAr ? 'ث' : 's'}</Chip>
                    </div>
                  </div>
                  <Button variant="secondary" size="sm" disabled={!acts} icon={<Pencil className="size-3.5" />} onClick={() => setEditing(p)}>{isAr ? 'تعديل' : 'Edit'}</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </Rise>

      <Rise>
        <Card className="mb-4">
          <CardHead title={isAr ? 'الشرح النصي للنتائج' : 'Written explanation of results'} />
          <Toggle checked={settings.explain} onChange={setExplain}
            label={settings.explain ? (isAr ? 'مفعّل' : 'On') : (isAr ? 'متوقف' : 'Off')} />
          <p className="text-[12.5px] text-ink-2 mt-3 max-w-2xl leading-relaxed">
            {isAr
              ? 'عند التفعيل يُسمح للمحرك بإرسال بيانات التشغيل (معرّفات ومراجع المشاريع، والتكاليف، والدرجات، والقيود، والنتيجة) إلى مزود خارجي لنموذج لغوي ليكتب شرحًا. لا تُرسل أسماء المشاريع ولا العملاء ولا الأشخاص ولا أي نص حر. الشرح لا يغيّر أي رقم. وعند الإيقاف لا يُستخدم أي نموذج لغوي.'
              : 'When on, the engine may send a run\'s data (project ids and refs, costs, scores, constraints and the result) to a third-party language model provider to write an explanation. No project names, clients, people or free text are sent. The explanation changes no number. When off, no language model is used.'}
          </p>
          <p className="text-[12px] text-ink-3 mt-2">
            {isAr ? 'نسخة المحرك الحالية تسجّل هذا الاختيار ولا تُنتج شرحًا بعد.' : 'The current engine version records this choice and does not produce an explanation yet.'}
          </p>
          <ApiAlert code={error} lang={lang} className="mt-3" />
        </Card>
      </Rise>

      <Rise>
        <Card>
          <CardHead title={isAr ? 'مهلة الاعتماد' : 'Approval window'} />
          <p className="text-[13px] text-ink-2">
            {settings.approvalWindowDays === null
              ? (isAr ? 'لم تُحدد مهلة: لا ينتهي الاعتماد بمرور الوقت، لكن تغيّر المحفظة يمنع التطبيق.' : 'No window is set: an approval does not expire by time, but a changed portfolio still stops an apply.')
              : (isAr ? `${fmtNum(settings.approvalWindowDays, lang)} يوم من وصول النتيجة.` : `${settings.approvalWindowDays} days from the arrival of the result.`)}
          </p>
        </Card>
      </Rise>

      {editing && <ProfileModal current={editing === 'new' ? null : editing} lang={lang} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}

function ProfileModal({ current, lang, onClose, onSaved }: { current: OptimizationProfile | null; lang: Lang; onClose: () => void; onSaved: () => void }) {
  const isAr = lang === 'ar';
  const [name, setName] = useState(current?.name ?? '');
  const [currency, setCurrency] = useState(current?.currency ?? 'SAR');
  const [mode, setMode] = useState(current?.objective.mode ?? 'weighted_dimensions');
  const [weights, setWeights] = useState<Record<string, string>>(() => Object.fromEntries(
    current?.objective.mode === 'weighted_dimensions' ? Object.entries(current.objective.weights).map(([k, w]) => [k, String(w)]) : []));
  const [maxSelected, setMaxSelected] = useState(current?.maxSelected === null || current === null ? '' : String(current.maxSelected));
  const [timeLimit, setTimeLimit] = useState(String(current?.timeLimitS ?? 20));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true); setError(null);
    // Weights left empty are not weighed. What is typed is sent as typed; the server refuses what it cannot use.
    const given = Object.fromEntries(Object.entries(weights).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, Number(v)]));
    const body = {
      name, currency,
      objective: mode === 'overall_only' ? { mode } : { mode, weights: given },
      maxSelected: maxSelected.trim() === '' ? null : Number(maxSelected),
      timeLimitS: Number(timeLimit),
    };
    try {
      if (current) await profileApi.update(current.id, body); else await profileApi.create(body);
      onSaved();
    } catch (e) { setError(errorCode(e)); setSaving(false); }
  };

  return (
    <Modal open onOpenChange={v => { if (!v) onClose(); }} size="lg"
      title={current ? (isAr ? 'تعديل ملف الأوزان' : 'Edit profile') : (isAr ? 'ملف أوزان جديد' : 'New weight profile')}
      footer={<><Button loading={saving} onClick={save}>{isAr ? 'حفظ' : 'Save'}</Button><Button variant="ghost" onClick={onClose}>{isAr ? 'إلغاء' : 'Cancel'}</Button></>}>
      <FormGrid>
        <Field label={isAr ? 'الاسم' : 'Name'} required><Input value={name} maxLength={80} onChange={e => setName(e.target.value)} /></Field>
        <Field label={isAr ? 'العملة' : 'Currency'}>
          <Select value={currency} onChange={e => setCurrency(e.target.value)}><option value="SAR">SAR</option><option value="USD">USD</option></Select>
        </Field>
        <Field label={isAr ? 'طريقة القياس' : 'Objective'}>
          <Select value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
            <option value="weighted_dimensions">{isAr ? 'أبعاد موزونة' : 'Weighted dimensions'}</option>
            <option value="overall_only">{DIMENSION_LABEL.overall[lang]}</option>
          </Select>
        </Field>
        <Field label={isAr ? 'أقصى عدد مشاريع' : 'Maximum number of projects'} hint={isAr ? 'اتركه فارغًا بلا حد' : 'Leave empty for no limit'}>
          <Input inputMode="numeric" dir="ltr" value={maxSelected} onChange={e => setMaxSelected(e.target.value)} />
        </Field>
        <Field label={isAr ? 'مهلة المحرك بالثواني' : 'Solver time limit, seconds'}><Input inputMode="numeric" dir="ltr" value={timeLimit} onChange={e => setTimeLimit(e.target.value)} /></Field>
      </FormGrid>
      {mode === 'weighted_dimensions' && (
        <>
          <p className="text-[12.5px] text-ink-3 mt-4 mb-2">{isAr ? 'أوزان صحيحة موجبة. البعد المتروك فارغًا لا يُحسب.' : 'Positive whole numbers. A dimension left empty is not weighed.'}</p>
          <FormGrid>
            {SCORE_DIMENSIONS.map(d => (
              <Field key={d} label={DIMENSION_LABEL[d][lang]}>
                <Input inputMode="numeric" dir="ltr" value={weights[d] ?? ''} onChange={e => setWeights(w => ({ ...w, [d]: e.target.value }))} />
              </Field>
            ))}
          </FormGrid>
        </>
      )}
      {error === 'invalid_field'
        ? <Alert tone="bad" className="mt-4">{isAr ? 'قيمة غير صالحة: تحقق من الاسم والأوزان والحدود.' : 'A value is not valid: check the name, weights and limits.'}</Alert>
        : <ApiAlert code={error} lang={lang} className="mt-4" />}
    </Modal>
  );
}
