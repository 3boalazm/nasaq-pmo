/**
 * Write an approved selection to the portfolio.
 *
 *   POST (no body)
 *
 * Only an approved run, only when the engine still holds it as approved, and
 * only when a snapshot rebuilt now is the one that was approved. Writes
 * portfolioDecision on the candidates and nothing else on any project.
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { applyRun } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Params = { params: { runId: string } };

export const POST = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'apply', 'none', (deps, who) => applyRun(deps, who, params.runId));
