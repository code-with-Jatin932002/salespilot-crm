import { useState } from 'react';
import toast from 'react-hot-toast';
import { Eye, MailPlus, MoreHorizontal, Shield, ShieldCheck, UserCheck, UserPlus, UserRound, Users, UsersRound, UserX } from 'lucide-react';
import { Avatar, Badge, Button, ConfirmDialog, Dropdown, EmptyState, PageHeader, Pagination, RoleBadge, SearchInput, StatCard, Tabs, type MenuItem } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { errorMessage } from '@/services/api';
import { invitationsApi, salesTeamsApi, teamApi } from '@/services/crm';
import type { OrgRole, TeamMember } from '@/types';
import { ORG_ROLES, ROLE_DESCRIPTION, ROLE_LABEL, formatDate, fullName, timeAgo } from '@/utils/format';
import { CreateMemberModal } from './CreateMemberModal';
import { InvitationsPanel } from './InvitationsPanel';
import { InviteModal } from './InviteModal';
import { MemberProfileModal } from './MemberProfileModal';
import { SalesTeamsPanel } from './SalesTeamsPanel';

type PendingAction = { kind: 'role'; member: TeamMember; role: OrgRole } | { kind: 'status'; member: TeamMember; status: 'ACTIVE' | 'INACTIVE' };

