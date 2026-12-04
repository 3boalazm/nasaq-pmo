/**
 * Stop a run nobody has decided on.
 *
 *   POST (no body)
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { cancelRun } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: { runId: string } };

export const POST = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'run', 'none', (deps, who) => cancelRun(deps, who, params.runId));
