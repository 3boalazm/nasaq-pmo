/**
 * What a director does with a run — server only (the API routes call this).
 *
 *   start / save    validate, freeze the snapshot, send it
 *   get             the run, brought up to what the engine holds
 *   decide          record a person's approval or rejection and tell the engine
 *   cancel          stop a run nobody has decided on
 *   apply           write the approved selection, if the portfolio is unchanged
 *   stale check     rebuild and compare; writes nothing
 *
 * Rules that hold in every one of them:
 *   - the organization is the caller's, and a run of another one does not exist;
 *   - a run is stored before it is sent, so the engine's first events find it;
 *   - nothing claims more than the engine has confirmed: no answer means no
 *     change, never an assumed one;
 *   - nothing is approved or applied by anyone but a person asking for it.
 */
import { FieldValue, type DocumentReference, type Firestore } from 'firebase-admin/firestore';
import { parseEngineRecord, type Engine, type EngineRecord, type EngineReply } from './engine';
import { MAX_INPUTS_BYTES, MAX_STORED_BLOCKERS } from './limits';
import { IN_FLIGHT, RECONCILABLE } from './lifecycle';
import { loadOrgProjects } from './projects';
import { assessRun, parseRunInputs, type ReadinessReport } from './readiness';
import { applyRecord, stampOf } from './reconcile';
import { judgeResult } from './result';
import { buildSnapshot, classifyProjects, type SnapshotProject } from './snapshot';
import { canonicalJson } from './canonical';
import { millisOf, readRun, toClient, toStored } from './stored';
import { writeMove, type Step } from './transitions';
import {
  OPTIMIZATION_PROFILES, OPTIMIZATION_RUNS, OPTIMIZATION_SETTINGS, RUN_AUDIT, SNAPSHOT_KIND,
  type OptimizationRun, type PendingDecision, type PortfolioSnapshot, type RunFailureReason, type RunStatus,
} from './types';

export interface RunDeps {
  db: Firestore;
  engine: Engine;
  /** How long an approval stays open, in days; null for no time limit. */
  approvalWindowDays: number | null;
  now?: () => Date;
}

export interface Who { uid: string; orgId: string; name: string }
export interface Out { status: number; body: Record<string, unknown> }

const out = (status: number, body: Record<string, unknown>): Out => ({ status, body });
const view = (run: OptimizationRun) => toClient(run) as Record<string, unknown>;
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nowOf = (deps: RunDeps) => (deps.now ?? (() => new Date()))();
const reconcileOptions = (deps: RunDeps) => ({ approvalWindowDays: deps.approvalWindowDays, now: nowOf(deps) });
const transient = (status: number) => status >= 500 || status === 408 || status === 429;

export const DOC_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;
export const MAX_LABEL = 80;
export const MAX_RATIONALE = 2000;

const NOT_FOUND = () => out(404, { error: 'not_found' });

interface Found { ref: DocumentReference; run: OptimizationRun }

/** The caller's organization's run with this id. Another organization's is indistinguishable from none. */
async function find(deps: RunDeps, orgId: string, runId: string): Promise<Found | null> {
  if (!DOC_ID.test(runId)) return null;
  const ref = deps.db.collection(OPTIMIZATION_RUNS).doc(runId);
  const doc = await ref.get();
  if (!doc.exists) return null;
  const run = readRun(doc.data() as Record<string, unknown>);
  return run.orgId === orgId ? { ref, run } : null;
}

async function reload(ref: DocumentReference): Promise<OptimizationRun> {
  return readRun((await ref.get()).data() as Record<string, unknown>);
}

const auditEntry = (run: OptimizationRun, actor: string, action: string, detail?: Record<string, unknown>) => ({
  at: FieldValue.serverTimestamp(), actor, action, from: run.status, to: run.status,
  snapshotHash: run.snapshotHash ?? null, resultHash: run.resultHash ?? null, ...(detail ? { detail } : {}),
});

/** A run whose approval window has closed is expired the moment anyone looks at it. */
async function expireIfDue(deps: RunDeps, found: Found): Promise<OptimizationRun> {
  const due = (run: OptimizationRun) => {
    const at = millisOf(run.expiresAt);
    return (run.status === 'awaiting_approval' || run.status === 'approved') && at !== null && nowOf(deps).getTime() >= at;
  };
  // A decision that is on its way to the engine is settled first.
  if (!due(found.run) || found.run.pendingDecision) return found.run;
  await deps.db.runTransaction(async (tx) => {
    const run = readRun((await tx.get(found.ref)).data() as Record<string, unknown>);
    if (!due(run) || run.pendingDecision) return;
    writeMove(tx, found.ref, run, {
      steps: [{ from: run.status, to: 'expired' }], patch: { expiredReason: 'approval_window' },
      actor: 'nasaq', action: 'run.expired',
    });
  });
  return reload(found.ref);
}

