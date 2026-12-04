/**
 * Replace a weights profile. Past runs keep the weights frozen in their snapshot.
 *
 *   PUT { name, currency, objective, maxSelected?, timeLimitS }
 */
import { NextRequest } from 'next/server';
import { optimizationRoute } from '@/lib/optimization/http';
import { updateProfile } from '@/lib/optimization/profiles';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = { params: { profileId: string } };

export const PUT = (req: NextRequest, { params }: Params) =>
  optimizationRoute(req, 'edit_profiles', 'json', (deps, who, body) => updateProfile(deps, who, params.profileId, body));
