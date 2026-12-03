/**
 * نسق execution engine — server-side client (API routes only).
 *
 * نسق PMO owns portfolio, budget and governance; نسق (the engine) runs the
 * agents. A PMO project is linked to exactly one execution project there,
 * keyed by (NASAQ_SOURCE, PMO project id). The engine's API key stays on the
 * server: NASAQ_API_KEY is never sent to the browser.
 */
export const NASAQ_SOURCE = 'nasaq-pmo';

const PRODUCTION_ENGINE_URL = 'https://ai-dos.vercel.app';

type Env = Record<string, string | undefined>;

/**
 * Where the engine is. NASAQ_API_URL when it is set. Without it, the production
 * engine — but only for the production deployment (VERCEL_ENV). A preview build
 * or a developer's machine gets no address at all rather than production's:
 * anything that is not production has to be pointed somewhere on purpose.
 */
export function resolveNasaqUrl(env: Env = process.env): string {
  const explicit = (env.NASAQ_API_URL || '').trim().replace(/\/+$/, '');
  if (explicit) return explicit;
  return env.VERCEL_ENV === 'production' ? PRODUCTION_ENGINE_URL : '';
}

export const NASAQ_URL = resolveNasaqUrl();

/** A key and an address. Either one missing and every engine route answers "not configured". */
export function nasaqConfigured(env: Env = process.env): boolean {
  return Boolean(env.NASAQ_API_KEY) && Boolean(resolveNasaqUrl(env));
}

export interface NasaqSummary {
  project_id: string;
  name: string;
  goal: string;
  status: string;
  stage: string;
  stages_total: number;
  stages_done: number;
  progress_pct: number;
  awaiting_approval: string[];
  cost_usd: number;
  link: { source: string; external_id: string; external_url: string } | null;
}

export async function nasaqFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${NASAQ_URL}${path}`, {
    ...init,
    cache: 'no-store',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${process.env.NASAQ_API_KEY}`,
      ...(init.headers || {}),
    },
  });
}