export type EngineState = 'ok' | 'not_needed' | 'not_configured' | 'unreachable' | 'unknown_run' | 'bad_response';

/** Asks the engine about a run that may have moved without this app being told, and applies the answer. */
async function reconcile(deps: RunDeps, found: Found):
    Promise<{ run: OptimizationRun; engine: EngineState; record?: EngineRecord }> {
  const { ref, run } = found;
  if (!RECONCILABLE.includes(run.status) || !run.snapshotHash) return { run, engine: 'not_needed' };
  if (!deps.engine.configured()) return { run, engine: 'not_configured' };
  let reply: EngineReply;
  try { reply = await deps.engine.fetchRun(run.id, run.orgId); } catch { return { run, engine: 'unreachable' }; }
  if (reply.status === 404) return { run, engine: 'unknown_run' };
  if (reply.status !== 200) return { run, engine: transient(reply.status) ? 'unreachable' : 'bad_response' };
  const record = parseEngineRecord(reply.body, run);
  if (!record) return { run, engine: 'bad_response' };
  return { run: (await applyRecord(deps.db, ref, record, reconcileOptions(deps))) ?? run, engine: 'ok', record };
}

export async function getRun(deps: RunDeps, who: Who, runId: string): Promise<Out> {
  const found = await find(deps, who.orgId, runId);
  if (!found) return NOT_FOUND();
  const seen = await reconcile(deps, found);
  const run = await expireIfDue(deps, { ref: found.ref, run: seen.run });
  return out(200, { run: view(run), engine: seen.engine });
}

// ── starting, saving, discarding ─────────────────────────────────────────────

const START_FIELDS = ['inputs', 'draftId', 'saveOnly', 'profileId', 'parentRunId', 'scenarioLabel'];
const META_FIELDS = ['profileId', 'parentRunId', 'scenarioLabel'] as const;

interface StartRequest {
  inputs?: Record<string, unknown>;
  draftId?: string;
  saveOnly: boolean;
  /** only what the request named; null clears */
  meta: Record<string, string | null>;
}

function readStart(body: unknown): StartRequest | Out {
  if (!isPlainObject(body)) return out(400, { error: 'invalid_request' });
  const unknown = Object.keys(body).filter(k => !START_FIELDS.includes(k)).sort();
  if (unknown.length) return out(400, { error: 'unknown_field', fields: unknown });
  const bad = (field: string) => out(400, { error: 'invalid_field', field });

  const { inputs, draftId, saveOnly } = body;
  if (inputs !== undefined && !isPlainObject(inputs)) return bad('inputs');
  if (inputs !== undefined && Buffer.byteLength(JSON.stringify(inputs), 'utf8') > MAX_INPUTS_BYTES) {
    return out(413, { error: 'inputs_too_large' });
  }
  if (draftId !== undefined && !(typeof draftId === 'string' && DOC_ID.test(draftId))) return bad('draftId');
  if (saveOnly !== undefined && typeof saveOnly !== 'boolean') return bad('saveOnly');

  const meta: Record<string, string | null> = {};
  for (const field of META_FIELDS) {
    const v = body[field];
    if (v === undefined) continue;
    if (v === null || v === '') { meta[field] = null; continue; }
    if (typeof v !== 'string') return bad(field);
    if (field === 'scenarioLabel') {
      const label = v.trim();
      if (label.length > MAX_LABEL) return bad(field);
      meta[field] = label || null;
    } else {
      if (!DOC_ID.test(v)) return bad(field);
      meta[field] = v;
    }
  }
  if (draftId === undefined && inputs === undefined) return out(400, { error: 'inputs_required' });
  return { inputs: inputs as Record<string, unknown> | undefined, draftId: draftId as string | undefined, saveOnly: saveOnly === true, meta };
}

