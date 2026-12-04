'use client';

/**
 * Portfolio optimizer: what the director sets for one run.
 *
 *   ?draft=<runId>     carry on with a saved draft or a blocked run
 *   ?scenario=<runId>  the same settings, as a new scenario of that run
 *   ?copy=<runId>      the same settings, as an unrelated new run
 *
 * The form holds inputs only. The snapshot is built, and everything is checked
 * again, on the server when the run is started.
 */
export const dynamic = 'force-dynamic';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Play, Plus, Save, Trash2, X } from 'lucide-react';
import { useAuth } from '@/lib/auth/AuthContext';
import {
  ApiError, errorCode, listAllProjects, listProfiles, readiness as checkReadiness, runs as runApi, settings as settingsApi, type Settings,
} from '@/lib/optimization/client';
import { budgetToMinor } from '@/lib/optimization/money';
import type { ReadinessReport } from '@/lib/optimization/readiness';
import { SCORE_DIMENSIONS, type OptimizationProfile, type OptimizationRun, type ScoreDimension } from '@/lib/optimization/types';
import { canAct, DIMENSION_LABEL, emptyForm, formFromInputs, incompleteFor, inputsFromForm, type RunForm } from '@/lib/optimization/view';
import type { Project } from '@/lib/types';
import { AppShell } from '@/components/shell/Shell';
import {
  PageHeader, Button, Chip, Alert, EmptyState, ErrorState, PageSkeleton, Spinner, StatStrip,
  Field, FormGrid, FormSection, FormActions, Input, Select, Toggle, fmtNum, tx, useLoad, type Lang,
} from '@/components/nq';
import { ApiAlert, EngineNote, PAGE_ROLES, Ref, ViewOnlyNote, moneyIn, runHref, useProjectLabels } from '@/components/optimization/common';
import { ReadinessList, ReadyNote } from '@/components/optimization/Readiness';

const PAGE_TITLE = { ar: 'محسّن المحفظة', en: 'Portfolio optimizer' };
const CHECK_AFTER_MS = 600;
/** Which weights are used: the overall score, the ones saved with the run being edited or copied, or a profile's id. */
const OVERALL = '';
const SAVED = '~saved';
const COMMITTED = ['active', 'delayed', 'on_hold'];

type Mode = 'new' | 'draft' | 'scenario' | 'copy';

export default function OptimizerPage() {
  const { profile, locale } = useAuth();
  const lang: Lang = locale;
  const query = useSearchParams();
  const mode: Mode = query?.get('draft') ? 'draft' : query?.get('scenario') ? 'scenario' : query?.get('copy') ? 'copy' : 'new';
  const sourceId = mode === 'new' ? null : query!.get(mode);
  const [state, reload] = useLoad(
    profile?.orgId
      ? () => Promise.all([
        listAllProjects(profile.orgId), listProfiles(profile.orgId), settingsApi.get(),
        sourceId ? runApi.get(sourceId).then(r => r.run) : Promise.resolve(null),
      ]).then(([projects, items, settings, source]) => ({ sourceId, projects, items, settings, source }))
      : null,
    [profile?.orgId, sourceId],
  );
  return (
    <AppShell pageTitle={PAGE_TITLE} requiredRoles={PAGE_ROLES}>
      <PageHeader title={PAGE_TITLE[lang]} back="/optimization"
        subtitle={lang === 'ar' ? 'اختيار المشاريع المخططة ضمن سقف ميزانية. لا يتغيّر أي مشروع من هذه الصفحة.' : 'Choose among planned projects within a budget cap. Nothing on this page changes a project.'} />
      {state.status === 'error' && <ErrorState lang={lang} message={state.message} onRetry={reload} />}
      {/* What was loaded for another run is not what the form should open with. */}
      {(state.status === 'loading' || (state.status === 'ready' && state.data.sourceId !== sourceId)) && <PageSkeleton kpis={0} />}
      {state.status === 'ready' && state.data.sourceId === sourceId && (
        <Optimizer key={`${mode}:${sourceId ?? ''}`} mode={mode} projects={state.data.projects} items={state.data.items} settings={state.data.settings}
          source={state.data.source} lang={lang} acts={canAct(profile?.role)} saved={query?.get('saved') === '1'} />
      )}
    </AppShell>
  );
}

const sameWeights = (a: object, b: object) => {
  const flat = (o: object) => JSON.stringify(Object.entries(o).sort(([x], [y]) => (x < y ? -1 : 1)));
  return flat(a) === flat(b);
};

