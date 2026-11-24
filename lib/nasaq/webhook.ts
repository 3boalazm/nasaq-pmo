/**
 * Events from the نسق engine (POST /api/nasaq/events), server only.
 *
 * نسق signs each request with HMAC-SHA256 over "<timestamp>.<body>" using this
 * app's own key for it (NASAQ_API_KEY — the same value نسق knows as the "pmo"
 * entry of AIDOS_EXTRA_KEYS), so no extra secret is needed.
 */
import { createHmac, timingSafeEqual } from 'crypto';

export const MAX_SKEW_SECONDS = 300;

export function verifySignature(secret: string, ts: string, body: string, signature: string,
                                now: number = Date.now() / 1000): boolean {
  const t = Number(ts);
  if (!secret || !signature || !Number.isFinite(t) || Math.abs(now - t) > MAX_SKEW_SECONDS) return false;
  const expected = createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Firestore doc id for an event key such as "exec:12" or "run:loop-x". */
export function docIdFor(key: string): string {
  return ('nasaq-' + key).replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 140);
}

export interface NasaqSummaryPayload {
  project_id: string;
  stage: string;
  stages_total: number;
  stages_done: number;
  progress_pct: number;
  awaiting_approval: string[];
  cost_usd: number;
}

export interface NasaqEvent {
  event: 'progress' | 'deliverable' | 'approval_needed' | 'approval_resolved';
  external_id: string;
  project_id: string;
  summary: NasaqSummaryPayload | null;
  data: Record<string, unknown>;
  ts: number;
}
