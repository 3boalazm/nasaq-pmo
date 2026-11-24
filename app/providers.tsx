'use client';

import { AuthProvider } from '@/lib/auth/AuthContext';

/** Every route is part of the PMO app ("/" redirects to /dashboard), so the
 * Firebase auth context wraps the whole tree from the first render. */
export default function AppProviders({ children }: { children: React.ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}
