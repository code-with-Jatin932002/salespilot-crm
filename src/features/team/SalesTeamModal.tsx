import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import toast from 'react-hot-toast';
import { z } from 'zod';
import { Button, ErrorState, Modal, Skeleton } from '@/components/common';
import { Field, Input, Select } from '@/components/forms/Field';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage, httpStatus } from '@/services/api';
import { salesTeamsApi, teamApi } from '@/services/crm';
import type { OrgRole, SalesTeam, TeamMember } from '@/types';
import { fullName } from '@/utils/format';

const schema = z.object({
  name: z.string().trim().min(2, 'Team name is required').max(100),
  managerId: z.string(),
  memberIds: z.array(z.string()),
});
type Values = z.infer<typeof schema>;

/** Loads every page so nobody is missing from the list (saving replaces the full member list). */
async function allMembers(role: OrgRole): Promise<TeamMember[]> {
  const first = await teamApi.list({ role, limit: 100 });
  const rest = await Promise.all(Array.from({ length: first.meta.totalPages - 1 }, (_, i) => teamApi.list({ role, limit: 100, page: i + 2 })));
  return [first, ...rest].flatMap((p) => p.items);
}

/** Create or edit a sales team. Mount it only while open. */
export function SalesTeamModal({ team, onClose, onSaved }: { team: SalesTeam | null; onClose: () => void; onSaved: () => void }) {
  const people = useQuery(() => Promise.all([allMembers('SALES_MANAGER'), allMembers('SALES_EXECUTIVE')]), []);

  return people.data ? (
    <TeamForm team={team} managers={people.data[0]} executives={people.data[1]} onClose={onClose} onSaved={onSaved} />
  ) : (
    <Modal open onClose={onClose} title={team ? 'Edit team' : 'Create team'}>
      {people.error ? <ErrorState message={people.error} onRetry={people.refetch} /> : <Skeleton className="h-48 w-full" />}
    </Modal>
  );
}

function TeamForm({
  team,
  managers,
  executives,
  onClose,
  onSaved,
}: {
  team: SalesTeam | null;
  managers: TeamMember[];
  executives: TeamMember[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: team?.name ?? '', managerId: team?.manager?.id ?? '', memberIds: team?.members.map((m) => m.id) ?? [] },
  });
  const managerOptions = managers.filter((m) => m.status === 'ACTIVE' || m.id === team?.manager?.id);
  const memberOptions = executives.filter((m) => m.status === 'ACTIVE' || m.team?.id === team?.id);

  const onSubmit = async (v: Values) => {
    const body = { name: v.name, managerId: v.managerId || null, memberIds: v.memberIds };
    try {
      await (team ? salesTeamsApi.update(team.id, body) : salesTeamsApi.create(body));
      toast.success(team ? 'Team updated' : `${v.name} created`);
      onSaved();
      onClose();
    } catch (e) {
      if (httpStatus(e) === 409) setError('name', { message: errorMessage(e) });
      else toast.error(errorMessage(e));
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      busy={isSubmitting}
      title={team ? 'Edit team' : 'Create team'}
      description="The manager can see and work on the records of every member."
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="sales-team" loading={isSubmitting}>
            {team ? 'Save changes' : 'Create team'}
          </Button>
        </>
      }
    >
      <form id="sales-team" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input label="Team name" required placeholder="e.g. North region" error={errors.name?.message} {...register('name')} />
        <Select
          label="Sales manager"
          placeholder="No manager"
          options={managerOptions.map((m) => ({ value: m.id, label: fullName(m) }))}
          hint={managerOptions.length ? undefined : 'No sales managers yet. Add a member with the Sales Manager role first.'}
          {...register('managerId')}
        />
        <Field label="Sales executives" hint="A sales executive belongs to one team. Selecting someone from another team moves them here.">
          {memberOptions.length ? (
            <div className="scrollbar-thin max-h-60 divide-y divide-line overflow-y-auto rounded-lg border border-line-strong">
              {memberOptions.map((m) => (
                <label key={m.id} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-sm text-ink hover:bg-slate-50">
                  <input type="checkbox" value={m.id} className="h-4 w-4 rounded border-line-strong text-brand-600 focus:ring-brand-500" {...register('memberIds')} />
                  <span className="min-w-0 flex-1 truncate">{fullName(m)}</span>
                  {m.team && m.team.id !== team?.id && <span className="text-xs text-muted">in {m.team.name}</span>}
                </label>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted">No sales executives yet.</p>
          )}
        </Field>
      </form>
    </Modal>
  );
}