/** A profile or a parent run named by a request must be this organization's. */
async function checkReferences(deps: RunDeps, orgId: string, meta: Record<string, string | null>): Promise<Out | null> {
  const mine = async (collection: string, id: string) =>
    (await deps.db.collection(collection).doc(id).get()).data()?.orgId === orgId;
  if (meta.profileId && !(await mine(OPTIMIZATION_PROFILES, meta.profileId))) return out(404, { error: 'unknown_profile' });
  if (meta.parentRunId && !(await mine(OPTIMIZATION_RUNS, meta.parentRunId))) return out(404, { error: 'unknown_parent' });
  return null;
}

/** Creates the draft, or brings an existing draft (or blocked run) back to one with what was given. */
async function writeDraft(deps: RunDeps, who: Who, found: Found | null, request: StartRequest): Promise<Found | Out> {
  const at = FieldValue.serverTimestamp();
  if (!found) {
    const ref = deps.db.collection(OPTIMIZATION_RUNS).doc();
    await deps.db.runTransaction(async (tx) => {
      tx.create(ref, toStored({
        id: ref.id, orgId: who.orgId, kind: SNAPSHOT_KIND, status: 'draft', solverStatus: null,
        snapshotHash: null, snapshot: null, resultHash: null, result: null, inputs: request.inputs,
        blockers: [], blockersTotal: 0, inputErrors: [], explain: false,
        requestedBy: who.uid, requestedByName: who.name, requestedAt: at,
        lastEventSeq: 0, expiresAt: null, createdAt: at, updatedAt: at, ...request.meta,
      }));
      tx.create(ref.collection(RUN_AUDIT).doc(), {
        at, actor: who.uid, action: 'run.create', from: null, to: 'draft', snapshotHash: null, resultHash: null,
      });
    });
    return { ref, run: await reload(ref) };
  }

  const changed = request.inputs !== undefined || Object.keys(request.meta).length > 0;
  const refused = await deps.db.runTransaction(async (tx): Promise<RunStatus | null> => {
    const run = readRun((await tx.get(found.ref)).data() as Record<string, unknown>);
    if (run.status !== 'draft' && run.status !== 'blocked') return run.status;
    if (run.status === 'draft' && !changed) return null;
    writeMove(tx, found.ref, run, {
      steps: run.status === 'blocked' ? [{ from: 'blocked', to: 'draft' }] : [],
      patch: { ...(request.inputs !== undefined ? { inputs: request.inputs } : {}), ...request.meta, blockers: [], blockersTotal: 0, inputErrors: [] },
      actor: who.uid, action: 'run.edit',
    });
    return null;
  });
  if (refused) return out(409, { error: 'not_editable', status: refused });
  return { ref: found.ref, run: await reload(found.ref) };
}

const isOut = (v: Found | StartRequest | Out): v is Out => 'body' in v && 'status' in v && !('ref' in v);

export async function startRun(deps: RunDeps, who: Who, body: unknown): Promise<Out> {
  const request = readStart(body);
  if (isOut(request)) return request;
  const refusedRef = await checkReferences(deps, who.orgId, request.meta);
  if (refusedRef) return refusedRef;

  let existing: Found | null = null;
  if (request.draftId) {
    existing = await find(deps, who.orgId, request.draftId);
    if (!existing) return NOT_FOUND();
  }

  // Sent once and not accepted: the same frozen snapshot is sent again. Nothing about it can be edited.
  if (existing?.run.status === 'validating') {
    if (request.inputs !== undefined || request.saveOnly || Object.keys(request.meta).length) {
      return out(409, { error: 'not_editable', status: 'validating' });
    }
    if (!deps.engine.configured()) return out(503, { error: 'nasaq_not_configured', runId: existing.run.id });
    return submit(deps, who, existing);
  }
  if (existing && existing.run.status !== 'draft' && existing.run.status !== 'blocked') {
    return out(409, { error: 'not_editable', status: existing.run.status });
  }

  const draft = await writeDraft(deps, who, existing, request);
  if (isOut(draft)) return draft;
  if (request.saveOnly) return out(existing ? 200 : 201, { run: view(draft.run) });
  if (!deps.engine.configured()) return out(503, { error: 'nasaq_not_configured', runId: draft.run.id, run: view(draft.run) });

  const projects = await loadOrgProjects(deps.db, who.orgId);
  const readiness = assessRun(projects, draft.run.inputs);
  const settings = (await deps.db.collection(OPTIMIZATION_SETTINGS).doc(who.orgId).get()).data();
  const explain = settings?.explain === true;

  const assessed = JSON.stringify(draft.run.inputs);
  const conflict = await deps.db.runTransaction(async (tx): Promise<string | null> => {
    const run = readRun((await tx.get(draft.ref)).data() as Record<string, unknown>);
    if (run.status !== 'draft' || JSON.stringify(run.inputs) !== assessed) return 'run_changed';
    const sent = { requestedBy: who.uid, requestedByName: who.name, requestedAt: FieldValue.serverTimestamp() };
    if (readiness.status === 'blocked') {
      writeMove(tx, draft.ref, run, {
        steps: [{ from: 'draft', to: 'validating' }, { from: 'validating', to: 'blocked' }],
        // The answer carries every blocker; the run's own document keeps as many as it can hold.
        patch: {
          ...sent, inputErrors: readiness.report.inputErrors,
          blockers: readiness.report.blockers.slice(0, MAX_STORED_BLOCKERS), blockersTotal: readiness.report.blockers.length,
        },
        actor: who.uid, action: 'run.validate',
      });
    } else {
      writeMove(tx, draft.ref, run, {
        steps: [{ from: 'draft', to: 'validating' }],
        patch: { ...sent, snapshot: readiness.snapshot, snapshotHash: readiness.snapshotHash, explain, blockers: [], blockersTotal: 0, inputErrors: [] },
        actor: who.uid, action: 'run.validate',
      });
    }
    return null;
  });
  if (conflict) return out(409, { error: conflict, runId: draft.run.id });

  const validated = { ref: draft.ref, run: await reload(draft.ref) };
  if (readiness.status === 'blocked') {
    return out(200, { run: view(validated.run), readiness: readiness.report satisfies ReadinessReport });
  }
  return submit(deps, who, validated);
}

