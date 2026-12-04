/**
 * The organization's projects, as the snapshot builder needs them — server only.
 *
 * Every project, deleted ones and templates included: the builder tells a
 * dependency on a deleted project apart from one on a project that never
 * existed, and it can only do that when both are in the list.
 *
 * Only the fields a snapshot is built from are read. Names, descriptions,
 * clients and people are not fetched at all.
 */
import type { Firestore, Transaction } from 'firebase-admin/firestore';
import type { SnapshotProject } from './snapshot';

export const SNAPSHOT_PROJECT_FIELDS = [
  'status', 'ref', 'budget', 'budgetCurrency', 'strategicScore', 'dependencies', 'isDeleted', 'isTemplate',
] as const;

/** With a transaction, the projects are read inside it: apply compares and writes against the same data. */
export async function loadOrgProjects(db: Firestore, orgId: string, tx?: Transaction): Promise<SnapshotProject[]> {
  if (typeof orgId !== 'string' || !orgId || orgId.includes('/')) throw new Error('loadOrgProjects: invalid orgId');
  const query = db.collection(`organizations/${orgId}/projects`).select(...SNAPSHOT_PROJECT_FIELDS);
  const found = await (tx ? tx.get(query) : query.get());
  return found.docs.map((doc) => {
    const data = doc.data() || {};
    const project: Record<string, unknown> = {};
    SNAPSHOT_PROJECT_FIELDS.forEach((field) => { if (data[field] !== undefined) project[field] = data[field]; });
    project.id = doc.id;                                // the document's own id, whatever a field inside it says
    return project as unknown as SnapshotProject;
  });
}
