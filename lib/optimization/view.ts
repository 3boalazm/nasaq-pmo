/**
 * What the Decision Intelligence pages say and allow — pure, browser-safe.
 *
 * The presentation rules (docs/decision-intelligence/07-ui-flows.md) live here
 * so they can be tested without a browser:
 *   - a selection is drawn only for a solved run in a state that may show it;
 *   - OPTIMAL is "proven optimal for this model", FEASIBLE is never that;
 *   - every number comes from the result or the snapshot, none is estimated;
 *   - every reason is one fixed sentence per language, and an unknown one is
 *     "not computed", never a guess.
 * Nothing here decides what is permitted: the API routes and the rules do.
 */
import { budgetToMinor, MINOR_PER_BUDGET_UNIT, MINOR_PER_MAJOR } from './money';
import {
  SCORE_DIMENSIONS,
  type Blocker, type InputError, type ObjectiveMode, type OptimizationRun, type PortfolioSnapshot,
  type RunStatus, type ScoreDimension, type ScoreKey,
} from './types';

export interface L { ar: string; en: string }
const l = (ar: string, en: string): L => ({ ar, en });

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isSafeInteger(v) ? v : null);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

/** Names a project from its id; the caller joins it from today's projects. */
export type NameOf = (projectId: string) => string;
/** Formats an amount in minor units. */
export type Money = (minor: number) => string;
export type Num = (n: number) => string;

export const majorOf = (minor: number) => minor / MINOR_PER_MAJOR;

/** An amount in minor units, written out. Not shortened: two amounts that differ must not read the same. */
export const amountText = (minor: number, lang: keyof L) =>
  majorOf(minor).toLocaleString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', { maximumFractionDigits: 2 });

// ── who ──────────────────────────────────────────────────────────────────────

export const SECTION_ROLES = ['platform_admin', 'org_admin', 'pmo_director'] as const;
const DIRECTORS: readonly string[] = ['org_admin', 'pmo_director'];

export const canAct = (role: string | undefined | null) => !!role && DIRECTORS.includes(role);

export const VIEW_ONLY_REASON = l(
  'صلاحيتك للعرض فقط. التشغيل والاعتماد والتطبيق لمدير المكتب أو مدير النظام.',
  'Your role can view only. Running, approving and applying are for the PMO director or organization admin.');

// ── state ────────────────────────────────────────────────────────────────────

export type RunAction =
  | 'edit' | 'start' | 'discard' | 'recheck' | 'resend' | 'cancel' | 'approve' | 'reject' | 'apply' | 'scenario' | 'edit_as_new' | 'check';

const ACTIONS: Record<RunStatus, readonly RunAction[]> = {
  draft: ['edit', 'start', 'discard'],
  validating: ['resend', 'check', 'cancel'],
  blocked: ['edit', 'recheck', 'discard'],
  queued: ['check', 'cancel'],
  running: ['check', 'cancel'],
  solved: ['check'],
  awaiting_approval: ['approve', 'reject', 'scenario'],
  approved: ['apply', 'scenario'],
  applied: [],
  infeasible: ['scenario', 'edit_as_new'],
  failed: ['edit_as_new'],
  cancelled: ['edit_as_new'],
  rejected: ['scenario'],
  expired: ['edit_as_new'],
};

/** What may be done with this run now. A decision on its way to the engine leaves only checking on it. */
export function actionsFor(run: Pick<OptimizationRun, 'status' | 'pendingDecision'>): readonly RunAction[] {
  if (run.status === 'awaiting_approval' && run.pendingDecision) return ['check'];
  return ACTIONS[run.status] ?? [];
}

export const STATE_MESSAGE: Record<RunStatus, L> = {
  draft: l('مسودة لم تُرسل بعد.', 'A draft that has not been sent.'),
  validating: l('جارٍ فحص المحفظة وإرسالها. لم يؤكد المحرك استلامها بعد.', 'Checking the portfolio and sending it. The engine has not confirmed it yet.'),
  blocked: l('بيانات تمنع التشغيل. لم يُرسل شيء إلى المحرك.', 'The data blocks this run. Nothing was sent to the engine.'),
  queued: l('أُرسل وينتظر البدء.', 'Sent, waiting to start.'),
  running: l('المحرك يعمل على المحفظة.', 'The engine is working on the portfolio.'),
  solved: l('وصلت النتيجة.', 'A result has arrived.'),
  awaiting_approval: l('النتيجة بانتظار قرار.', 'The result is waiting for a decision.'),
  approved: l('اعتُمدت ولم تُطبّق بعد. لا شيء تغيّر في المشاريع.', 'Approved and not applied yet. Nothing has changed on any project.'),
  applied: l('طُبّق القرار على المشاريع المرشحة.', 'The decision has been applied to the candidate projects.'),
  infeasible: l('لا توجد خطة تحقق هذه القيود.', 'No plan satisfies these constraints.'),
  failed: l('لم يكتمل التشغيل. لا توجد نتيجة.', 'The run did not complete. There is no result.'),
  cancelled: l('أُلغي التشغيل. لا توجد نتيجة.', 'The run was cancelled. There is no result.'),
  rejected: l('رُفضت النتيجة. لا شيء تغيّر في المشاريع.', 'The result was rejected. Nothing has changed on any project.'),
  expired: l('انتهت صلاحية التشغيل. لا يمكن تطبيقه.', 'The run has expired. It cannot be applied.'),
};

