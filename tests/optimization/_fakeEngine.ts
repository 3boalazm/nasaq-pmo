/**
 * A stand-in for the engine's run API (AI-DOS /api/pmo/optimization-runs), for
 * route tests: the same states, answers and refusals, with the golden result
 * standing in for a solve. The real engine is exercised by the end-to-end test.
 */
import solved from '../fixtures/optimization/portfolio-01.result.json';
import { resultHashOf } from '@/lib/optimization/result';

export interface EngineRun {
  org_id: string;
  run_id: string;
  snapshot_hash: string;
  snapshot: any;
  explain: boolean;
  status: string;
  solver_status: string | null;
  reason: string | null;
  result: any;
  result_hash: string | null;
  decision: any;
  event_seq: number;
}

export type SolveAs = 'OPTIMAL' | 'FEASIBLE' | 'INFEASIBLE';

/** The golden result, made to be about this run, with the hash of what it says. */
export function resultFor(runId: string, orgId: string, status: SolveAs = 'OPTIMAL'): Record<string, any> {
  const r = JSON.parse(JSON.stringify(solved.result));
  r.run_id = runId;
  r.org_id = orgId;
  r.solver.status = status;
  if (status === 'FEASIBLE') r.best_bound = r.objective_value + 5000;
  if (status === 'INFEASIBLE') {
    Object.assign(r, { selected: [], not_selected: [], objective_value: null, best_bound: null, verification: null, diagnostics: [{ code: 'unclassified' }] });
  }
  r.result_hash = resultHashOf(r);
  return r;
}

export class FakeEngine {
  runs = new Map<string, EngineRun>();
  /** every request: 'POST /api/pmo/optimization-runs', … */
  calls: string[] = [];
  /** the engine cannot be reached at all */
  down = false;
  /** the next answers, by 'METHOD suffix', instead of the real behaviour */
  answer: Record<string, { status: number; body: unknown } | 'throw'> = {};
  solveAs: SolveAs = 'OPTIMAL';
  /** leave a created run unsolved until it is read again */
  lazy = false;
  /** the check after a decision refuses the stored result */
  reviewFails = false;
  /** apply the request, then lose the answer */
  loseAnswer: string[] = [];
  /** changes a result before it is stored: what a faulty engine would send */
  tamper: ((result: any) => void) | null = null;
  beforeCreate: ((request: any) => void) | null = null;
  /** delivers events while a request is still being answered */
  deliver: ((run: EngineRun, event: string) => Promise<void>) | null = null;
  private pending: string[] = [];

  fetch = async (path: string, init: RequestInit = {}): Promise<Response> => {
    const method = init.method ?? 'GET';
    const url = new URL(path, 'http://engine.test');
    this.calls.push(`${method} ${url.pathname}`);
    if (this.down) throw new TypeError('fetch failed');
    const m = /^\/api\/pmo\/optimization-runs(?:\/([^/]+))?(?:\/(decision|cancel))?$/.exec(url.pathname);
    if (!m) return this.json(404, { error: 'not found' });
    const [, id, action] = m;
    const kind = action ?? (method === 'POST' ? 'create' : 'get');
    const scripted = this.answer[kind];
    if (scripted === 'throw') throw new TypeError('fetch failed');
    if (scripted) return this.json(scripted.status, scripted.body);
    const body = init.body ? JSON.parse(init.body as string) : null;

    let response: Response;
    if (kind === 'create') response = await this.create(body);
    else {
      const org = body?.org_id ?? url.searchParams.get('org_id');
      const run = this.runs.get(decodeURIComponent(id));
      if (!run || run.org_id !== org) response = this.json(404, { error: 'not found' });
      else if (kind === 'get') { if (run.status === 'received' || run.status === 'running') this.solve(run); response = this.record(run); }
      else if (kind === 'cancel') response = this.cancel(run);
      else response = this.decide(run, body);
    }
    await this.flush();
    if (this.loseAnswer.includes(kind)) throw new TypeError('socket hang up');
    return response;
  };

  private json(status: number, body: unknown) {
    return new Response(JSON.stringify(body), { status });
  }

  record(run: EngineRun, status = 200) {
    return this.json(status, this.public(run));
  }

  public(run: EngineRun) {
    const { snapshot: _s, explain: _e, ...rest } = run;
    return { ...rest, aidos_run_id: `opt-${run.run_id}`, kind: 'portfolio_selection' };
  }

  private emit(run: EngineRun, event: string) {
    run.event_seq += 1;
    this.pending.push(`${run.run_id} ${event} ${run.event_seq}`);
  }

  private async flush() {
    const waiting = this.pending.splice(0);
    if (!this.deliver) return;
    for (const line of waiting) {
      const [id, event, seq] = line.split(' ');
      await this.deliver({ ...this.runs.get(id)!, event_seq: Number(seq) }, event);
    }
  }

  private async create(body: any) {
    this.beforeCreate?.(body);
    let run = this.runs.get(body.run_id);
    if (run) {
      if (run.snapshot_hash !== body.snapshot_hash) return this.json(409, { error: 'snapshot_hash_mismatch' });
      return this.record(run);
    }
    run = {
      org_id: body.org_id, run_id: body.run_id, snapshot_hash: body.snapshot_hash, snapshot: body.snapshot, explain: body.explain,
      status: 'received', solver_status: null, reason: null, result: null, result_hash: null, decision: null, event_seq: 0,
    };
    this.runs.set(run.run_id, run);
    if (!this.lazy) this.solve(run);
    return this.record(run, 201);
  }

  solve(run: EngineRun) {
    this.emit(run, 'optimization.started');
    const result = resultFor(run.run_id, run.org_id, this.solveAs);
    this.tamper?.(result);
    Object.assign(run, {
      status: this.solveAs === 'INFEASIBLE' ? 'infeasible' : 'awaiting_decision',
      solver_status: this.solveAs, result, result_hash: result.result_hash,
    });
    this.emit(run, 'optimization.result_ready');
    if (this.solveAs !== 'INFEASIBLE') this.emit(run, 'optimization.approval_needed');
  }

  private cancel(run: EngineRun) {
    if (['received', 'running', 'awaiting_decision'].includes(run.status)) {
      run.status = 'cancelled';
      this.emit(run, 'optimization.cancelled');
    }
    return this.record(run);
  }

  private decide(run: EngineRun, body: any) {
    const refused = (error: string, status = 409) => this.json(status, { error, status: run.status });
    if (run.decision) {
      return run.decision.outcome === body.outcome && run.decision.result_hash === body.result_hash ? this.record(run) : refused('already_decided');
    }
    if (run.status !== 'awaiting_decision') return refused('not_at_gate');
    if (body.result_hash !== run.result_hash) return refused('result_hash_mismatch');
    if (body.outcome === 'approved' && run.solver_status !== 'OPTIMAL' && body.acknowledged_not_optimal !== true) {
      return refused('acknowledgement_required', 422);
    }
    run.decision = { outcome: body.outcome, approver: body.approver, result_hash: body.result_hash, acknowledged_not_optimal: body.acknowledged_not_optimal };
    if (body.outcome === 'rejected') { run.status = 'rejected'; this.emit(run, 'optimization.completed'); }
    else if (this.reviewFails) { run.status = 'failed'; run.reason = 'verification_failed'; this.emit(run, 'optimization.failed'); }
    else { run.status = 'completed'; this.emit(run, 'optimization.completed'); }
    return this.record(run);
  }
}
