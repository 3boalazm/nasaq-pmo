/**
 * Admin Service — User Profile Bootstrap & Management
 *
 * bootstrapAdminProfile : Creates the first admin UserProfile (first-run, called from dashboard).
 * bootstrapProfile      : Full-form setup (called from /admin/setup page).
 * generateOrgId         : Deterministic orgId from userId.
 * getOrgUsers           : Lists all users in an org.
 * updateUserRole        : Changes a user's role (org_admin only).
 * toggleUserActive      : Activates / deactivates a user.
 */

import {
  doc, setDoc, getDoc, getDocs,
  updateDoc, deleteDoc, collection, query, where,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '@/lib/firebase/config';
import type { UserProfile, UserRole } from '@/lib/types';

// ─── Org ID generator ────────────────────────────────────────────────────────
// Deterministic: same userId always produces the same orgId.

export function generateOrgId(userId: string): string {
  // Use first 8 chars of userId, lowercase + fixed prefix
  const suffix = userId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toLowerCase();
  return `org-${suffix}`;
}

// ─── Bootstrap (quick dashboard wizard) ──────────────────────────────────────
// Creates the very first UserProfile from the dashboard BootstrapWizard.

export async function bootstrapAdminProfile(
  userId:      string,
  email:       string,
  displayName: string,
  orgId:       string,
  role:        UserRole,
): Promise<void> {
  const ref = doc(db, 'users', userId);
  // Check if document exists: use setDoc (create) vs updateDoc to match Firestore rules precisely
  const existing = await getDoc(ref);
  if (existing.exists() && existing.data()?.orgId) {
    // Profile already complete — just update role/name
    await updateDoc(ref, { displayName, displayNameEn: displayName, orgId, role, updatedAt: serverTimestamp() });
  } else {
    // New document — use setDoc without merge so Firestore "create" rule matches
    await setDoc(ref, {
      id:              userId,
      email,
      displayName,
      displayNameEn:   displayName,
      orgId,
      role,
      locale:          'ar',
      preferredLocale: 'ar',
      isActive:        true,
      createdAt:       serverTimestamp(),
      updatedAt:       serverTimestamp(),
    });
  }
}

// ─── Bootstrap (full setup page) ─────────────────────────────────────────────
// Creates the UserProfile from the /admin/setup form with more fields.

export interface BootstrapInput {
  userId:        string;
  email:         string;
  displayName:   string;
  displayNameEn: string;
  orgId:         string;
  role:          UserRole;
  locale:        'ar' | 'en';
}

export async function bootstrapProfile(input: BootstrapInput): Promise<void> {
  const ref = doc(db, 'users', input.userId);
  const existing = await getDoc(ref);

  if (existing.exists()) {
    const data = existing.data() as UserProfile;
    if (data.orgId) {
      throw new Error(
        'Profile already exists with an orgId. Use updateUserRole to change the role.'
      );
    }
    await updateDoc(ref, {
      displayName:    input.displayName,
      displayNameEn:  input.displayNameEn,
      orgId:          input.orgId,
      role:           input.role,
      locale:         input.locale,
      preferredLocale: input.locale,
      isActive:       true,
      updatedAt:      serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      id:             input.userId,
      email:          input.email,
      displayName:    input.displayName,
      displayNameEn:  input.displayNameEn,
      orgId:          input.orgId,
      role:           input.role,
      locale:         input.locale,
      preferredLocale: input.locale,
      isActive:       true,
      createdAt:      serverTimestamp(),
      updatedAt:      serverTimestamp(),
    });
  }
}

// ─── List org users ───────────────────────────────────────────────────────────

export async function getOrgUsers(orgId: string): Promise<UserProfile[]> {
  const snap = await getDocs(
    query(collection(db, 'users'), where('orgId', '==', orgId))
  );
  return snap.docs.map(d => ({ ...d.data(), id: d.id } as UserProfile));
}

// ─── Update role ──────────────────────────────────────────────────────────────

export async function updateUserRole(userId: string, role: UserRole): Promise<void> {
  await updateDoc(doc(db, 'users', userId), {
    role,
    updatedAt: serverTimestamp(),
  });
}

// ─── Toggle active ────────────────────────────────────────────────────────────

export async function toggleUserActive(userId: string, isActive: boolean): Promise<void> {
  await updateDoc(doc(db, 'users', userId), {
    isActive,
    updatedAt: serverTimestamp(),
  });
}

// ─── OrgMember type ───────────────────────────────────────────────────────────
// Slim member representation used in the admin users page.

export interface OrgMember {
  uid:        string;
  email:      string;
  displayName:string;
  role:       UserRole;
  isActive:   boolean;
  isPending?: boolean;
  createdAt:  Date;
  updatedAt:  Date;
}

function profileToMember(p: UserProfile): OrgMember {
  const toDate = (v: unknown): Date => {
    if (v instanceof Date) return v;
    if (v && typeof v === 'object' && 'toDate' in v) return (v as { toDate: () => Date }).toDate();
    return new Date();
  };
  return {
    uid:         p.id,
    email:       p.email,
    displayName: p.displayName,
    role:        p.role,
    isActive:    p.isActive ?? true,
    isPending:   false,
    createdAt:   toDate(p.createdAt),
    updatedAt:   toDate(p.updatedAt),
  };
}

// ─── Org members list ─────────────────────────────────────────────────────────

export async function getOrgMembers(orgId: string): Promise<OrgMember[]> {
  const users = await getOrgUsers(orgId);
  // Also load pending invitations from members subcollection
  try {
    const pendingSnap = await getDocs(
      query(collection(db, `organizations/${orgId}/members`), where('isPending', '==', true))
    );
    const pending: OrgMember[] = pendingSnap.docs.map(d => {
      const data = d.data();
      const toDate = (v: unknown): Date => {
        if (v instanceof Date) return v;
        if (v && typeof v === 'object' && 'toDate' in v) return (v as { toDate: () => Date }).toDate();
        return new Date();
      };
      return {
        uid:         d.id,
        email:       data.email as string ?? '',
        displayName: data.displayName as string ?? '',
        role:        data.role as UserRole ?? 'team_member',
        isActive:    data.isActive as boolean ?? true,
        isPending:   true,
        createdAt:   toDate(data.createdAt),
        updatedAt:   toDate(data.updatedAt),
      };
    });
    return [...users.map(profileToMember), ...pending];
  } catch {
    return users.map(profileToMember);
  }
}

// ─── Invite user (creates setup token + pending member card) ──────────────────

export async function inviteUser(
  orgId:       string,
  email:       string,
  displayName: string,
  role:        UserRole,
  invitedBy:   string,
): Promise<void> {
  // Create setup token — AuthContext will consume on next login
  await setDoc(doc(db, 'userSetupTokens', email), {
    email, orgId, role, displayName, invitedBy,
    createdAt: serverTimestamp(),
  });
  // Pre-create pending member card so it appears in the list
  await setDoc(doc(db, `organizations/${orgId}/members`, email), {
    uid: email, email, displayName, role,
    isActive: true, isPending: true,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}

// ─── Aliases used by admin/users/page.tsx ─────────────────────────────────────

export async function updateMemberRole(orgId: string, uid: string, role: UserRole): Promise<void> {
  // Update user profile if it exists
  await updateUserRole(uid, role);
  // Also update member card
  try {
    await updateDoc(doc(db, `organizations/${orgId}/members`, uid), {
      role, updatedAt: serverTimestamp(),
    });
  } catch { /* pending member might not have user profile yet */ }
}

export async function toggleMemberStatus(orgId: string, uid: string, isActive: boolean): Promise<void> {
  await toggleUserActive(uid, isActive);
  try {
    await updateDoc(doc(db, `organizations/${orgId}/members`, uid), {
      isActive, updatedAt: serverTimestamp(),
    });
  } catch { /* ok */ }
}

// ─── Revoke pending invitation ────────────────────────────────────────────────

export async function revokeInvitation(orgId: string, email: string): Promise<void> {
  try { await deleteDoc(doc(db, 'userSetupTokens', email)); } catch { /* ok */ }
  try { await deleteDoc(doc(db, `organizations/${orgId}/members`, email)); } catch { /* ok */ }
}