export const FAILURE_SENTENCE: Record<string, L> = {
  solver_unavailable: l('محرك التحسين غير متاح.', 'The optimization engine is unavailable.'),
  verification_failed: l('لم تجتز النتيجة تحقق المحرك فاستُبعدت.', 'The result did not pass the engine\'s verification and was discarded.'),
  model_invalid: l('رفض المحرك نموذج المسألة.', 'The engine refused the model.'),
  solver_unknown: l('لم يتوصل المحرك إلى حل ضمن المهلة.', 'The engine did not settle the problem within the time limit.'),
  snapshot_rejected: l('رفض المحرك بيانات المحفظة المرسلة.', 'The engine refused the portfolio data that was sent.'),
  result_rejected: l('لم تجتز النتيجة التحقق فاستُبعدت.', 'The result did not pass verification and was discarded.'),
  internal: l('حدث خطأ داخلي في المحرك.', 'The engine reported an internal error.'),
};
export const failureSentence = (reason: string | undefined) => FAILURE_SENTENCE[reason ?? ''] ?? FAILURE_SENTENCE.internal;

export const EXPIRED_SENTENCE: Record<string, L> = {
  approval_window: l('انقضت مهلة الاعتماد.', 'The approval window closed.'),
  portfolio_changed: l('تغيّرت بيانات المحفظة بعد الاعتماد فلم يُكتب شيء.', 'The portfolio changed after the approval, so nothing was written.'),
};

/** Seconds past the solver's own time limit before silence is reported. */
export const SILENCE_MARGIN_S = 120;

export function noResponse(run: Pick<OptimizationRun, 'status' | 'requestedAt' | 'snapshot'>, now: Date): boolean {
  if (run.status !== 'queued' && run.status !== 'running') return false;
  const sent = new Date(run.requestedAt as string | number | Date).getTime();
  if (!Number.isFinite(sent)) return false;
  const limit = run.snapshot?.solver.time_limit_s ?? 0;
  return now.getTime() - sent > (limit + SILENCE_MARGIN_S) * 1000;
}

/** What to say about the engine's part in the last read. Nothing when it answered, or was not needed. */
export function engineNotice(engine: string | undefined): L | null {
  switch (engine) {
    case 'unreachable':
      return l('تعذّر سؤال المحرك الآن. الحالة المعروضة هي آخر ما سُجّل هنا.', 'The engine could not be asked just now. What is shown is the last state recorded here.');
    case 'unknown_run':
      return l('المحرك لا يعرف هذا التشغيل. الحالة المعروضة هي آخر ما سُجّل هنا.', 'The engine does not know this run. What is shown is the last state recorded here.');
    case 'bad_response':
      return l('لم يرد المحرك ردًا يمكن الأخذ به عن هذا التشغيل. الحالة المعروضة هي آخر ما سُجّل هنا.', 'The engine gave no usable answer about this run. What is shown is the last state recorded here.');
    case 'not_configured':
      return l('الاتصال بالمحرك غير مُعد. الحالة المعروضة هي آخر ما سُجّل هنا.', 'The connection to the engine is not configured. What is shown is the last state recorded here.');
    default:
      return null;
  }
}

// ── the result ───────────────────────────────────────────────────────────────

export interface NotSelected { projectId: string; reason: string; with?: string; objectiveIfForced?: number | null }

export interface Solved {
  kind: 'solved';
  solverStatus: 'OPTIMAL' | 'FEASIBLE';
  objectiveValue: number | null;
  bestBound: number | null;
  maxAttainable: number | null;
  selected: string[];
  notSelected: NotSelected[];
  budget: { cap: number | null; committed: number | null; selected: number | null; slack: number | null };
  binding: string[];
  checks: { name: string; passed: boolean }[];
  /** generated text: shown as text, never read for values */
  explanation: string | null;
}

export interface Infeasible { kind: 'infeasible'; diagnostics: Record<string, unknown>[] }

