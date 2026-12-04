/**
 * Whether the portfolio has changed since a run's snapshot was taken.
 *
 *   POST (no body) → { stale, currentHash, changes, blockers, inputErrors }
 *
 * Writes nothing.
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { staleCheck } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: { runId: string } };

export const POST = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'view', 'none', (deps, who) => staleCheck(deps, who, params.runId));