/** Why the engine refused a submission, as far as it said. */
function refusalDetails(body: unknown): { code: string; path: string }[] {
  const details = isPlainObject(body) && Array.isArray(body.details) ? body.details : [];
  return details.slice(0, 25).map(d => ({ code: String(d).slice(0, 200), path: '' }));
}

async function failSubmission(deps: RunDeps, who: Who, found: Found, reason: RunFailureReason, engineReason: string,
                              errors: { code: string; path: string }[] = []): Promise<Out> {
  await deps.db.runTransaction(async (tx) => {
    const run = readRun((await tx.get(found.ref)).data() as Record<string, unknown>);
    if (run.status !== 'validating') return;                  // the engine's events got there first
    writeMove(tx, found.ref, run, {
      steps: [{ from: 'validating', to: 'failed' }], patch: { reason, failure: { reason: engineReason, errors } },
      actor: who.uid, action: 'run.submit', detail: { reason },
    });
  });
  return out(200, { run: view(await reload(found.ref)) });
}

/** Sends a run that is stored as validating. No answer leaves it there, to be sent again. */
async function submit(deps: RunDeps, who: Who, found: Found): Promise<Out> {
  const { ref, run } = found;
  if (!run.snapshot || !run.snapshotHash) return out(409, { error: 'no_snapshot', runId: run.id });

  const notSent = async (error: string, engineStatus: number | null): Promise<Out> => {
    const current = await reload(ref);
    await ref.collection(RUN_AUDIT).doc().set(auditEntry(current, who.uid, 'run.submit', { error, engineStatus }));
    return out(503, { error, runId: run.id, run: view(current) });
  };

  let reply: EngineReply;
  try {
    reply = await deps.engine.create({
      org_id: run.orgId, run_id: run.id, snapshot_hash: run.snapshotHash, snapshot: run.snapshot, explain: run.explain === true,
    });
  } catch {
    return notSent('engine_unreachable', null);
  }
  const said = isPlainObject(reply.body) && typeof reply.body.error === 'string' ? reply.body.error : '';

  if (reply.status === 200 || reply.status === 201) {
    const record = parseEngineRecord(reply.body, run);
    if (!record) return notSent('engine_bad_response', reply.status);
    const after = (await applyRecord(deps.db, ref, record, reconcileOptions(deps))) ?? run;
    return out(201, { run: view(after) });
  }
  if (reply.status === 503 && said === 'solver_unavailable') return failSubmission(deps, who, found, 'solver_unavailable', said);
  if (reply.status === 422 || reply.status === 413) {
    return failSubmission(deps, who, found, 'snapshot_rejected', said.slice(0, 80) || `http_${reply.status}`, refusalDetails(reply.body));
  }
  if (reply.status === 409) return failSubmission(deps, who, found, 'internal', said.slice(0, 80) || 'conflict');
  if (reply.status === 423) return notSent('engine_paused', 423);
  if (transient(reply.status)) return notSent('engine_unreachable', reply.status);
  return notSent('engine_not_available', reply.status);         // 401, 404: the engine's run API is not open to this key
}