/** The states in which a verified selection may be drawn. A failed or cancelled run shows none, whatever is stored. */
const SHOWS_SELECTION: readonly RunStatus[] = ['awaiting_approval', 'approved', 'applied', 'rejected', 'expired'];

export function readResult(run: Pick<OptimizationRun, 'status' | 'solverStatus' | 'result'>): Solved | Infeasible | null {
  const r = run.result;
  if (!isPlainObject(r) || !isPlainObject(r.solver) || r.solver.status !== run.solverStatus) return null;
  if (run.status === 'infeasible' && run.solverStatus === 'INFEASIBLE') {
    return { kind: 'infeasible', diagnostics: Array.isArray(r.diagnostics) ? r.diagnostics.filter(isPlainObject) : [] };
  }
  if (!SHOWS_SELECTION.includes(run.status)) return null;
  if (run.solverStatus !== 'OPTIMAL' && run.solverStatus !== 'FEASIBLE') return null;
  const budget = isPlainObject(r.budget) ? r.budget : {};
  const checks = isPlainObject(r.verification) && Array.isArray(r.verification.checks) ? r.verification.checks : [];
  return {
    kind: 'solved',
    solverStatus: run.solverStatus,
    objectiveValue: int(r.objective_value),
    bestBound: int(r.best_bound),
    maxAttainable: int(r.max_attainable),
    selected: texts(r.selected),
    notSelected: (Array.isArray(r.not_selected) ? r.not_selected : []).filter(isPlainObject).map(n => ({
      projectId: String(n.project_id), reason: String(n.reason),
      ...(typeof n.with === 'string' ? { with: n.with } : {}),
      ...('objective_if_forced' in n ? { objectiveIfForced: int(n.objective_if_forced) } : {}),
    })),
    budget: { cap: int(budget.cap_minor), committed: int(budget.committed_minor), selected: int(budget.selected_minor), slack: int(budget.slack_minor) },
    binding: texts(r.binding),
    checks: checks.filter(isPlainObject).map(c => ({ name: String(c.name), passed: c.passed === true })),
    explanation: typeof r.explanation === 'string' && r.explanation.trim() ? r.explanation : null,
  };
}

export const SOLVER_BANNER: Record<'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE', { tone: 'ok' | 'warn' | 'bad'; title: L; body: L }> = {
  OPTIMAL: {
    tone: 'ok', title: l('أمثل مُثبَت لهذا النموذج', 'Proven optimal for this model'),
    body: l('أثبت المحرك أنه لا توجد خطة أعلى قيمة ضمن هذه القيود وهذه الأوزان.', 'The engine proved that no plan with a higher objective exists under these constraints and weights.'),
  },
  FEASIBLE: {
    tone: 'warn', title: l('خطة صالحة، لم يثبت أنها المثلى', 'Valid plan, not proven optimal'),
    body: l('الخطة تحقق كل القيود، وقد توجد خطة أعلى قيمة لم يصل إليها المحرك ضمن المهلة.', 'The plan satisfies every constraint; a better one may exist that the engine did not reach in time.'),
  },
  INFEASIBLE: {
    tone: 'bad', title: l('لا توجد خطة تحقق هذه القيود', 'No plan satisfies these constraints'),
    body: l('لا يُعرض اختيار جزئي ولا أقرب خطة.', 'No partial selection and no closest plan is offered.'),
  },
};

export function reasonSentence(n: NotSelected, nameOf: NameOf, num: Num): L {
  switch (n.reason) {
    case 'blocked_by_dependency':
      return l('يعتمد على مشروع غير مختار.', 'Depends on a project that is not selected.');
    case 'mutually_exclusive': {
      const other = n.with ? nameOf(n.with) : '';
      return other
        ? l(`لا يجتمع مع المشروع المختار: ${other}.`, `Cannot be chosen together with the selected project ${other}.`)
        : l('لا يجتمع مع مشروع مختار.', 'Cannot be chosen together with a selected project.');
    }
    case 'does_not_fit':
      return l('لا تتسع له الميزانية المتبقية بعد الالتزامات والمشاريع الإلزامية.', 'Does not fit in the budget left after commitments and mandatory projects.');
    case 'displaced':
      return n.objectiveIfForced === null || n.objectiveIfForced === undefined
        ? l('لا توجد خطة صالحة تضمّه.', 'No feasible plan includes it.')
        : l(`أفضل خطة تضمّه قيمة هدفها ${num(n.objectiveIfForced)}.`, `The best plan that includes it has an objective of ${num(n.objectiveIfForced)}.`);
    default:
      return l('لم يُحسب السبب.', 'Reason not computed.');
  }
}