export default function TeamPage() {
  const { can, canOn, canBeyondOwn, user } = useAuth();
  const canManage = can('team:manage');
  const canInvite = can('invitations:manage');
  const canSeeTeams = canBeyondOwn('sales-teams:read');

  const [tab, setTab] = useState<'members' | 'teams' | 'invitations'>('members');
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [inviteStatus, setInviteStatus] = useState('PENDING');
  const debounced = useDebounce(search.trim());

  const members = useQuery(() => teamApi.list({ page, limit: 10, search: debounced, role, status }), [page, debounced, role, status]);
  const stats = useQuery(
    () =>
      Promise.all([
        teamApi.list({ limit: 1 }),
        teamApi.list({ limit: 1, role: 'ORG_ADMIN', status: 'ACTIVE' }),
        teamApi.list({ limit: 1, role: 'SALES_MANAGER', status: 'ACTIVE' }),
        teamApi.list({ limit: 1, role: 'SALES_EXECUTIVE', status: 'ACTIVE' }),
        teamApi.list({ limit: 1, role: 'VIEWER', status: 'ACTIVE' }),
        canInvite ? invitationsApi.list('PENDING') : Promise.resolve([]),
      ]).then(([all, admins, managers, execs, viewers, pending]) => ({
        total: all.meta.total,
        admins: admins.meta.total,
        managers: managers.meta.total,
        execs: execs.meta.total,
        viewers: viewers.meta.total,
        pending: pending.filter((i) => !i.isExpired).length,
      })),
    [canInvite],
  );
  const teams = useQuery(() => salesTeamsApi.list(), [], { enabled: canSeeTeams });
  const invitations = useQuery(() => invitationsApi.list(inviteStatus || undefined), [inviteStatus], { enabled: canInvite });

  const [creating, setCreating] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [resend, setResend] = useState<{ email: string; role: OrgRole } | null>(null);
  const [profile, setProfile] = useState<TeamMember | null>(null);
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [busy, setBusy] = useState(false);

  const refreshAll = () => {
    void members.refetch();
    void stats.refetch();
    if (canSeeTeams) void teams.refetch();
    if (canInvite) void invitations.refetch();
  };

  const applyAction = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.kind === 'role') {
        await teamApi.changeRole(pending.member.id, pending.role);
        toast.success(`${fullName(pending.member)} is now ${ROLE_LABEL[pending.role]}`);
      } else {
        await teamApi.changeStatus(pending.member.id, pending.status);
        toast.success(`${fullName(pending.member)} ${pending.status === 'ACTIVE' ? 'reactivated' : 'deactivated'}`);
      }
      setPending(null);
      refreshAll();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const rowActions = (m: TeamMember): MenuItem[] => {
    const self = m.id === user?.id;
    const items: MenuItem[] = [{ label: 'View profile', icon: <UserRound />, onClick: () => setProfile(m) }];
    if (canManage) {
      ORG_ROLES.filter((r) => r !== m.role).forEach((r) =>
        items.push({
          label: `Make ${ROLE_LABEL[r]}`,
          icon: r === 'ORG_ADMIN' ? <ShieldCheck /> : <Shield />,
          disabled: self,
          onClick: () => setPending({ kind: 'role', member: m, role: r }),
        }),
      );
      items.push(
        m.status === 'ACTIVE'
          ? { label: 'Deactivate', icon: <UserX />, danger: true, disabled: self, onClick: () => setPending({ kind: 'status', member: m, status: 'INACTIVE' }) }
          : { label: 'Reactivate', icon: <UserCheck />, disabled: self, onClick: () => setPending({ kind: 'status', member: m, status: 'ACTIVE' }) },
      );
    }
    return items;
  };

  const columns: Column<TeamMember>[] = [
    {
      key: 'name',
      header: 'Member',
      cell: (m) => (
        <div className="flex items-center gap-3">
          <Avatar user={m} size="sm" />
          <div className="min-w-0">
            <p className="truncate font-medium text-ink">
              {fullName(m)}
              {m.id === user?.id && <span className="ml-1.5 text-xs font-normal text-muted">(you)</span>}
            </p>
            <p className="truncate text-xs text-muted">{m.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'role', header: 'Role', cell: (m) => <RoleBadge role={m.role} /> },
    {
      key: 'status',
      header: 'Status',
      cell: (m) => (
        <Badge tone={m.status === 'ACTIVE' ? 'green' : 'gray'} dot>
          {m.status === 'ACTIVE' ? 'Active' : 'Inactive'}
        </Badge>
      ),
    },
    { key: 'team', header: 'Sales team', cell: (m) => m.team?.name ?? <span className="text-subtle">—</span>, hideOnMobile: true },
    { key: 'title', header: 'Job title', cell: (m) => m.jobTitle ?? <span className="text-subtle">—</span>, hideOnMobile: true },
    { key: 'login', header: 'Last login', cell: (m) => (m.lastLoginAt ? timeAgo(m.lastLoginAt) : <span className="text-subtle">Never</span>), hideOnMobile: true },
    { key: 'joined', header: 'Joined', cell: (m) => formatDate(m.joinedAt), hideOnMobile: true },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      cell: (m) => (
        <Dropdown
          trigger={
            <button className="rounded-md p-1.5 text-subtle hover:bg-slate-100 hover:text-ink" aria-label={`Actions for ${fullName(m)}`}>
              <MoreHorizontal className="h-4 w-4" />
            </button>
          }
          items={rowActions(m)}
        />
      ),
    },
  ];

  const s = stats.data;
  return (
    <div className="animate-fade-in space-y-6">
      <PageHeader
        title="Team Management"
        description={canManage ? 'Add members, build sales teams, manage roles and keep access under control.' : 'People in your organization.'}
        breadcrumbs={[{ label: 'Organization' }, { label: 'Team' }]}
        actions={
          <>
            {canInvite && (
              <Button variant="secondary" icon={<MailPlus className="h-4 w-4" />} onClick={() => setInviteOpen(true)}>
                Invite by link
              </Button>
            )}
            {canManage && (
              <Button icon={<UserPlus className="h-4 w-4" />} onClick={() => setCreating(true)}>
                Add member
              </Button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Total members" value={s?.total ?? '—'} loading={stats.loading} icon={<Users className="h-5 w-5" />} />
        <StatCard label="Admins" value={s?.admins ?? '—'} loading={stats.loading} accent="violet" icon={<ShieldCheck className="h-5 w-5" />} />
        <StatCard label="Sales managers" value={s?.managers ?? '—'} loading={stats.loading} accent="blue" icon={<UsersRound className="h-5 w-5" />} />
        <StatCard label="Sales executives" value={s?.execs ?? '—'} loading={stats.loading} accent="green" icon={<UserRound className="h-5 w-5" />} />
        <StatCard label="Viewers" value={s?.viewers ?? '—'} loading={stats.loading} accent="cyan" icon={<Eye className="h-5 w-5" />} />
        <StatCard
          label="Pending invites"
          value={canInvite ? (s?.pending ?? '—') : '—'}
          loading={stats.loading}
          accent="amber"
          icon={<MailPlus className="h-5 w-5" />}
          hint={!canInvite ? 'Admins only' : undefined}
        />
      </div>

      {canSeeTeams && (
        <Tabs
          value={tab}
          onChange={setTab}
          className="w-fit"
          tabs={[
            { value: 'members', label: 'Members', count: s?.total },
            { value: 'teams', label: 'Sales teams', count: teams.data?.length },
            ...(canInvite ? [{ value: 'invitations' as const, label: 'Invitations', count: s?.pending }] : []),
          ]}
        />
      )}

      {tab === 'teams' && canSeeTeams ? (
        <SalesTeamsPanel query={teams} canManage={canManage} onChanged={refreshAll} />
      ) : tab === 'members' || !canInvite ? (
        <div className="card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-line px-5 py-3 sm:flex-row sm:items-center">
            <SearchInput
              className="sm:w-72"
              value={search}
              onChange={(v) => {
                setSearch(v);
                setPage(1);
              }}
              placeholder="Search by name or email…"
            />
            <div className="flex gap-2 sm:ml-auto">
              <FilterSelect
                className="w-40"
                value={role}
                onChange={(v) => {
                  setRole(v);
                  setPage(1);
                }}
                placeholder="All roles"
                options={ORG_ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
              />
              <FilterSelect
                className="w-36"
                value={status}
                onChange={(v) => {
                  setStatus(v);
                  setPage(1);
                }}
                placeholder="All statuses"
                options={[
                  { value: 'ACTIVE', label: 'Active' },
                  { value: 'INACTIVE', label: 'Inactive' },
                ]}
              />
            </div>
          </div>
          <DataTable
            columns={columns}
            rows={members.data?.items}
            rowKey={(m) => m.id}
            loading={members.loading}
            refreshing={members.refreshing}
            error={members.error}
            onRetry={members.refetch}
            onRowClick={setProfile}
            empty={<EmptyState icon={<Users className="h-6 w-6" />} title="No team members found" description="Try a different search or filter." />}
            footer={
              members.data && (
                <Pagination
                  page={members.data.meta.page}
                  totalPages={members.data.meta.totalPages}
                  total={members.data.meta.total}
                  limit={members.data.meta.limit}
                  onPageChange={setPage}
                />
              )
            }
          />
        </div>
      ) : (
        <InvitationsPanel query={invitations} status={inviteStatus} onStatusChange={setInviteStatus} canManage={canInvite} onResend={setResend} />
      )}

      <CreateMemberModal open={creating} onClose={() => setCreating(false)} onCreated={refreshAll} />
      <InviteModal
        open={inviteOpen || Boolean(resend)}
        initial={resend}
        onClose={() => {
          setInviteOpen(false);
          setResend(null);
        }}
        onInvited={refreshAll}
      />
      <MemberProfileModal member={profile} onClose={() => setProfile(null)} showPerformance={canOn('reports:read', profile?.id)} />
      <ConfirmDialog
        open={Boolean(pending)}
        onClose={() => setPending(null)}
        onConfirm={applyAction}
        loading={busy}
        tone={pending?.kind === 'status' && pending.status === 'INACTIVE' ? 'danger' : 'primary'}
        title={
          pending?.kind === 'role'
            ? `Change role to ${ROLE_LABEL[pending.role]}?`
            : pending?.status === 'INACTIVE'
              ? 'Deactivate member?'
              : 'Reactivate member?'
        }
        confirmLabel={pending?.kind === 'role' ? 'Change role' : pending?.status === 'INACTIVE' ? 'Deactivate' : 'Reactivate'}
        message={
          pending &&
          (pending.kind === 'role' ? (
            <>
              <strong>{fullName(pending.member)}</strong> will become {pending.role === 'ORG_ADMIN' ? 'an' : 'a'} {ROLE_LABEL[pending.role]}:{' '}
              {ROLE_DESCRIPTION[pending.role]} This applies immediately.
              {(pending.member.team || pending.member.role === 'SALES_MANAGER') && ' They will be removed from their current sales teams.'}
              {pending.role === 'VIEWER' && ' Records assigned to them stay assigned; reassign any open work.'}
            </>
          ) : pending.status === 'INACTIVE' ? (
            <>
              <strong>{fullName(pending.member)}</strong> will be signed out immediately and won't be able to access this organization until
              reactivated. Their records are kept.
            </>
          ) : (
            <>
              <strong>{fullName(pending.member)}</strong> will regain access to this organization.
            </>
          ))
        }
      />
    </div>
  );
}
