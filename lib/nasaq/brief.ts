/**
 * The project file نسق PMO sends to the نسق engine, so chats, agents and
 * stages there work from what the project actually is. Server only.
 *
 * Built from Firestore with the Admin SDK; bounded on the engine side too.
 * Sent when the project is started in نسق and again whenever someone opens it
 * and the file has changed (hash kept on nasaqLinks/{projectId}).
 */
import { createHash } from 'crypto';
import type { Firestore } from 'firebase-admin/firestore';

const MAX = 15;

type Loc = string | { ar?: string; en?: string } | undefined | null;
const txt = (v: Loc): string =>
  !v ? '' : typeof v === 'string' ? v : (v.ar || v.en || '');

function day(v: unknown): string {
  if (!v) return '';
  const d = typeof (v as { toDate?: () => Date }).toDate === 'function'
    ? (v as { toDate: () => Date }).toDate()
    : new Date(v as string);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
}

export interface ProjectBrief {
  name: string; client: string; client_website: string; client_sector: string; description: string; status: string; priority: string; rag: string;
  start: string; end: string; budget: string; actual_cost: string; sponsor: string; manager: string;
  url: string;
  goals: { name: string; kpi: string }[];
  deliverables: { name: string; status: string }[];
  risks: { title: string; level: string; status: string }[];
  pending_decisions: { title: string }[];
}

export async function buildBrief(db: Firestore, orgId: string, projectId: string,
                                 appUrl: string): Promise<ProjectBrief | null> {
  const org = `organizations/${orgId}`;
  const snap = await db.doc(`${org}/projects/${projectId}`).get();
  if (!snap.exists) return null;
  const p = snap.data() || {};
  const clientId: string = p.clientId || '';

  const [client, deliverables, risks, decisions, sponsor, manager, goals] = await Promise.all([
    clientId ? db.doc(`${org}/clients/${clientId}`).get() : null,
    db.collection(`${org}/deliverables`).where('projectId', '==', projectId).limit(50).get(),
    db.collection(`${org}/risks`).where('projectId', '==', projectId).limit(50).get(),
    db.collection(`${org}/decisions`).where('linkedProjectId', '==', projectId)
      .where('status', '==', 'pending').limit(MAX).get(),
    clientId && p.sponsorStakeholderId
      ? db.doc(`${org}/clients/${clientId}/stakeholders/${p.sponsorStakeholderId}`).get() : null,
    p.projectManagerId ? db.doc(`users/${p.projectManagerId}`).get() : null,
    Promise.all(((p.linkedGoalIds as string[]) || []).slice(0, MAX).map((g) =>
      clientId ? db.doc(`${org}/clients/${clientId}/goals/${g}`).get() : null)),
  ]);

  const budget = typeof p.budget === 'number' ? `${p.budget.toFixed(1)} M SAR` : '';
  const actual = typeof p.actualCost === 'number' ? `${p.actualCost.toFixed(1)} M SAR` : '';
  return {
    name: txt(p.name), client: client?.exists ? txt(client.data()?.name) : txt(p.clientName),
    client_website: client?.exists ? String(client.data()?.website || '').slice(0, 300) : '',
    client_sector: client?.exists ? String(client.data()?.sector || '').slice(0, 80) : '',
    description: txt(p.description), status: p.status || '', priority: p.priority || '',
    rag: p.ragStatus || '', start: day(p.startDate), end: day(p.endDate),
    budget, actual_cost: actual,
    sponsor: sponsor?.exists ? txt(sponsor.data()?.name) : '',
    // projectManagerId holds a user id or, as the project page shows it, the manager's name
    manager: manager?.exists ? txt(manager.data()?.displayName) : String(p.projectManagerId || '').slice(0, 120),
    url: `${appUrl}/projects/${projectId}`,
    goals: goals.filter((g) => g?.exists).map((g) => ({
      name: txt(g!.data()?.name), kpi: txt(g!.data()?.kpiName) })),
    deliverables: deliverables.docs.map((d) => d.data())
      .filter((d) => !d.isDeleted).slice(0, MAX)
      .map((d) => ({ name: txt(d.name), status: d.status || '' })),
    risks: risks.docs.map((d) => d.data())
      .filter((r) => !r.isDeleted && r.status !== 'closed').slice(0, MAX)
      .map((r) => ({ title: r.title || txt(r.description), level: r.riskLevel || '', status: r.status || '' })),
    pending_decisions: decisions.docs.map((d) => ({ title: d.data().title || '' })).filter((d) => d.title),
  };
}

export function briefHash(brief: ProjectBrief): string {
  return createHash('sha256').update(JSON.stringify(brief)).digest('hex').slice(0, 32);
}