export async function saveDraft(deps: RunDeps, who: Who, runId: string, body: unknown): Promise<Out> {
  if (!isPlainObject(body) || 'draftId' in body || 'saveOnly' in body) return out(400, { error: 'invalid_request' });
  if (body.inputs === undefined) return out(400, { error: 'inputs_required' });
  if (!DOC_ID.test(runId)) return NOT_FOUND();
  return startRun(deps, who, { ...body, draftId: runId, saveOnly: true });
}

export async function discardDraft(deps: RunDeps, who: Who, runId: string): Promise<Out> {
  const found = await find(deps, who.orgId, runId);
  if (!found) return NOT_FOUND();
  const refused = await deps.db.runTransaction(async (tx): Promise<RunStatus | null> => {
    const run = readRun((await tx.get(found.ref)).data() as Record<string, unknown>);
    if (run.status !== 'draft' && run.status !== 'blocked') return run.status;
    // The run goes; its audit trail stays, and says who discarded it.
    tx.create(found.ref.collection(RUN_AUDIT).doc(), auditEntry(run, who.uid, 'run.discard'));
    tx.delete(found.ref);
    return null;
  });
  return refused ? out(409, { error: 'not_editable', status: refused }) : out(200, { ok: true });
}

// ── the decision ─────────────────────────────────────────────────────────────

const DECISION_FIELDS = ['outcome', 'rationale', 'acknowledgedNotOptimal', 'resultHash'];

interface DecisionInput { outcome: 'approved' | 'rejected'; rationale: string; acknowledgedNotOptimal: boolean; resultHash: string }

function readDecision(body: unknown): DecisionInput | Out {
  if (!isPlainObject(body)) return out(400, { error: 'invalid_request' });
  const unknown = Object.keys(body).filter(k => !DECISION_FIELDS.includes(k)).sort();
  if (unknown.length) return out(400, { error: 'unknown_field', fields: unknown });
  const { outcome, rationale, acknowledgedNotOptimal, resultHash } = body;
  const bad = (field: string) => out(400, { error: 'invalid_field', field });
  if (outcome !== 'approved' && outcome !== 'rejected') return bad('outcome');
  if (rationale !== undefined && (typeof rationale !== 'string' || rationale.length > MAX_RATIONALE)) return bad('rationale');
  if (acknowledgedNotOptimal !== undefined && typeof acknowledgedNotOptimal !== 'boolean') return bad('acknowledgedNotOptimal');
  if (typeof resultHash !== 'string' || !resultHash) return bad('resultHash');
  return { outcome, rationale: (rationale ?? '').trim(), acknowledgedNotOptimal: acknowledgedNotOptimal === true, resultHash };
}

const samePending = (a: PendingDecision | null | undefined, b: PendingDecision) =>
  !!a && a.by === b.by && a.outcome === b.outcome && a.resultHash === b.resultHash && millisOf(a.at) === millisOf(b.at);

async function dropPending(deps: RunDeps, who: Who, ref: DocumentReference, pending: PendingDecision, engineSaid: string) {
  await deps.db.runTransaction(async (tx) => {
    const run = readRun((await tx.get(ref)).data() as Record<string, unknown>);
    if (run.status !== 'awaiting_approval' || !samePending(run.pendingDecision, pending)) return;
    writeMove(tx, ref, run, { steps: [], patch: { pendingDecision: null }, actor: who.uid, action: 'decision.refused', detail: { engine: engineSaid } });
  });
}