/** The saved settings on the form, without the choices that name a project which is no longer planned. Those are listed. */
function openingState(source: OptimizationRun | null, planned: Project[], items: OptimizationProfile[]) {
  if (!source) return { form: emptyForm(), choice: OVERALL, dropped: [] as string[] };
  const form = formFromInputs(source.inputs);
  const ids = new Set(planned.map(p => p.id));
  const dropped = new Set<string>();
  const keep = (list: string[]) => list.filter(id => ids.has(id) || (dropped.add(id), false));
  form.leftOut = keep(form.leftOut);
  form.mandatory = keep(form.mandatory);
  form.groups = form.groups.map(keep).filter(g => g.length > 0);
  const used = items.find(p => p.id === source.profileId);
  const matches = used && used.objective.mode === form.mode
    && (used.objective.mode === 'overall_only' || sameWeights(used.objective.weights, form.weights));
  const choice = matches ? used.id : form.mode === 'overall_only' ? OVERALL : SAVED;
  return { form, choice, dropped: Array.from(dropped) };
}

function Optimizer({ mode, projects, items, settings, source, lang, acts, saved }: {
  mode: Mode; projects: Project[]; items: OptimizationProfile[]; settings: Settings; source: OptimizationRun | null;
  lang: Lang; acts: boolean; saved: boolean;
}) {
  const router = useRouter();
  const isAr = lang === 'ar';
  const real = useMemo(() => projects.filter(p => !p.isDeleted && !p.isTemplate).sort((a, b) => ((a.ref ?? a.id) < (b.ref ?? b.id) ? -1 : 1)), [projects]);
  const planned = useMemo(() => real.filter(p => p.status === 'planned'), [real]);
  const commitments = useMemo(() => real.filter(p => COMMITTED.includes(p.status)), [real]);

  const [opening] = useState(() => openingState(source, planned, items));
  const [form, setForm] = useState<RunForm>(opening.form);
  const [choice, setChoice] = useState(opening.choice);
  const [label, setLabel] = useState(mode === 'draft' ? source?.scenarioLabel ?? '' : '');
  const [check, setCheck] = useState<{ key: string; report?: ReadinessReport; error?: string } | null>(null);
  const [busy, setBusy] = useState<'start' | 'save' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const labels = useProjectLabels(projects, null, lang);
  const set = (patch: Partial<RunForm>) => setForm(f => ({ ...f, ...patch }));

  const inputs = inputsFromForm(form);
  const key = JSON.stringify(inputs);
  useEffect(() => {
    if (!acts) return;
    let alive = true;
    const t = setTimeout(() => {
      checkReadiness(JSON.parse(key)).then(
        report => { if (alive) setCheck({ key, report }); },
        e => { if (alive) setCheck({ key, error: errorCode(e) }); },
      );
    }, CHECK_AFTER_MS);
    return () => { alive = false; clearTimeout(t); };
  }, [key, acts]);

  const current = check?.key === key ? check : null;
  // The last report stays on screen while a newer one is on its way; only a current one enables Start.
  const report = check?.report;
  const money = moneyIn(form.currency, lang);
  const cap = form.capMillions.trim() === '' ? null : budgetToMinor(Number(form.capMillions));

  if (mode === 'draft' && source && source.status !== 'draft' && source.status !== 'blocked') {
    return (
      <Alert tone="warn">
        {isAr ? 'لم يعد هذا التشغيل مسودة قابلة للتعديل.' : 'This run is no longer a draft that can be edited.'}{' '}
        <Link href={runHref(source.id)} className="text-brand underline underline-offset-2">{isAr ? 'افتحه' : 'Open it'}</Link>
      </Alert>
    );
  }
  if (planned.length === 0) {
    return (
      <EmptyState lang={lang} title={isAr ? 'لا توجد مشاريع مخططة' : 'No planned projects'}
        body={isAr ? 'المحسّن يختار من المشاريع التي حالتها «مخطط». أضف مشروعًا مخططًا بميزانية ودرجات.' : 'The optimizer chooses among projects whose status is "planned". Add a planned project with a budget and scores.'}
        action={<Button href="/projects">{isAr ? 'المشاريع' : 'Projects'}</Button>} />
    );
  }

  const chooseWeights = (value: string) => {
    setChoice(value);
    if (value === OVERALL) return set({ mode: 'overall_only', weights: {} });
    if (value === SAVED) return set({ mode: opening.form.mode, weights: opening.form.weights });
    const p = items.find(x => x.id === value);
    if (!p) return;
    set({
      mode: p.objective.mode, weights: p.objective.mode === 'weighted_dimensions' ? { ...p.objective.weights } : {},
      currency: p.currency, maxSelected: p.maxSelected === null ? '' : String(p.maxSelected), timeLimitS: String(p.timeLimitS),
    });
  };

  const included = (id: string) => !form.leftOut.includes(id);
  const include = (id: string, on: boolean) => set(on
    ? { leftOut: form.leftOut.filter(x => x !== id) }
    : { leftOut: [...form.leftOut, id], mandatory: form.mandatory.filter(x => x !== id), groups: form.groups.map(g => g.filter(x => x !== id)) });
  const require = (id: string, on: boolean) => set({ mandatory: on ? [...form.mandatory, id] : form.mandatory.filter(x => x !== id) });
  const setGroup = (i: number, members: string[]) => set({ groups: form.groups.map((g, j) => (j === i ? members : g)) });

  const dimensions = SCORE_DIMENSIONS.filter(d => form.weights[d] !== undefined);
  const incomplete = form.mode === 'weighted_dimensions' ? incompleteFor(planned.filter(p => included(p.id)), dimensions) : [];

  const submit = async (kind: 'start' | 'save') => {
    setBusy(kind); setError(null);
    const profileId = choice && choice !== SAVED ? choice : null;
    const body: Record<string, unknown> = {
      inputs,
      ...(mode === 'draft' && source
        ? { draftId: source.id, profileId: choice === SAVED ? source.profileId ?? null : profileId, scenarioLabel: label.trim() || null }
        : {
          ...(profileId ? { profileId } : {}),
          ...(label.trim() ? { scenarioLabel: label.trim() } : {}),
          ...(mode === 'scenario' && source ? { parentRunId: source.id } : {}),
        }),
      ...(kind === 'save' ? { saveOnly: true } : {}),
    };
    try {
      const r = await runApi.start(body);
      if (kind === 'start') return router.push(runHref(r.run.id));
      setBusy(null);
      router.replace(`/optimization/new?draft=${r.run.id}&saved=1`);
    } catch (e) {
      // The run is stored even when the engine did not take it: its own page says where it stands.
      const runId = e instanceof ApiError && e.status === 503 ? e.body.runId : undefined;
      if (typeof runId === 'string') return router.push(runHref(runId));
      setError(errorCode(e)); setBusy(null);
    }
  };

  const ready = current?.report?.status === 'ready';
  const canStart = acts && ready && settings.engineConfigured && !busy;
  const portfolio = report?.portfolio;
  const projectName = (p: Project) => tx(p.name, lang) || p.ref || p.id;
  const budgetOf = (p: Project) => {
    const r = budgetToMinor(p.budget as number);
    return r.ok ? moneyIn(p.budgetCurrency ?? form.currency, lang)(r.minor) : (isAr ? 'بلا ميزانية' : 'No budget');
  };

  return (
    <div className="space-y-4">
      {!acts && <ViewOnlyNote lang={lang} />}
      {!settings.engineConfigured && <EngineNote lang={lang} />}
      {saved && <Alert tone="ok">{isAr ? 'حُفظت المسودة. لم يُرسل شيء إلى المحرك.' : 'The draft is saved. Nothing was sent to the engine.'}</Alert>}
      {opening.dropped.length > 0 && (
        <Alert tone="warn">
          {isAr ? 'أُزيلت اختيارات محفوظة لمشاريع لم تعد مخططة: ' : 'Saved choices for projects that are no longer planned were removed: '}
          {opening.dropped.map(id => labels(id).ref).join(', ')}
        </Alert>
      )}
      {mode === 'scenario' && source && (
        <Alert tone="info">
          {isAr ? 'سيناريو جديد من ' : 'A new scenario of '}
          <Link href={runHref(source.id)} className="text-brand underline underline-offset-2">{source.scenarioLabel || (isAr ? 'التشغيل الأصلي' : 'the original run')}</Link>
          {isAr ? '. التشغيل الأصلي لا يتغيّر.' : '. The original run does not change.'}
        </Alert>
      )}

      <FormSection step={1} title={isAr ? 'الميزانية' : 'Budget'} subtitle={isAr ? 'السقف الإجمالي، شاملًا الالتزامات القائمة.' : 'The total cap, existing commitments included.'}>
        <FormGrid cols={3}>
          <Field label={isAr ? 'سقف الميزانية (بالملايين)' : 'Budget cap (millions)'} required
            hint={cap?.ok ? <span className="num">{money(cap.minor)}</span> : undefined}>
            <Input inputMode="decimal" dir="ltr" value={form.capMillions} onChange={e => set({ capMillions: e.target.value })} />
          </Field>
          <Field label={isAr ? 'العملة' : 'Currency'}>
            <Select value={form.currency} onChange={e => set({ currency: e.target.value })}>
              <option value="SAR">SAR</option><option value="USD">USD</option>
            </Select>
          </Field>
          <Field label={isAr ? 'اسم التشغيل (اختياري)' : 'Run name (optional)'}>
            <Input value={label} maxLength={80} onChange={e => setLabel(e.target.value)} />
          </Field>
        </FormGrid>
        {portfolio && (
          <StatStrip className="mt-4" items={[
            { label: isAr ? 'التزامات قائمة' : 'Committed', value: <span className="num">{money(portfolio.committedMinor)}</span> },
            { label: isAr ? 'المتاح للمرشحين' : 'Left for candidates', value: <span className="num">{money(portfolio.availableMinor)}</span> },
            { label: isAr ? 'مجموع المرشحين' : 'Candidates total', value: <span className="num">{money(portfolio.candidatesMinor)}</span> },
          ]} />
        )}
      </FormSection>

      <FormSection step={2} title={isAr ? 'ما الذي يُعظَّم' : 'What is maximized'} subtitle={isAr ? 'الأوزان تأتي من ملف محفوظ، أو تُستخدم الدرجة الإجمالية.' : 'Weights come from a saved profile, or the overall score is used.'}>
        <FormGrid>
          <Field label={isAr ? 'ملف الأوزان' : 'Weight profile'}
            action={<Link href="/optimization/settings" className="text-[12px] text-brand">{isAr ? 'إدارة الملفات' : 'Manage profiles'}</Link>}>
            <Select value={choice} onChange={e => chooseWeights(e.target.value)}>
              <option value={OVERALL}>{DIMENSION_LABEL.overall[lang]}</option>
              {opening.choice === SAVED && <option value={SAVED}>{isAr ? 'الأوزان المحفوظة مع التشغيل' : 'The weights saved with the run'}</option>}
              {items.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
          </Field>
        </FormGrid>
        {form.mode === 'weighted_dimensions' && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {dimensions.map(d => <Chip key={d} tone="brand">{DIMENSION_LABEL[d as ScoreDimension][lang]} · <span className="num">{fmtNum(form.weights[d]!, lang)}</span></Chip>)}
          </div>
        )}
        {incomplete.length > 0 && (
          <Alert tone="warn" className="mt-3">
            {isAr ? 'مشاريع مرشحة تنقصها درجة في أحد الأبعاد الموزونة: ' : 'Candidates missing a score in a weighed dimension: '}
            {incomplete.map(id => labels(id).ref).join(', ')}
          </Alert>
        )}
      </FormSection>

      <FormSection step={3} title={isAr ? 'المشاريع المرشحة' : 'Candidate projects'}
        subtitle={isAr ? 'المشاريع المخططة. كلها داخلة ما لم تستبعدها. «إلزامي» يعني أن أي خطة يجب أن تضمّه.' : 'The planned projects. All are in unless you leave them out. "Mandatory" means every plan must include it.'}>
        <ul className="divide-y divide-line">
          {planned.map(p => (
            <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
              <label className="flex items-center gap-2.5 flex-1 min-w-[220px] cursor-pointer">
                <input type="checkbox" className="size-4 accent-[rgb(var(--brand))]" checked={included(p.id)} onChange={e => include(p.id, e.target.checked)} />
                <span className={included(p.id) ? '' : 'text-ink-3 line-through'}>{projectName(p)} <Ref>{p.ref ?? p.id}</Ref></span>
              </label>
              <span className="num text-[12.5px] text-ink-2">{budgetOf(p)}</span>
              <label className="flex items-center gap-2 text-[12.5px] cursor-pointer">
                <input type="checkbox" className="size-4 accent-[rgb(var(--brand))]" disabled={!included(p.id)}
                  checked={form.mandatory.includes(p.id)} onChange={e => require(p.id, e.target.checked)} />
                {isAr ? 'إلزامي' : 'Mandatory'}
              </label>
            </li>
          ))}
        </ul>
        {commitments.length > 0 && (
          <div className="mt-4 rounded-2xl bg-surface-2 p-3">
            <div className="text-[12.5px] font-medium mb-1.5">{isAr ? 'التزامات قائمة، محسوبة بكامل ميزانيتها ولا تُستبعد' : 'Commitments: counted at their full budget, and not removable'}</div>
            <ul className="space-y-1 text-[12.5px] text-ink-2">
              {commitments.map(p => (
                <li key={p.id} className="flex flex-wrap justify-between gap-2">
                  <span>{projectName(p)} <Ref>{p.ref ?? p.id}</Ref></span><span className="num">{budgetOf(p)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </FormSection>

      <FormSection step={4} title={isAr ? 'قيود إضافية' : 'Further constraints'} subtitle={isAr ? 'من كل مجموعة استبعاد متبادل يُختار مشروع واحد على الأكثر.' : 'At most one project of each exclusion group may be selected.'}>
        <div className="space-y-3">
          {form.groups.map((group, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line p-3">
              {group.map(id => (
                <Chip key={id}>
                  {labels(id).name}
                  <button type="button" className="ms-1" aria-label={isAr ? 'إزالة' : 'Remove'} onClick={() => setGroup(i, group.filter(x => x !== id))}><X className="size-3" /></button>
                </Chip>
              ))}
              <div className="min-w-[220px]">
                <Select aria-label={isAr ? 'أضف مشروعًا إلى المجموعة' : 'Add a project to the group'} value=""
                  onChange={e => { if (e.target.value) setGroup(i, [...group, e.target.value]); }}>
                  <option value="">{isAr ? 'أضف مشروعًا…' : 'Add a project…'}</option>
                  {planned.filter(p => included(p.id) && !group.includes(p.id)).map(p => <option key={p.id} value={p.id}>{projectName(p)}</option>)}
                </Select>
              </div>
              <Button variant="ghost" size="sm" className="ms-auto" icon={<Trash2 className="size-3.5" />} onClick={() => set({ groups: form.groups.filter((_, j) => j !== i) })}>
                {isAr ? 'حذف المجموعة' : 'Remove group'}
              </Button>
            </div>
          ))}
          <Button variant="secondary" size="sm" icon={<Plus className="size-3.5" />} onClick={() => set({ groups: [...form.groups, []] })}>{isAr ? 'مجموعة استبعاد' : 'Exclusion group'}</Button>
        </div>
        <FormGrid className="mt-4">
          <Field label={isAr ? 'أقصى عدد مشاريع' : 'Maximum number of projects'} hint={isAr ? 'اتركه فارغًا بلا حد' : 'Leave empty for no limit'}>
            <Input inputMode="numeric" dir="ltr" value={form.maxSelected} onChange={e => set({ maxSelected: e.target.value })} />
          </Field>
          <Field label={isAr ? 'مهلة المحرك بالثواني' : 'Solver time limit, seconds'}>
            <Input inputMode="numeric" dir="ltr" value={form.timeLimitS} onChange={e => set({ timeLimitS: e.target.value })} />
          </Field>
        </FormGrid>
      </FormSection>

      <div>
        {acts && !current && <div className="flex items-center gap-2.5 text-[12.5px] text-ink-3 mb-3"><Spinner />{isAr ? 'جارٍ فحص الجاهزية…' : 'Checking readiness…'}</div>}
        {current?.error && <ApiAlert code={current.error} lang={lang} className="mb-4" />}
        {report && <ReadinessList blockers={report.blockers} inputErrors={report.inputErrors} labels={labels} currency={form.currency} lang={lang} />}
        {ready && <ReadyNote lang={lang} />}
        <ApiAlert code={error} lang={lang} className="mb-4" />
        <FormActions>
          <Button icon={<Play className="size-4" />} disabled={!canStart} loading={busy === 'start'} onClick={() => submit('start')}>{isAr ? 'بدء التشغيل' : 'Start the run'}</Button>
          <Button variant="secondary" icon={<Save className="size-4" />} disabled={!acts || !!busy} loading={busy === 'save'} onClick={() => submit('save')}>{isAr ? 'حفظ كمسودة' : 'Save draft'}</Button>
          <span className="text-[12px] text-ink-3">
            {isAr ? 'البدء يرسل لقطة من بيانات المشاريع إلى المحرك. لا يُطبَّق شيء دون اعتماد ثم تطبيق.' : 'Starting sends a snapshot of the project data to the engine. Nothing is applied without an approval and then an apply.'}
          </span>
        </FormActions>
      </div>
    </div>
  );
}
