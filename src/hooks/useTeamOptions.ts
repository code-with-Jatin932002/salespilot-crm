import { teamApi } from '@/services/crm';
import type { UserBrief } from '@/types';
import { fullName } from '@/utils/format';
import { useAuth } from './useAuth';
import { useQuery } from './useQuery';

/**
 * Active members as select options, limited by the backend to people relevant
 * for the caller: `filter` = whose records they can see, `assign` = whom they
 * can assign to. Pass the record's `current` assignee so the select keeps
 * showing them even when they can no longer be picked.
 */
export function useTeamOptions(enabled = true, purpose: 'filter' | 'assign' = 'filter', current?: UserBrief | null) {
  const { session } = useAuth();
  const q = useQuery(() => teamApi.list({ limit: 100, status: 'ACTIVE', for: purpose }), [purpose], { enabled });
  const people: Pick<UserBrief, 'id' | 'firstName' | 'lastName'>[] = q.data?.items ?? [];
  const all = q.data && current && !people.some((m) => m.id === current.id) ? [current, ...people] : people;
  return {
    ...q,
    options: all.map((m) => ({ value: m.id, label: fullName(m) })),
    /** Sales managers can't leave records unassigned, so their selects don't offer it. */
    emptyLabel: q.loading ? 'Loading team…' : session?.teamUserIds ? 'Select a team member' : 'Unassigned',
  };
}