export const BINDING_SENTENCE: Record<string, L> = {
  budget: l('الميزانية: لا يتسع المتبقي لأي مشروع استُبعد لضيقها.', 'Budget: what is left cannot pay for any project left out for want of room.'),
  max_selected: l('الحد الأقصى لعدد المشاريع مستوفى.', 'The maximum number of projects is reached.'),
};
export const bindingSentence = (code: string) => BINDING_SENTENCE[code] ?? l(code, code);

export const CHECK_LABEL: Record<string, L> = {
  candidates: l('المختار من المرشحين فقط', 'Only candidates are selected'),
  mandatory: l('كل المشاريع الإلزامية مختارة', 'Every mandatory project is selected'),
  dependencies: l('الاعتمادات مستوفاة', 'Dependencies are met'),
  exclusions: l('مجموعات الاستبعاد المتبادل محترمة', 'Exclusion groups are respected'),
  max_selected: l('الحد الأقصى للعدد محترم', 'The maximum number is respected'),
  budget: l('الإجمالي ضمن سقف الميزانية', 'The total is within the budget cap'),
  objective: l('قيمة الهدف مطابقة لإعادة حسابها', 'The objective value matches its recomputation'),
};
export const checkLabel = (name: string) => CHECK_LABEL[name] ?? l(name, name);

export function diagnosticSentence(d: Record<string, unknown>, nameOf: NameOf, money: Money, num: Num): L {
  const names = texts(d.projects).map(nameOf).join('، ');
  const namesEn = texts(d.projects).map(nameOf).join(', ');
  const m = (v: unknown) => (int(v) === null ? '—' : money(v as number));
  const n = (v: unknown) => (int(v) === null ? '—' : num(v as number));
  switch (d.code) {
    case 'mandatory_exceeds_budget':
      return l(`المشاريع الإلزامية وما تعتمد عليه (${names}) تحتاج ${m(d.required_minor)} والمتاح ${m(d.available_minor)}، بعجز ${m(d.shortfall_minor)}.`,
        `The mandatory projects and what they depend on (${namesEn}) need ${m(d.required_minor)} and ${m(d.available_minor)} is available: short by ${m(d.shortfall_minor)}.`);
    case 'mandatory_conflict':
      return l(`مشاريع إلزامية لا يجوز الجمع بينها: ${names}.`, `Mandatory projects that may not be chosen together: ${namesEn}.`);
    case 'max_selected_too_low':
      return l(`المشاريع الإلزامية وما تعتمد عليه عددها ${n(d.required)} والحد الأقصى ${n(d.max_selected)}.`,
        `The mandatory projects and what they depend on number ${n(d.required)}; the maximum is ${n(d.max_selected)}.`);
    default:
      return l('أثبت المحرك أنه لا توجد خطة، دون أن يحدد قيدًا بعينه.', 'The engine proved that no plan exists without naming a single constraint.');
  }
}

// ── readiness ────────────────────────────────────────────────────────────────

export const DIMENSION_LABEL: Record<ScoreKey, L> = {
  strategic_alignment: l('المواءمة الاستراتيجية', 'Strategic alignment'),
  business_value: l('القيمة للأعمال', 'Business value'),
  risk_reduction: l('خفض المخاطر', 'Risk reduction'),
  regulatory_compliance: l('الامتثال التنظيمي', 'Regulatory compliance'),
  innovation_impact: l('أثر الابتكار', 'Innovation impact'),
  resource_efficiency: l('كفاءة الموارد', 'Resource efficiency'),
  stakeholder_benefit: l('منفعة أصحاب المصلحة', 'Stakeholder benefit'),
  overall: l('الدرجة الإجمالية', 'Overall score'),
};

