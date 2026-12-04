/**
 * One run, brought up to what the engine holds.
 *
 *   GET → { run, engine: 'ok' | 'not_needed' | 'not_configured' | 'unreachable' | 'unknown_run' | 'bad_response' }
 *
 * Events can be lost, so viewing a run that is not finished asks the engine.
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { getRun } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Params = { params: { runId: string } };

export const GET = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'view', 'none', (deps, who) => getRun(deps, who, params.runId));
