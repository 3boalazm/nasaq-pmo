/**
 * Create a weights profile.
 *
 *   POST { name, currency, objective, maxSelected?, timeLimitS }
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { createProfile } from '@/lib/optimization/profiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export const POST = (req: NextRequest) => optimizationRoute(req, 'edit_profiles', 'json', createProfile);