export function blockerSentence(b: Blocker, nameOf: NameOf, money: Money, num: Num): L {
  const dim = b.dimension ? DIMENSION_LABEL[b.dimension] : l('', '');
  const dep = b.dependsOn ? nameOf(b.dependsOn) : '';
  switch (b.code) {
    case 'missing_budget': return l('لا توجد ميزانية مسجلة للمشروع.', 'The project has no budget.');
    case 'missing_score': return l(`درجة «${dim.ar}» غير مسجلة.`, `The "${dim.en}" score is missing.`);
    case 'score_out_of_range': return l(`درجة «${dim.ar}» خارج المدى من 0 إلى 100.`, `The "${dim.en}" score is outside 0–100.`);
    case 'unknown_dependency': return l(`يعتمد على مشروع غير موجود (${b.dependsOn}).`, `Depends on a project that does not exist (${b.dependsOn}).`);
    case 'dependency_unavailable': return l(`يعتمد على مشروع لا يمكن الاعتماد عليه (محذوف أو ملغى): ${dep}.`, `Depends on a project that cannot be relied on (deleted or cancelled): ${dep}.`);
    case 'dependency_outside_snapshot': return l(`يعتمد على مشروع مستبعد من هذا التشغيل: ${dep}.`, `Depends on a project left out of this run: ${dep}.`);
    case 'dependency_cycle': {
      const ids = b.projectIds ?? [];
      return l(`اعتماد دائري بين: ${ids.map(nameOf).join('، ')}.`, `Circular dependency between: ${ids.map(nameOf).join(', ')}.`);
    }
    case 'mixed_currency': return l(`ميزانية المشروع بعملة ${b.currency}، غير عملة التشغيل.`, `The project's budget is in ${b.currency}, not the run's currency.`);
    case 'no_candidates': return l('لا توجد مشاريع مخططة للاختيار منها.', 'There are no planned projects to choose from.');
    case 'commitments_exceed_cap': {
      const had = b.committedMinor === undefined ? '—' : money(b.committedMinor);
      const cap = b.capMinor === undefined ? '—' : money(b.capMinor);
      return l(`الالتزامات القائمة (${had}) تتجاوز سقف الميزانية (${cap}).`, `Existing commitments (${had}) exceed the budget cap (${cap}).`);
    }
    case 'cost_overflow': return l('مبلغ أكبر من أن يُحسب بدقة.', 'An amount is too large to be computed exactly.');
    case 'exceeds_limits': {
      const value = b.value === undefined ? '—' : num(b.value);
      const max = b.max === undefined ? '—' : num(b.max);
      if (b.limit === 'candidates') return l(`عدد المشاريع المرشحة ${value} يتجاوز الحد ${max}.`, `${value} candidate projects; the limit is ${max}.`);
      if (b.limit === 'commitments') return l(`عدد الالتزامات ${value} يتجاوز الحد ${max}.`, `${value} commitments; the limit is ${max}.`);
      if (b.limit === 'reference_length') return l(`معرّف المشروع أو مرجعه أطول من ${max} حرفًا.`, `The project id or reference is longer than ${max} characters.`);
      return l('حجم بيانات المحفظة أكبر من المسموح.', 'The portfolio data is larger than allowed.');
    }
  }
}

export const INPUT_ERROR_SENTENCE: Record<InputError['code'], L> = {
  invalid_request: l('تعذّرت قراءة الإعدادات.', 'The settings could not be read.'),
  unknown_field: l('في الإعدادات حقل غير معروف.', 'The settings contain an unknown field.'),
  invalid_currency: l('اختر عملة التشغيل.', 'Choose the currency of the run.'),
  invalid_budget_cap: l('أدخل سقف الميزانية رقمًا غير سالب.', 'Enter the budget cap as a number that is not negative.'),
  invalid_objective: l('اختر ملف أوزان صالحًا أو الدرجة الإجمالية.', 'Choose a valid weight profile or the overall score.'),
  invalid_mandatory: l('قائمة المشاريع الإلزامية غير صالحة.', 'The list of mandatory projects is not valid.'),
  unknown_mandatory: l('مشروع إلزامي ليس من المرشحين.', 'A mandatory project is not a candidate.'),
  invalid_left_out: l('قائمة المشاريع المستبعدة غير صالحة.', 'The list of left-out projects is not valid.'),
  unknown_left_out: l('مشروع مستبعد ليس من المشاريع المخططة.', 'A left-out project is not a planned project.'),
  invalid_exclusion_group: l('كل مجموعة استبعاد متبادل تحتاج مشروعين على الأقل.', 'Each exclusion group needs at least two projects.'),
  unknown_exclusion_member: l('في مجموعة استبعاد مشروع ليس من المرشحين.', 'An exclusion group names a project that is not a candidate.'),
  invalid_max_selected: l('الحد الأقصى لعدد المشاريع عدد صحيح غير سالب.', 'The maximum number of projects is a whole number that is not negative.'),
  invalid_time_limit: l('المهلة عدد صحيح من الثواني بين 1 و300.', 'The time limit is a whole number of seconds from 1 to 300.'),
};

/** Where a blocker is fixed: the project's page, the project list, or nowhere but this form. */
export function fixLink(path: string): string | null {
  const m = /^projects\/([^/]+)(?:\/|$)/.exec(path);
  if (m) return `/projects/${encodeURIComponent(m[1])}`;
  return path === 'projects' ? '/projects' : null;
}

/** A long list of blockers is stored only in part (limits.ts): how many are not in it. */
export function unlistedBlockers(listed: number, total: number | undefined, num: Num): L | null {
  const more = (total ?? 0) - listed;
  return more > 0
    ? l(`ولا تُعرض هنا ${num(more)} من الموانع الأخرى. تظهر بعد معالجة المعروض وإعادة الفحص.`,
      `${num(more)} more blockers are not listed here. They appear once these are dealt with and the run is checked again.`)
    : null;
}