export async function decideRun(deps: RunDeps, who: Who, runId: string, body: unknown): Promise<Out> {
  const input = readDecision(body);
  if ('status' in input) return input;
  let found = await find(deps, who.orgId, runId);
  if (!found) return NOT_FOUND();
  let run = await expireIfDue(deps, found);

  // A decision still waiting for the engine is settled before another is considered.
  if (run.status === 'awaiting_approval' && run.pendingDecision) {
    const seen = await reconcile(deps, { ref: found.ref, run });
    if (seen.engine !== 'ok') return out(503, { error: 'engine_unreachable', run: view(seen.run) });
    run = await expireIfDue(deps, { ref: found.ref, run: seen.run });
    if (run.status === 'awaiting_approval' && run.pendingDecision) return out(409, { error: 'decision_in_progress', run: view(run) });
  }

  if (run.status !== 'awaiting_approval') {
    const d = run.decision;
    const repeated = d && d.outcome === input.outcome && run.resultHash === input.resultHash && d.by === who.uid
      && (run.status === 'approved' || run.status === 'rejected');
    if (repeated) return out(200, { run: view(run), repeated: true });
    return out(409, { error: run.status === 'expired' ? 'expired' : 'not_at_gate', run: view(run) });
  }
  if (input.resultHash !== run.resultHash) return out(409, { error: 'result_hash_mismatch', run: view(run) });
  if (input.outcome === 'rejected' && !input.rationale) return out(422, { error: 'rationale_required' });
  if (input.outcome === 'approved' && run.solverStatus !== 'OPTIMAL' && !input.acknowledgedNotOptimal) {
    return out(422, { error: 'acknowledgement_required' });
  }
  if (!deps.engine.configured()) return out(503, { error: 'nasaq_not_configured' });

  // The intent is recorded first. Of two decisions made at once, one finds the other's intent and stops.
  const pending: PendingDecision = {
    outcome: input.outcome, by: who.uid, byName: who.name, at: stampOf(nowOf(deps)), rationale: input.rationale,
    acknowledgedNotOptimal: input.acknowledgedNotOptimal, resultHash: input.resultHash,
  };
  const ref = found.ref;
  const conflict = await deps.db.runTransaction(async (tx): Promise<string | null> => {
    const current = readRun((await tx.get(ref)).data() as Record<string, unknown>);
    if (current.status !== 'awaiting_approval') return 'not_at_gate';
    if (current.resultHash !== input.resultHash) return 'result_hash_mismatch';
    if (current.pendingDecision) return 'decision_in_progress';
    writeMove(tx, ref, current, {
      steps: [], patch: { pendingDecision: pending }, actor: who.uid, action: 'decision.requested',
      detail: { outcome: input.outcome },
    });
    return null;
  });
  if (conflict) return out(409, { error: conflict, run: view(await reload(ref)) });

  const unanswered = async (error: string) => out(503, { error, run: view(await reload(ref)) });
  let reply: EngineReply;
  try {
    reply = await deps.engine.decide(run.id, {
      org_id: run.orgId, outcome: input.outcome, approver: { uid: who.uid, name: who.name },
      result_hash: input.resultHash, acknowledged_not_optimal: input.acknowledgedNotOptimal,
    });
  } catch {
    return unanswered('engine_unreachable');                   // it may or may not have it: the intent stays
  }
  const said = isPlainObject(reply.body) && typeof reply.body.error === 'string' ? reply.body.error.slice(0, 80) : `http_${reply.status}`;

  if (reply.status === 200) {
    const record = parseEngineRecord(reply.body, run);
    if (!record) return unanswered('engine_bad_response');
    const after = (await applyRecord(deps.db, ref, record, reconcileOptions(deps))) ?? run;
    if (after.decision?.by !== who.uid || after.decision.outcome !== input.outcome) return unanswered('engine_bad_response');
    return out(200, { run: view(after) });
  }
  if (transient(reply.status)) return unanswered('engine_unreachable');

  // The engine refused it, so it does not hold it.
  await dropPending(deps, who, ref, pending, said);
  found = { ref, run: await reload(ref) };
  const refreshed = (await reconcile(deps, found)).run;
  const status = reply.status === 409 || reply.status === 422 ? reply.status : 502;
  return out(status, { error: status === 502 ? 'engine_not_available' : said, run: view(refreshed) });
}

// ── cancel ───────────────────────────────────────────────────────────────────

const CANCELLABLE: readonly RunStatus[] = ['validating', ...IN_FLIGHT];

