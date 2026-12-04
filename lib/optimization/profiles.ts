/**
 * Weight profiles and the organization's optimization settings — server only.
 *
 * A profile is a convenience for filling a request. A run copies what it uses
 * into its own inputs and snapshot, so editing a profile never changes a past
 * run. The one setting is whether the organization asks for a written
 * explanation of results; it is off until someone turns it on.
 */
import { FieldValue } from 'firebase-admin/firestore';
import { MAX_CANDIDATES, MAX_TIME_LIMIT_S, MAX_WEIGHT } from './limits';
import { CURRENCY_DECIMALS } from './money';
import { DOC_ID, type Out, type RunDeps, type Who } from './runs';
import { toClient } from './stored';
import { OPTIMIZATION_PROFILES, OPTIMIZATION_SETTINGS, SCORE_DIMENSIONS } from './types';

export const MAX_PROFILE_NAME = 80;
const FIELDS = ['name', 'currency', 'objective', 'maxSelected', 'timeLimitS'];

const out = (status: number, body: Record<string, unknown>): Out => ({ status, body });
const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const intWithin = (v: unknown, min: number, max: number) => Number.isSafeInteger(v) && (v as number) >= min && (v as number) <= max;

/** The same objective a run accepts (snapshot.ts), and nothing else. */
function validObjective(o: unknown): boolean {
  if (!isPlainObject(o)) return false;
  const keys = Object.keys(o).sort().join(',');
  if (o.mode === 'overall_only') return keys === 'mode';
  if (o.mode !== 'weighted_dimensions' || keys !== 'mode,weights' || !isPlainObject(o.weights)) return false;
  const weights = Object.entries(o.weights);
  return weights.length > 0 && weights.every(([k, w]) => (SCORE_DIMENSIONS as readonly string[]).includes(k) && intWithin(w, 1, MAX_WEIGHT));
}

function readProfile(body: unknown): { value: Record<string, unknown> } | Out {
  if (!isPlainObject(body)) return out(400, { error: 'invalid_request' });
  const unknown = Object.keys(body).filter(k => !FIELDS.includes(k)).sort();
  if (unknown.length) return out(400, { error: 'unknown_field', fields: unknown });
  const bad = (field: string) => out(400, { error: 'invalid_field', field });
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > MAX_PROFILE_NAME) return bad('name');
  if (typeof body.currency !== 'string' || !Object.prototype.hasOwnProperty.call(CURRENCY_DECIMALS, body.currency)) return bad('currency');
  if (!validObjective(body.objective)) return bad('objective');
  const maxSelected = body.maxSelected ?? null;
  if (maxSelected !== null && !intWithin(maxSelected, 0, MAX_CANDIDATES)) return bad('maxSelected');
  if (!intWithin(body.timeLimitS, 1, MAX_TIME_LIMIT_S)) return bad('timeLimitS');
  return { value: { name, currency: body.currency, objective: body.objective, maxSelected, timeLimitS: body.timeLimitS } };
}

export async function createProfile(deps: RunDeps, who: Who, body: unknown): Promise<Out> {
  const read = readProfile(body);
  if (!('value' in read)) return read;
  const ref = deps.db.collection(OPTIMIZATION_PROFILES).doc();
  const at = FieldValue.serverTimestamp();
  await ref.create({ ...read.value, id: ref.id, orgId: who.orgId, createdBy: who.uid, updatedBy: who.uid, createdAt: at, updatedAt: at });
  return out(201, { profile: toClient((await ref.get()).data()) });
}

export async function updateProfile(deps: RunDeps, who: Who, profileId: string, body: unknown): Promise<Out> {
  if (!DOC_ID.test(profileId)) return out(404, { error: 'not_found' });
  const ref = deps.db.collection(OPTIMIZATION_PROFILES).doc(profileId);
  if ((await ref.get()).data()?.orgId !== who.orgId) return out(404, { error: 'not_found' });
  const read = readProfile(body);
  if (!('value' in read)) return read;
  await ref.update({ ...read.value, updatedBy: who.uid, updatedAt: FieldValue.serverTimestamp() });
  return out(200, { profile: toClient((await ref.get()).data()) });
}

export async function getSettings(deps: RunDeps, who: Who): Promise<Out> {
  const data = (await deps.db.collection(OPTIMIZATION_SETTINGS).doc(who.orgId).get()).data();
  return out(200, {
    explain: data?.explain === true,
    engineConfigured: deps.engine.configured(),
    approvalWindowDays: deps.approvalWindowDays,
  });
}

export async function putSettings(deps: RunDeps, who: Who, body: unknown): Promise<Out> {
  if (!isPlainObject(body) || Object.keys(body).join(',') !== 'explain' || typeof body.explain !== 'boolean') {
    return out(400, { error: 'invalid_request' });
  }
  await deps.db.collection(OPTIMIZATION_SETTINGS).doc(who.orgId).set(
    { orgId: who.orgId, explain: body.explain, updatedBy: who.uid, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
  return getSettings(deps, who);
}
