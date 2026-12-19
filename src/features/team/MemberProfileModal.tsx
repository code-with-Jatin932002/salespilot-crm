import { Briefcase, Calendar, Clock, Mail, Phone } from 'lucide-react';
import { Avatar, Badge, DetailList, Modal, RoleBadge, Skeleton } from '@/components/common';
import { useQuery } from '@/hooks/useQuery';
import { reportsApi } from '@/services/crm';
import type { TeamMember } from '@/types';
import { formatCurrency, formatDate, formatPercent, fullName, timeAgo } from '@/utils/format';

export function MemberProfileModal({ member, onClose, showPerformance }: { member: TeamMember | null; onClose: () => void; showPerformance: boolean }) {
  const perf = useQuery(() => reportsApi.team({ userId: member!.id }), [member?.id], { enabled: Boolean(member) && showPerformance });
  const row = perf.data?.find((r) => r.user.id === member?.id);

  return (
    <Modal open={Boolean(member)} onClose={onClose} size="lg" title="Team member profile">
      {member && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <Avatar user={member} size="lg" />
            <div className="min-w-0">
              <p className="text-lg font-semibold text-ink">{fullName(member)}</p>
              <p className="truncate text-sm text-muted">{member.jobTitle ?? 'No job title'}</p>
              <div className="mt-1.5 flex gap-2">
                <RoleBadge role={member.role} />
                <Badge tone={member.status === 'ACTIVE' ? 'green' : 'gray'} dot>
                  {member.status === 'ACTIVE' ? 'Active' : 'Inactive'}
                </Badge>
              </div>
            </div>
          </div>
          <DetailList
            items={[
              { label: 'Email', value: <a className="text-brand-700 hover:underline" href={`mailto:${member.email}`}>{member.email}</a>, icon: <Mail /> },
              { label: 'Phone', value: member.phone ?? '—', icon: <Phone /> },
              { label: 'Job title', value: member.jobTitle ?? '—', icon: <Briefcase /> },
              { label: 'Joined', value: formatDate(member.joinedAt), icon: <Calendar /> },
              { label: 'Last login', value: member.lastLoginAt ? timeAgo(member.lastLoginAt) : 'Never', icon: <Clock /> },
            ]}
          />
          {showPerformance && (
            <div>
              <h4 className="mb-3 text-sm font-semibold text-ink">Performance</h4>
              {perf.loading ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-16" />
                  ))}
                </div>
              ) : perf.error ? (
                <p className="text-[13px] text-rose-600">{perf.error}</p>
              ) : row ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    ['Leads assigned', row.leadsAssigned],
                    ['Leads converted', `${row.leadsConverted} (${formatPercent(row.conversionRate)})`],
                    ['Deals won', row.dealsWon],
                    ['Win rate', formatPercent(row.winRate)],
                    ['Revenue', formatCurrency(row.revenue, 'USD', { compact: true })],
                    ['Open pipeline', `${formatCurrency(row.pipelineValue, 'USD', { compact: true })} · ${row.openDeals}`],
                    ['Tasks completed', row.tasksCompleted],
                    ['Tasks overdue', row.tasksOverdue],
                  ].map(([label, value]) => (
                    <div key={label as string} className="rounded-lg border border-line bg-slate-50/60 px-3 py-2.5">
                      <p className="text-xs text-muted">{label}</p>
                      <p className="mt-0.5 text-[15px] font-semibold text-ink tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[13px] text-muted">No performance data yet.</p>
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