export async function cancelRun(deps: RunDeps, who: Who, runId: string): Promise<Out> {
  const found = await find(deps, who.orgId, runId);
  if (!found) return NOT_FOUND();
  const { ref, run } = found;
  if (run.status === 'cancelled') return out(200, { run: view(run), repeated: true });
  if (!CANCELLABLE.includes(run.status)) return out(409, { error: 'not_cancellable', run: view(run) });
  if (!deps.engine.configured()) return out(503, { error: 'nasaq_not_configured' });

  let reply: EngineReply;
  try { reply = await deps.engine.cancel(run.id, run.orgId); } catch { return out(503, { error: 'engine_unreachable', run: view(run) }); }

  const neverReceived = reply.status === 404 && run.status === 'validating';
  if (!neverReceived) {
    if (reply.status === 404) return out(409, { error: 'engine_unknown_run', run: view(run) });
    if (reply.status !== 200) {
      return out(transient(reply.status) || reply.status === 423 ? 503 : 502, { error: 'engine_unreachable', run: view(run) });
    }
    const record = parseEngineRecord(reply.body, run);
    if (!record) return out(502, { error: 'engine_bad_response', run: view(run) });
    if (record.status !== 'cancelled') {
      const after = (await applyRecord(deps.db, ref, record, reconcileOptions(deps))) ?? run;
      return out(409, { error: 'not_cancellable', run: view(after) });
    }
  }

  await deps.db.runTransaction(async (tx) => {
    const current = readRun((await tx.get(ref)).data() as Record<string, unknown>);
    const cancelled = { by: who.uid, byName: who.name, at: FieldValue.serverTimestamp() };
    const open = CANCELLABLE.includes(current.status) || current.status === 'awaiting_approval';
    // The engine's own event may have arrived first: then only who asked is missing.
    if (!open && !(current.status === 'cancelled' && !current.cancelled)) return;
    const steps: Step[] = open ? [{ from: current.status, to: 'cancelled' }] : [];
    writeMove(tx, ref, current, { steps, patch: { cancelled, pendingDecision: null }, actor: who.uid, action: 'run.cancel' });
  });
  return out(200, { run: view(await reload(ref)) });
}

// ── stale check and apply ────────────────────────────────────────────────────

export interface SnapshotChange { projectId: string; change: 'added' | 'removed' | 'changed' }

export interface StaleCheck {
  stale: boolean;
  currentHash: string | null;
  changes: SnapshotChange[];
  /** why a snapshot cannot be built from today's data at all, when it cannot */
  blockers: unknown[];
  inputErrors: unknown[];
}

const entries = (snapshot: PortfolioSnapshot) => new Map<string, string>([
  ...snapshot.candidates.map(c => [c.project_id, canonicalJson({ ...c, as: 'candidate' })] as const),
  ...snapshot.commitments.map(c => [c.project_id, canonicalJson({ ...c, as: 'commitment' })] as const),
]);

/**
 * The snapshot rebuilt from today's projects and the run's own inputs, against
 * the one that was frozen. `unknown_left_out` is not checked: a project that was
 * left out is not in the snapshot, so what happens to it does not make it stale.
 */
export function compareWithToday(run: OptimizationRun, projects: SnapshotProject[]): StaleCheck {
  const parsed = parseRunInputs(run.inputs);
  const rebuilt = parsed.inputs && !parsed.inputErrors.length ? buildSnapshot(projects, parsed.inputs) : null;
  if (!rebuilt?.ok) {
    // Name what is gone or new even though today's data builds nothing.
    const classified = classifyProjects(projects, parsed.inputs?.leftOut || []);
    const today = new Set([...classified.candidates, ...classified.commitments].map(p => p.id));
    const frozen = Array.from(entries(run.snapshot!).keys());
    return {
      stale: true, currentHash: null,
      changes: [
        ...frozen.filter(id => !today.has(id)).map(projectId => ({ projectId, change: 'removed' as const })),
        ...Array.from(today).filter(id => !frozen.includes(id)).map(projectId => ({ projectId, change: 'added' as const })),
      ],
      blockers: rebuilt ? rebuilt.blockers : [], inputErrors: rebuilt ? rebuilt.inputErrors : parsed.inputErrors,
    };
  }
  const stale = rebuilt.snapshotHash !== run.snapshotHash;
  const changes: SnapshotChange[] = [];
  if (stale) {
    const before = entries(run.snapshot!);
    const after = entries(rebuilt.snapshot);
    before.forEach((text, projectId) => {
      if (!after.has(projectId)) changes.push({ projectId, change: 'removed' });
      else if (after.get(projectId) !== text) changes.push({ projectId, change: 'changed' });
    });
    after.forEach((_text, projectId) => { if (!before.has(projectId)) changes.push({ projectId, change: 'added' }); });
  }
  return { stale, currentHash: rebuilt.snapshotHash, changes, blockers: [], inputErrors: [] };
}