// ── errors from the API ──────────────────────────────────────────────────────

const ERROR_SENTENCE: Record<string, L> = {
  nasaq_not_configured: l('الاتصال بالمحرك غير مُعد.', 'The connection to the engine is not configured.'),
  engine_unreachable: l('تعذّر الوصول إلى المحرك. لم يتأكد أي تغيير.', 'Could not reach the engine. No change has been confirmed.'),
  engine_not_available: l('المحرك لا يقبل طلبات التحسين حاليًا.', 'The engine is not accepting optimization requests.'),
  engine_paused: l('المحرك موقوف مؤقتًا.', 'The engine is paused.'),
  engine_bad_response: l('وصل من المحرك رد غير مفهوم. لم يتغيّر شيء.', 'The engine sent an answer that could not be read. Nothing changed.'),
  engine_unknown_run: l('المحرك لا يعرف هذا التشغيل.', 'The engine does not know this run.'),
  engine_run_failed: l('يفيد المحرك أن هذا التشغيل لم يعد صالحًا. لم يُكتب شيء.', 'The engine reports this run is no longer good. Nothing was written.'),
  engine_not_approved: l('المحرك لا يحمل هذا الاعتماد. لم يُكتب شيء.', 'The engine does not hold this approval. Nothing was written.'),
  portfolio_changed: l('تغيّرت المحفظة بعد الاعتماد. لم يُكتب شيء وانتهت صلاحية التشغيل.', 'The portfolio changed after the approval. Nothing was written and the run has expired.'),
  result_rejected: l('لم تعد النتيجة المخزنة تجتاز التحقق. لم يُكتب شيء.', 'The stored result no longer passes verification. Nothing was written.'),
  result_hash_mismatch: l('تغيّرت النتيجة منذ فتحها. أعد تحميل الصفحة.', 'The result changed since you opened it. Reload the page.'),
  expired: l('انتهت صلاحية التشغيل.', 'The run has expired.'),
  not_at_gate: l('التشغيل لم يعد ينتظر قرارًا.', 'The run is no longer waiting for a decision.'),
  already_decided: l('سُجل قرار آخر على هذه النتيجة.', 'Another decision is already recorded on this result.'),
  decision_in_progress: l('قرار آخر قيد الإرسال. انتظر قليلًا ثم تحقق.', 'Another decision is being sent. Wait a moment, then check again.'),
  rationale_required: l('الرفض يتطلب ذكر السبب.', 'A rejection needs a rationale.'),
  acknowledgement_required: l('يلزم الإقرار بأن الخطة لم يثبت أنها المثلى.', 'You need to acknowledge that the plan is not proven optimal.'),
  not_approved: l('التشغيل غير معتمد.', 'The run is not approved.'),
  not_cancellable: l('لا يمكن إلغاء التشغيل في حالته الحالية.', 'The run cannot be cancelled in its current state.'),
  not_editable: l('لا يمكن تعديل التشغيل في حالته الحالية.', 'The run cannot be edited in its current state.'),
  run_changed: l('عُدّل التشغيل أثناء فحصه. أعد المحاولة.', 'The run was edited while it was being checked. Try again.'),
  no_snapshot: l('لا توجد لقطة بيانات لهذا التشغيل.', 'This run has no data snapshot.'),
  not_found: l('التشغيل غير موجود.', 'The run was not found.'),
  unknown_profile: l('ملف الأوزان غير موجود.', 'The weight profile was not found.'),
  unknown_parent: l('التشغيل الأصلي غير موجود.', 'The parent run was not found.'),
  inputs_too_large: l('الإعدادات أكبر من المسموح.', 'The settings are larger than allowed.'),
  invalid_field: l('قيمة غير صالحة في أحد الحقول.', 'A field has a value that is not valid.'),
  forbidden: l('ليست لديك صلاحية هذا الإجراء.', 'You do not have permission for this action.'),
  unauthorized: l('انتهت جلسة الدخول. سجّل الدخول من جديد.', 'Your session has ended. Sign in again.'),
  unauthenticated: l('انتهت جلسة الدخول. سجّل الدخول من جديد.', 'Your session has ended. Sign in again.'),
  firebase_admin_not_configured: l('الخادم غير مُعد للوصول إلى البيانات.', 'The server is not configured to reach the data.'),
  network: l('تعذّر الاتصال بالخادم. تحقق من الشبكة ثم أعد المحاولة.', 'Could not reach the server. Check the network and try again.'),
};

export const errorSentence = (code: string | null | undefined): L =>
  ERROR_SENTENCE[code ?? ''] ?? l('تعذّر تنفيذ الطلب.', 'The request could not be completed.');

// ── the form ─────────────────────────────────────────────────────────────────

