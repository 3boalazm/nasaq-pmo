/**
 * The organization's optimization settings.
 *
 *   GET → { explain, engineConfigured, approvalWindowDays }
 *   PUT { explain: boolean }
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { getSettings, putSettings } from '@/lib/optimization/profiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const GET = (req: NextRequest) => optimizationRoute(req, 'view', 'none', (deps, who) => getSettings(deps, who));

export const PUT = (req: NextRequest) => optimizationRoute(req, 'edit_profiles', 'json', putSettings);