export async function staleCheck(deps: RunDeps, who: Who, runId: string): Promise<Out> {
  const found = await find(deps, who.orgId, runId);
  if (!found) return NOT_FOUND();
  if (!found.run.snapshot) return out(409, { error: 'no_snapshot' });
  const projects = await loadOrgProjects(deps.db, who.orgId);
  return out(200, { ...compareWithToday(found.run, projects) });
}

export async function applyRun(deps: RunDeps, who: Who, runId: string): Promise<Out> {
  const found = await find(deps, who.orgId, runId);
  if (!found) return NOT_FOUND();
  const { ref } = found;
  let run = await expireIfDue(deps, found);
  if (run.status === 'applied') return out(200, { run: view(run), alreadyApplied: true });
  if (run.status !== 'approved') return out(409, { error: run.status === 'expired' ? 'expired' : 'not_approved', run: view(run) });
  if (!deps.engine.configured()) return out(503, { error: 'nasaq_not_configured' });

  // The engine is asked first: what it reports as failed is never applied, and no answer applies nothing.
  const seen = await reconcile(deps, { ref, run });
  run = seen.run;
  // Someone else may have applied it, or its approval run out, while the engine was being asked.
  if (run.status === 'applied') return out(200, { run: view(run), alreadyApplied: true });
  if (run.status !== 'approved') return out(409, { error: run.status === 'expired' ? 'expired' : 'engine_run_failed', run: view(run) });
  const record = seen.record;
  if (!record) return out(503, { error: 'engine_unreachable', run: view(run) });
  const agreed = (record.status === 'approved' || record.status === 'completed') && record.resultHash === run.resultHash
    && record.decision?.outcome === 'approved' && record.decision.resultHash === run.resultHash;
  if (!agreed) return out(409, { error: 'engine_not_approved', run: view(run) });

  const result = await deps.db.runTransaction(async (tx): Promise<{ error: string; check?: StaleCheck } | null> => {
    const current = readRun((await tx.get(ref)).data() as Record<string, unknown>);
    if (current.status === 'applied') return { error: 'already_applied' };
    if (current.status !== 'approved' || !current.decision || !current.snapshot) return { error: 'not_approved' };
    const projects = await loadOrgProjects(deps.db, who.orgId, tx);

    const verdict = judgeResult(
      { id: current.id, orgId: current.orgId, snapshotHash: current.snapshotHash, snapshot: current.snapshot },
      current.result, { resultHash: current.resultHash ?? undefined, solverStatus: current.solverStatus ?? undefined });
    if (!verdict.accepted || verdict.outcome !== 'solved') {
      writeMove(tx, ref, current, {
        steps: [{ from: 'approved', to: 'failed' }],
        patch: { reason: 'result_rejected', failure: { reason: verdict.accepted ? 'not_a_selection' : verdict.why, errors: [] } },
        actor: 'nasaq', action: 'run.apply',
      });
      return { error: 'result_rejected' };
    }

    const check = compareWithToday(current, projects);
    if (check.stale) {
      writeMove(tx, ref, current, {
        steps: [{ from: 'approved', to: 'expired' }], patch: { expiredReason: 'portfolio_changed' },
        actor: who.uid, action: 'run.apply', detail: { currentHash: check.currentHash },
      });
      return { error: 'portfolio_changed', check };
    }

    const selected = new Set(current.result!.selected as string[]);
    const changes = current.snapshot.candidates.map(c => ({
      projectId: c.project_id, outcome: selected.has(c.project_id) ? 'selected' as const : 'not_selected' as const,
    }));
    // One field on each candidate and nothing else: not its status, not a commitment.
    changes.forEach(({ projectId, outcome }) => {
      tx.update(deps.db.doc(`organizations/${who.orgId}/projects/${projectId}`), {
        portfolioDecision: { runId: current.id, outcome, decidedAt: current.decision!.at, decidedBy: current.decision!.by },
      });
    });
    writeMove(tx, ref, current, {
      steps: [{ from: 'approved', to: 'applied' }],
      patch: { applied: { by: who.uid, byName: who.name, at: FieldValue.serverTimestamp(), hashAtApply: check.currentHash, changes } },
      actor: who.uid, action: 'run.apply',
      detail: { selected: selected.size, notSelected: changes.length - selected.size },
    });
    return null;
  });

  const after = view(await reload(ref));
  if (!result) return out(200, { run: after });
  if (result.error === 'already_applied') return out(200, { run: after, alreadyApplied: true });
  return out(409, { error: result.error, ...(result.check ? { changes: result.check.changes, blockers: result.check.blockers } : {}), run: after });
}
