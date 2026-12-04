/**
 * Start a portfolio optimization run, or save it as a draft.
 *
 *   POST { inputs?, draftId?, saveOnly?, profileId?, parentRunId?, scenarioLabel? }
 *
 * The request is validated; if it is ready the snapshot is frozen, stored, and
 * sent to the engine. A blocked request is stored with what blocks it and
 * nothing is sent. With draftId of a run that was sent and not accepted, the
 * same frozen snapshot is sent again.
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { startRun } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
/** The engine may solve the run while this request waits. */
export const maxDuration = 60;

export const POST = (req: NextRequest) => optimizationRoute(req, 'run', 'json', startRun);
