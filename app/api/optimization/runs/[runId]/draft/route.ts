/**
 * Save or discard a draft. Only a draft, or a blocked run, which becomes one again.
 *
 *   PUT { inputs, profileId?, parentRunId?, scenarioLabel? }
 *   DELETE
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { discardDraft, saveDraft } from '@/lib/optimization/runs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: { runId: string } };

export const PUT = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'run', 'json', (deps, who, body) => saveDraft(deps, who, params.runId, body));

export const DELETE = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'run', 'none', (deps, who) => discardDraft(deps, who, params.runId));
