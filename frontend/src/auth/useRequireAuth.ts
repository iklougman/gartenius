'use client';

// Guards client routes: when Firebase is configured and there's no signed-in
// user, redirect to /login (preserving the intended destination). A no-op when
// Firebase is disabled (dev-token mode), so local dev keeps working.

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from './AuthProvider';

export function useRequireAuth(): { ready: boolean } {
  const { user, loading, enabled } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!enabled || loading) return;
    if (!user) {
      const next = encodeURIComponent(pathname || '/');
      router.replace(`/login?next=${next}`);
    }
  }, [enabled, loading, user, pathname, router]);

  // Ready to render protected content when auth is off, or a user is present.
  return { ready: !enabled || (!loading && !!user) };
}
