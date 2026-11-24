/**
 * نسق execution engine — server-side client (API routes only).
 *
 * نسق PMO owns portfolio, budget and governance; نسق (the engine) runs the
 * agents. A PMO project is linked to exactly one execution project there,
 * keyed by (NASAQ_SOURCE, PMO project id). The engine's API key stays on the
 * server: NASAQ_API_KEY is never sent to the browser.
 */
export const NASAQ_SOURCE = 'nasaq-pmo';

export const NASAQ_URL = (process.env.NASAQ_API_URL || 'https://ai-dos.vercel.app').replace(/\/+$/, '');

export function nasaqConfigured(): boolean {
  return Boolean(process.env.NASAQ_API_KEY);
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