export interface RunForm {
  currency: string;
  /** as typed, in millions of the currency, like the project form */
  capMillions: string;
  mode: ObjectiveMode;
  weights: Partial<Record<ScoreDimension, number>>;
  leftOut: string[];
  mandatory: string[];
  groups: string[][];
  maxSelected: string;
  timeLimitS: string;
}

export const emptyForm = (): RunForm => ({
  currency: 'SAR', capMillions: '', mode: 'overall_only', weights: {}, leftOut: [], mandatory: [], groups: [], maxSelected: '', timeLimitS: '20',
});

/** The typed number, or the text itself so the server refuses it. Nothing is rounded or defaulted here. */
const typedNumber = (s: string): number | string => {
  const t = s.trim();
  const n = Number(t);
  return Number.isFinite(n) ? n : t;
};

/** The run inputs for what is on the form. A cap that is not an amount is left out, and reported by readiness. */
export function inputsFromForm(f: RunForm): Record<string, unknown> {
  const cap = f.capMillions.trim() === '' ? null : budgetToMinor(Number(f.capMillions));
  const kept = (ids: string[]) => ids.filter(id => !f.leftOut.includes(id));
  return {
    currency: f.currency,
    ...(cap?.ok ? { budgetCapMinor: cap.minor } : {}),
    objective: f.mode === 'overall_only' ? { mode: 'overall_only' } : { mode: 'weighted_dimensions', weights: f.weights },
    mandatory: kept(f.mandatory),
    leftOut: f.leftOut,
    mutuallyExclusive: f.groups.filter(g => g.length > 0),
    maxSelected: f.maxSelected.trim() === '' ? null : typedNumber(f.maxSelected),
    timeLimitS: typedNumber(f.timeLimitS),
  };
}

export interface ProfileForm {
  name: string;
  currency: string;
  mode: ObjectiveMode;
  /** as typed, by dimension */
  weights: Record<string, string>;
  maxSelected: string;
  timeLimitS: string;
}

/**
 * What is saved for a weight profile. A weight left empty is not weighed. What is
 * not a number is sent as typed, so the server refuses it: sent as NaN it would
 * arrive as null, which for the maximum number of projects means "no limit".
 */
export function profileFromForm(f: ProfileForm): Record<string, unknown> {
  const weights = Object.fromEntries(Object.entries(f.weights).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, typedNumber(v)]));
  return {
    name: f.name,
    currency: f.currency,
    objective: f.mode === 'overall_only' ? { mode: f.mode } : { mode: f.mode, weights },
    maxSelected: f.maxSelected.trim() === '' ? null : typedNumber(f.maxSelected),
    timeLimitS: typedNumber(f.timeLimitS),
  };
}

/** A saved run's inputs back on the form. What cannot be read is left empty. */
export function formFromInputs(inputs: Record<string, unknown> | null | undefined): RunForm {
  const f = emptyForm();
  if (!isPlainObject(inputs)) return f;
  if (typeof inputs.currency === 'string') f.currency = inputs.currency;
  const cap = int(inputs.budgetCapMinor);
  if (cap !== null && cap >= 0) f.capMillions = String(cap / MINOR_PER_BUDGET_UNIT);
  const o = inputs.objective;
  if (isPlainObject(o) && o.mode === 'weighted_dimensions' && isPlainObject(o.weights)) {
    f.mode = 'weighted_dimensions';
    for (const d of SCORE_DIMENSIONS) { const w = int(o.weights[d]); if (w !== null) f.weights[d] = w; }
  }
  f.mandatory = texts(inputs.mandatory);
  f.leftOut = texts(inputs.leftOut);
  f.groups = Array.isArray(inputs.mutuallyExclusive) ? inputs.mutuallyExclusive.map(texts).filter(g => g.length > 0) : [];
  if (inputs.maxSelected !== null && inputs.maxSelected !== undefined) f.maxSelected = String(inputs.maxSelected);
  if (inputs.timeLimitS !== undefined) f.timeLimitS = String(inputs.timeLimitS);
  return f;
}

/** The planned projects whose scores do not cover every weighed dimension: why a profile cannot be used as it is. */
export function incompleteFor(
  projects: { id: string; strategicScore?: object }[], dimensions: readonly ScoreDimension[],
): string[] {
  const field: Record<ScoreDimension, string> = {
    strategic_alignment: 'strategicAlignment', business_value: 'businessValue', risk_reduction: 'riskReduction',
    regulatory_compliance: 'regulatoryCompliance', innovation_impact: 'innovationImpact',
    resource_efficiency: 'resourceEfficiency', stakeholder_benefit: 'stakeholderBenefit',
  };
  return projects
    .filter(p => dimensions.some(d => typeof (p.strategicScore as Record<string, unknown> | undefined)?.[field[d]] !== 'number'))
    .map(p => p.id);
}

