/**
 * A person's approval or rejection of a run's result.
 *
 *   POST { outcome: 'approved' | 'rejected', resultHash, rationale?, acknowledgedNotOptimal? }
 *
 * The decision is recorded as pending, sent to the engine, and the run moves
 * only when the engine has accepted it. Nothing is applied.
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { decideRun } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Params = { params: { runId: string } };

export const POST = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'decide', 'json', (deps, who, body) => decideRun(deps, who, params.runId, body));
