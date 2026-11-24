/**
 * Seed Service — writes Foundation Model data to Firestore
 *
 * Strategy:
 * - Check by ref before writing (idempotent — safe to run multiple times)
 * - Write order: clients → stakeholders (need clientId) → goals → decisions
 * - Also seeds existing objectives/initiatives/projects/risks/benefits
 */

import {
  collection, addDoc, getDocs, query,
  where, serverTimestamp, doc, updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import { COLLECTIONS } from '@/lib/types';
import {
  SEED_CLIENTS, SEED_STAKEHOLDERS, SEED_GOALS, SEED_DECISIONS,
} from '@/data/seed-clients';
import {
  SEED_OBJECTIVES, SEED_INITIATIVES, SEED_PROJECTS,
  SEED_RISKS, SEED_BENEFITS,
} from '@/data/seed';

// ─── Progress reporting ───────────────────────────────────────────────────────

export interface SeedProgress {
  step:    string;
  done:    number;
  total:   number;
  errors:  string[];
}

export type ProgressCallback = (p: SeedProgress) => void;

// ─── Main seed function ───────────────────────────────────────────────────────

export async function runSeed(
  orgId: string,
  userId: string,
  onProgress?: ProgressCallback
): Promise<{ success: boolean; summary: string; errors: string[] }> {

  const errors: string[] = [];
  const report = (step: string, done: number, total: number) =>
    onProgress?.({ step, done, total, errors });

  try {

    // ── Step 1: Clients ───────────────────────────────────────────────────
    report('Seeding clients...', 0, SEED_CLIENTS.length);
    const clientIdMap: Record<string, string> = {}; // ref → Firestore ID

    for (let i = 0; i < SEED_CLIENTS.length; i++) {
      const { ref, ...data } = SEED_CLIENTS[i];
      try {
        // Check for duplicate by name.ar
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.clients(orgId)),
            where('name.ar', '==', data.name.ar))
        );
        if (!existing.empty) {
          clientIdMap[ref] = existing.docs[0].id;
          report('Seeding clients...', i + 1, SEED_CLIENTS.length);
          continue;
        }
        const docRef = await addDoc(collection(db, COLLECTIONS.clients(orgId)), {
          ...data,
          orgId,
          isDeleted: false,
          createdBy: userId,
          updatedBy: userId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        clientIdMap[ref] = docRef.id;
      } catch (e) {
        errors.push(`Client ${ref}: ${String(e)}`);
      }
      report('Seeding clients...', i + 1, SEED_CLIENTS.length);
    }

    // ── Step 2: Stakeholders ──────────────────────────────────────────────
    report('Seeding stakeholders...', 0, SEED_STAKEHOLDERS.length);
    const stakeholderIdMap: Record<string, string> = {}; // clientRef+index → Firestore ID

    let sIndex = 0;
    for (const sh of SEED_STAKEHOLDERS) {
      const clientId = clientIdMap[sh.clientRef];
      if (!clientId) { errors.push(`Stakeholder: no clientId for ${sh.clientRef}`); continue; }

      const { clientRef, ...data } = sh;
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.stakeholders(orgId, clientId)),
            where('email', '==', data.email))
        );
        if (!existing.empty) {
          stakeholderIdMap[`${clientRef}-S${sIndex + 1}`] = existing.docs[0].id;
        } else {
          const ref = await addDoc(
            collection(db, COLLECTIONS.stakeholders(orgId, clientId)),
            {
              ...data,
              clientId,
              orgId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }
          );
          stakeholderIdMap[`${clientRef}-S${sIndex + 1}`] = ref.id;
        }
      } catch (e) {
        errors.push(`Stakeholder ${data.email}: ${String(e)}`);
      }
      sIndex++;
      report('Seeding stakeholders...', sIndex, SEED_STAKEHOLDERS.length);
    }

    // Rebuild stakeholder map with proper refs (C01-S1, C01-S2, C02-S1, etc.)
    const clientStakeholderCount: Record<string, number> = {};
    const stakeholderRefMap: Record<string, string> = {};
    let globalIdx = 0;
    for (const sh of SEED_STAKEHOLDERS) {
      const cRef = sh.clientRef;
      clientStakeholderCount[cRef] = (clientStakeholderCount[cRef] ?? 0) + 1;
      const key = `${cRef}-S${clientStakeholderCount[cRef]}`;
      stakeholderRefMap[key] = stakeholderIdMap[`${cRef}-S${globalIdx + 1}`] ?? '';
      globalIdx++;
    }

    // ── Step 3: Goals ─────────────────────────────────────────────────────
    report('Seeding goals...', 0, SEED_GOALS.length);
    const goalIdMap: Record<string, string> = {};

    for (let i = 0; i < SEED_GOALS.length; i++) {
      const { clientRef, ownerStakeholderRef, ...data } = SEED_GOALS[i];
      const clientId = clientIdMap[clientRef];
      if (!clientId) { errors.push(`Goal: no clientId for ${clientRef}`); continue; }

      const ownerStakeholderId = stakeholderRefMap[ownerStakeholderRef] ?? '';

      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.goals(orgId, clientId)),
            where('name.ar', '==', data.name.ar))
        );
        if (!existing.empty) {
          goalIdMap[`${clientRef}-G${i}`] = existing.docs[0].id;
        } else {
          const ref = await addDoc(
            collection(db, COLLECTIONS.goals(orgId, clientId)),
            {
              ...data,
              orgId,
              clientId,
              ownerStakeholderId,
              isDeleted: false,
              createdBy: userId,
              updatedBy: userId,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }
          );
          goalIdMap[`${clientRef}-G${i}`] = ref.id;
        }
      } catch (e) {
        errors.push(`Goal ${data.name.ar}: ${String(e)}`);
      }
      report('Seeding goals...', i + 1, SEED_GOALS.length);
    }

    // ── Step 4: Decisions ─────────────────────────────────────────────────
    report('Seeding decisions...', 0, SEED_DECISIONS.length);
    for (let i = 0; i < SEED_DECISIONS.length; i++) {
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.decisions(orgId)),
            where('title', '==', SEED_DECISIONS[i].title))
        );
        if (existing.empty) {
          await addDoc(collection(db, COLLECTIONS.decisions(orgId)), {
            ...SEED_DECISIONS[i],
            orgId,
            isDeleted: false,
            createdBy: userId,
            updatedBy: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (e) {
        errors.push(`Decision ${i}: ${String(e)}`);
      }
      report('Seeding decisions...', i + 1, SEED_DECISIONS.length);
    }

    // ── Step 5: Objectives ────────────────────────────────────────────────
    report('Seeding objectives...', 0, SEED_OBJECTIVES.length);
    for (let i = 0; i < SEED_OBJECTIVES.length; i++) {
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.objectives(orgId)),
            where('ref', '==', SEED_OBJECTIVES[i].ref))
        );
        if (existing.empty) {
          await addDoc(collection(db, COLLECTIONS.objectives(orgId)), {
            ...SEED_OBJECTIVES[i],
            orgId,
            isDeleted: false,
            createdBy: userId,
            updatedBy: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (e) {
        errors.push(`Objective ${SEED_OBJECTIVES[i].ref}: ${String(e)}`);
      }
      report('Seeding objectives...', i + 1, SEED_OBJECTIVES.length);
    }

    // ── Step 6: Initiatives ───────────────────────────────────────────────
    report('Seeding initiatives...', 0, SEED_INITIATIVES.length);
    for (let i = 0; i < SEED_INITIATIVES.length; i++) {
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.initiatives(orgId)),
            where('ref', '==', SEED_INITIATIVES[i].ref))
        );
        if (existing.empty) {
          await addDoc(collection(db, COLLECTIONS.initiatives(orgId)), {
            ...SEED_INITIATIVES[i],
            orgId,
            isDeleted: false,
            createdBy: userId,
            updatedBy: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (e) {
        errors.push(`Initiative ${SEED_INITIATIVES[i].ref}: ${String(e)}`);
      }
      report('Seeding initiatives...', i + 1, SEED_INITIATIVES.length);
    }

    // ── Step 7: Projects ──────────────────────────────────────────────────
    report('Seeding projects...', 0, SEED_PROJECTS.length);
    const projectClientMap: Record<string, string> = {
      P01: 'C01', P02: 'C01', P03: 'C02', P05: 'C03',
    };

    for (let i = 0; i < SEED_PROJECTS.length; i++) {
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.projects(orgId)),
            where('ref', '==', SEED_PROJECTS[i].ref))
        );
        if (existing.empty) {
          const clientRef  = projectClientMap[SEED_PROJECTS[i].ref] ?? '';
          const clientId   = clientIdMap[clientRef] ?? '';
          await addDoc(collection(db, COLLECTIONS.projects(orgId)), {
            ...SEED_PROJECTS[i],
            orgId,
            clientId,
            linkedGoalIds:     [],
            ragStatus:         SEED_PROJECTS[i].status === 'delayed' ? 'red' : 'green',
            ragReason:         '',
            progressPercentage: SEED_PROJECTS[i].completionPercentage ?? 0,
            isDeleted: false,
            createdBy: userId,
            updatedBy: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (e) {
        errors.push(`Project ${SEED_PROJECTS[i].ref}: ${String(e)}`);
      }
      report('Seeding projects...', i + 1, SEED_PROJECTS.length);
    }

    // ── Step 8: Risks ─────────────────────────────────────────────────────
    report('Seeding risks...', 0, SEED_RISKS.length);
    for (let i = 0; i < SEED_RISKS.length; i++) {
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.risks(orgId)),
            where('ref', '==', SEED_RISKS[i].ref))
        );
        if (existing.empty) {
          await addDoc(collection(db, COLLECTIONS.risks(orgId)), {
            ...SEED_RISKS[i],
            orgId,
            isDeleted: false,
            createdBy: userId,
            updatedBy: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (e) {
        errors.push(`Risk ${SEED_RISKS[i].ref}: ${String(e)}`);
      }
      report('Seeding risks...', i + 1, SEED_RISKS.length);
    }

    // ── Step 9: Benefits ──────────────────────────────────────────────────
    report('Seeding benefits...', 0, SEED_BENEFITS.length);
    for (let i = 0; i < SEED_BENEFITS.length; i++) {
      try {
        const existing = await getDocs(
          query(collection(db, COLLECTIONS.benefits(orgId)),
            where('ref', '==', SEED_BENEFITS[i].ref))
        );
        if (existing.empty) {
          await addDoc(collection(db, COLLECTIONS.benefits(orgId)), {
            ...SEED_BENEFITS[i],
            orgId,
            isDeleted: false,
            createdBy: userId,
            updatedBy: userId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (e) {
        errors.push(`Benefit ${SEED_BENEFITS[i].ref}: ${String(e)}`);
      }
      report('Seeding benefits...', i + 1, SEED_BENEFITS.length);
    }

    report('Done ✓', 1, 1);

    const totalRecords =
      SEED_CLIENTS.length + SEED_STAKEHOLDERS.length + SEED_GOALS.length +
      SEED_DECISIONS.length + SEED_OBJECTIVES.length + SEED_INITIATIVES.length +
      SEED_PROJECTS.length + SEED_RISKS.length + SEED_BENEFITS.length;

    return {
      success: errors.length === 0,
      summary: `Seeded ${totalRecords} records across 9 collections${errors.length > 0 ? ` (${errors.length} errors)` : ''}`,
      errors,
    };

  } catch (fatal) {
    return {
      success: false,
      summary: `Fatal error: ${String(fatal)}`,
      errors: [String(fatal)],
    };
  }
}

// ─── Count existing data ───────────────────────────────────────────────────────

export async function getExistingCounts(orgId: string): Promise<Record<string, number>> {
  const colls = [
    { key: 'clients',    path: COLLECTIONS.clients(orgId) },
    { key: 'projects',   path: COLLECTIONS.projects(orgId) },
    { key: 'objectives', path: COLLECTIONS.objectives(orgId) },
    { key: 'risks',      path: COLLECTIONS.risks(orgId) },
    { key: 'benefits',   path: COLLECTIONS.benefits(orgId) },
    { key: 'decisions',  path: COLLECTIONS.decisions(orgId) },
  ];

  const counts: Record<string, number> = {};
  for (const c of colls) {
    try {
      const snap = await getDocs(
        query(collection(db, c.path), where('isDeleted', '==', false))
      );
      counts[c.key] = snap.size;
    } catch {
      counts[c.key] = 0;
    }
  }
  return counts;
}
