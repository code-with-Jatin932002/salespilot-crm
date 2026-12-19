import { useAppSelector } from '@/store';
import type { AiFeature } from '@/types';

/** Current session + permission helpers. Permissions mirror backend/src/config/permissions.ts. */
export function useAuth() {
  const { session, status } = useAppSelector((s) => s.auth);
  const perms = new Set(session?.permissions ?? []);
  const can = (...p: string[]) => p.some((x) => perms.has(x));
  const userId = session?.user.id;
  return {
    status,
    session,
    user: session?.user ?? null,
    organization: session?.organization ?? null,
    role: session?.role ?? null,
    isSuperAdmin: session?.isSuperAdmin ?? false,
    isAdmin: session?.role === 'ORG_ADMIN',
    can,
    /** Holds the permission for more than their own records (whole organization or managed teams). */
    canBeyondOwn: (base: string) => can(`${base}:all`, `${base}:team`),
    /** The organization has turned this AI feature on and the user may use AI. */
    aiOn: (feature: AiFeature) => {
      const ai = session?.organization?.settings?.ai;
      return Boolean(ai?.enabled && ai.features?.[feature] && perms.has('ai:use'));
    },
    /** May act on a record belonging to any of these users, e.g. canOn('leads:update', lead.assignedToId). */
    canOn: (base: string, ...owners: (string | null | undefined)[]) =>
      can(`${base}:all`) ||
      (can(`${base}:team`) && owners.some((o) => o && session?.teamUserIds?.includes(o))) ||
      (can(`${base}:own`) && owners.some((o) => o && o === userId)),
  };
}