// ── lists ────────────────────────────────────────────────────────────────────

export interface HistoryFilter { status: string; solverStatus: string; requestedBy: string; parentRunId: string; from: string }
export const NO_FILTER: HistoryFilter = { status: '', solverStatus: '', requestedBy: '', parentRunId: '', from: '' };

const time = (v: unknown): number => {
  const t = v as { toDate?: () => Date } | string | number | Date | null | undefined;
  if (t && typeof (t as { toDate?: unknown }).toDate === 'function') return (t as { toDate: () => Date }).toDate().getTime();
  const n = new Date(t as string).getTime();
  return Number.isFinite(n) ? n : 0;
};

export function filterRuns(runs: OptimizationRun[], f: HistoryFilter): OptimizationRun[] {
  const since = f.from ? new Date(`${f.from}T00:00:00`).getTime() : null;
  return runs.filter(r =>
    (!f.status || r.status === f.status)
    && (!f.solverStatus || r.solverStatus === f.solverStatus)
    && (!f.requestedBy || r.requestedBy === f.requestedBy)
    && (!f.parentRunId || r.parentRunId === f.parentRunId || r.id === f.parentRunId)
    && (since === null || time(r.createdAt) >= since));
}

export const waitingForDecision = (runs: OptimizationRun[]) => runs.filter(r => r.status === 'awaiting_approval');
export const waitingToApply = (runs: OptimizationRun[]) => runs.filter(r => r.status === 'approved');

/** A run and every scenario that came from the same first run, oldest first. */
export function familyOf(runs: OptimizationRun[], runId: string): OptimizationRun[] {
  const byId = new Map(runs.map(r => [r.id, r]));
  const rootOf = (id: string) => {
    const seen = new Set<string>();
    let current = id;
    while (!seen.has(current)) {
      seen.add(current);
      const parent = byId.get(current)?.parentRunId;
      if (!parent || !byId.has(parent)) return current;
      current = parent;
    }
    return current;
  };
  const root = rootOf(runId);
  return runs.filter(r => rootOf(r.id) === root).sort((a, b) => time(a.createdAt) - time(b.createdAt) || (a.id < b.id ? -1 : 1));
}

export type Placement = 'selected' | 'not_selected' | 'not_a_candidate';

export interface Comparison {
  /** only the runs with a verified selection are compared */
  columns: { run: OptimizationRun; result: Solved; snapshot: PortfolioSnapshot }[];
  rows: { projectId: string; ref: string; places: Placement[]; differs: boolean }[];
  /** infeasible, failed and unfinished siblings: listed with their state, never as numbers */
  others: OptimizationRun[];
}

export function compareRuns(family: OptimizationRun[]): Comparison {
  const columns: Comparison['columns'] = [];
  const others: OptimizationRun[] = [];
  for (const run of family) {
    const result = readResult(run);
    if (result?.kind === 'solved' && run.snapshot) columns.push({ run, result, snapshot: run.snapshot });
    else others.push(run);
  }
  const refs = new Map<string, string>();
  columns.forEach(c => c.snapshot.candidates.forEach(p => refs.set(p.project_id, p.ref)));
  const rows = Array.from(refs.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([projectId, ref]) => {
      const places = columns.map((c): Placement =>
        !c.snapshot.candidates.some(p => p.project_id === projectId) ? 'not_a_candidate'
          : c.result.selected.includes(projectId) ? 'selected' : 'not_selected');
      return { projectId, ref, places, differs: new Set(places).size > 1 };
    });
  return { columns, rows, others };
}

// ── per project ──────────────────────────────────────────────────────────────

/**
 * What a candidate adds to the objective: its scores times the objective's
 * weights, in the snapshot's integers. The same arithmetic the engine and the
 * result check use, so the values of the selected add up to `objective_value`.
 */
export function candidateValue(snapshot: PortfolioSnapshot, projectId: string): number | null {
  const c = snapshot.candidates.find(x => x.project_id === projectId);
  if (!c) return null;
  const weights = snapshot.objective.weights as Record<string, number>;
  const scores = c.scores as Record<string, number>;
  let value = 0;
  for (const dimension of Object.keys(weights)) {
    if (!Number.isSafeInteger(scores[dimension])) return null;
    value += weights[dimension] * scores[dimension];
  }
  return Number.isSafeInteger(value) ? value : null;
}

export const costOf = (snapshot: PortfolioSnapshot, projectId: string): number | null =>
  snapshot.candidates.find(c => c.project_id === projectId)?.cost_minor
  ?? snapshot.commitments.find(c => c.project_id === projectId)?.cost_minor ?? null;
