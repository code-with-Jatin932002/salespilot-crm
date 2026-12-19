import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Briefcase, CircleDollarSign, Columns3, List, Plus, Trophy } from 'lucide-react';
import { Avatar, Button, Card, EmptyState, ErrorState, PageHeader, Pagination, SearchInput, StageBadge, StatCard, Tabs } from '@/components/common';
import { FilterSelect } from '@/components/forms/Field';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { AiHealthCell } from '@/components/crm/ai/AiDealHealth';
import { useAuth } from '@/hooks/useAuth';
import { useDebounce } from '@/hooks/useDebounce';
import { useQuery } from '@/hooks/useQuery';
import { useTeamOptions } from '@/hooks/useTeamOptions';
import { errorMessage } from '@/services/api';
import { dealsApi } from '@/services/crm';
import type { Deal, DealStage } from '@/types';
import { DEAL_STAGES, STAGE_LABEL, formatCurrency, formatDate, fullName } from '@/utils/format';
import { DealFormModal } from './DealFormModal';
import { moveDealInBoard } from './dealUtils';
import { KanbanBoard, KanbanSkeleton } from './KanbanBoard';
import { LostReasonModal } from './LostReasonModal';

type View = 'board' | 'list';

export default function DealsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { can, canOn, canBeyondOwn, aiOn } = useAuth();
  const canReadAll = can('deals:read:all');
  const canFilterOwner = canBeyondOwn('deals:read');
  const team = useTeamOptions(canFilterOwner);

  // ?stage=… (from dashboard pipeline tiles) opens the list filtered to that stage.
  const [view, setView] = useState<View>(() => (params.get('view') === 'list' || params.get('stage') ? 'list' : 'board'));
  const [search, setSearch] = useState('');
  const [owner, setOwner] = useState('');
  const debounced = useDebounce(search.trim(), 300);

  // List-only filters
  const [stage, setStage] = useState(() => params.get('stage') ?? '');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ sortBy: string; sortOrder: 'asc' | 'desc' }>({ sortBy: 'createdAt', sortOrder: 'desc' });

  // ?new=1&contactId=… opens the form prefilled (used from the contact page).
  const [formOpen, setFormOpen] = useState(() => params.get('new') === '1');
  const prefillContactId = params.get('contactId');
  const [lostPending, setLostPending] = useState<Deal | null>(null);
  const [moving, setMoving] = useState(false);

  const board = useQuery(() => dealsApi.board({ search: debounced, owner }), [debounced, owner, view], { enabled: view === 'board' });
  const list = useQuery(
    () => dealsApi.list({ search: debounced, owner, stage, status, page, limit: 20, ...sort }),
    [debounced, owner, stage, status, page, sort.sortBy, sort.sortOrder, view],
    { enabled: view === 'list' },
  );

  const stats = useMemo(() => {
    const cols = board.data ?? [];
    const open = cols.filter((c) => c.stage !== 'WON' && c.stage !== 'LOST');
    return {
      pipeline: open.reduce((a, c) => a + c.totalValue, 0),
      openCount: open.reduce((a, c) => a + c.count, 0),
      won: cols.find((c) => c.stage === 'WON')?.totalValue ?? 0,
      wonCount: cols.find((c) => c.stage === 'WON')?.count ?? 0,
      total: cols.reduce((a, c) => a + c.count, 0),
    };
  }, [board.data]);

  const canDrag = (d: Deal) => canOn('deals:update', d.ownerId);

  const commitMove = async (deal: Deal, to: DealStage, lostReason?: string) => {
    const snapshot = board.data;
    board.setData((b) => (b ? moveDealInBoard(b, deal.id, to) : b));
    setMoving(true);
    try {
      const updated = await dealsApi.changeStage(deal.id, to, lostReason);
      board.setData((b) => (b ? moveDealInBoard(b, deal.id, to, { ...deal, ...updated }) : b));
      toast.success(`Moved to ${STAGE_LABEL[to]}`);
    } catch (e) {
      if (snapshot) board.setData(snapshot);
      toast.error(errorMessage(e));
    } finally {
      setMoving(false);
    }
  };

  const onMove = (deal: Deal, to: DealStage) => {
    if (to === 'LOST') setLostPending(deal);
    else void commitMove(deal, to);
  };

  const closeForm = () => {
    setFormOpen(false);
    if (params.has('new') || params.has('contactId')) {
      params.delete('new');
      params.delete('contactId');
      setParams(params, { replace: true });
    }
  };

  const onSaved = (d: Deal) => {
    if (view === 'board') void board.refetch();
    else void list.refetch();
    if (!params.has('new')) navigate(`/deals/${d.id}`);
  };

  const columns: Column<Deal>[] = [
    {
      key: 'title',
      header: 'Deal',
      sortKey: 'title',
      cell: (d) => (
        <div className="min-w-0">
          <p className="truncate font-medium text-ink">{d.title}</p>
          {d.contact && (
            <p className="truncate text-xs text-muted">
              {d.contact.firstName} {d.contact.lastName}
              {d.contact.company && ` · ${d.contact.company}`}
            </p>
          )}
        </div>
      ),
    },
    { key: 'stage', header: 'Stage', sortKey: 'stage', cell: (d) => <StageBadge stage={d.stage} /> },
    {
      key: 'value',
      header: 'Value',
      sortKey: 'value',
      className: 'font-semibold text-ink tabular-nums',
      cell: (d) => formatCurrency(d.value, d.currency),
    },
    {
      key: 'owner',
      header: 'Owner',
      hideOnMobile: true,
      cell: (d) => (
        <span className="flex items-center gap-2">
          <Avatar user={d.owner} size="xs" />
          <span className="truncate">{fullName(d.owner)}</span>
        </span>
      ),
    },
    {
      key: 'close',
      header: 'Expected close',
      sortKey: 'expectedCloseDate',
      hideOnMobile: true,
      cell: (d) => formatDate(d.expectedCloseDate),
    },
    ...(aiOn('DEAL_HEALTH')
      ? [
          {
            key: 'aiHealth',
            header: 'AI Health',
            sortKey: 'aiHealthScore',
            // Keyed by the saved time so a reloaded list shows fresh results.
            cell: (d: Deal) => <AiHealthCell key={`${d.id}:${d.aiHealthAt ?? ''}`} deal={d} canAnalyse={canDrag(d)} />,
          } satisfies Column<Deal>,
        ]
      : []),
    { key: 'created', header: 'Created', sortKey: 'createdAt', hideOnMobile: true, cell: (d) => formatDate(d.createdAt) },
  ];

  const emptyAction = can('deals:create') ? (
    <Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
      New deal
    </Button>
  ) : undefined;

  return (
    <div className="animate-fade-in">
      <PageHeader
        title="Deals"
        description="Track every opportunity through your sales pipeline."
        breadcrumbs={[{ label: 'Home', to: '/' }, { label: 'Deals' }]}
        actions={
          <>
            <Tabs<View>
              value={view}
              onChange={(v) => {
                setView(v);
                setPage(1);
              }}
              tabs={[
                {
                  value: 'board',
                  label: (
                    <span className="flex items-center gap-1.5">
                      <Columns3 className="h-3.5 w-3.5" /> Board
                    </span>
                  ),
                },
                {
                  value: 'list',
                  label: (
                    <span className="flex items-center gap-1.5">
                      <List className="h-3.5 w-3.5" /> List
                    </span>
                  ),
                },
              ]}
            />
            {can('deals:create') && (
              <Button icon={<Plus className="h-4 w-4" />} onClick={() => setFormOpen(true)}>
                New deal
              </Button>
            )}
          </>
        }
      />

      {view === 'board' && (
        <div className="mb-5 grid gap-4 sm:grid-cols-3">
          <StatCard
            label="Open pipeline"
            value={formatCurrency(stats.pipeline, undefined, { compact: true })}
            hint={`${stats.openCount} open deals`}
            icon={<CircleDollarSign className="h-[18px] w-[18px]" />}
            loading={board.loading && !board.data}
          />
          <StatCard
            label="Won value"
            value={formatCurrency(stats.won, undefined, { compact: true })}
            hint={`${stats.wonCount} deals won`}
            accent="green"
            icon={<Trophy className="h-[18px] w-[18px]" />}
            loading={board.loading && !board.data}
          />
          <StatCard
            label="Total deals"
            value={stats.total}
            hint="Across all stages"
            accent="violet"
            icon={<Briefcase className="h-[18px] w-[18px]" />}
            loading={board.loading && !board.data}
          />
        </div>
      )}

      <div className="mb-4 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v);
            setPage(1);
          }}
          placeholder="Search deals or contacts…"
          className="sm:w-72"
        />
        {canFilterOwner && (
          <FilterSelect
            value={owner}
            onChange={(v) => {
              setOwner(v);
              setPage(1);
            }}
            placeholder="All owners"
            options={[{ value: 'me', label: 'My deals' }, ...team.options, ...(canReadAll ? [{ value: 'unassigned', label: 'Unassigned' }] : [])]}
            className="sm:w-44"
          />
        )}
        {view === 'list' && (
          <>
            <FilterSelect
              value={status}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
              placeholder="Any status"
              options={[
                { value: 'open', label: 'Open' },
                { value: 'won', label: 'Won' },
                { value: 'lost', label: 'Lost' },
              ]}
              className="sm:w-36"
            />
            <FilterSelect
              value={stage}
              onChange={(v) => {
                setStage(v);
                setPage(1);
              }}
              placeholder="All stages"
              options={DEAL_STAGES.map((s) => ({ value: s, label: STAGE_LABEL[s] }))}
              className="sm:w-40"
            />
          </>
        )}
        {view === 'board' && moving && <span className="text-xs text-muted sm:ml-auto">Saving…</span>}
        {view === 'list' && list.data && (
          <span className="text-[13px] text-muted sm:ml-auto">
            {list.data.meta.total} deals ·{' '}
            <span className="font-semibold text-ink">{formatCurrency(Number(list.data.meta.totalValue ?? 0), undefined, { compact: true })}</span> total
          </span>
        )}
      </div>

      {view === 'board' ? (
        board.error && !board.data ? (
          <Card>
            <ErrorState message={board.error} onRetry={board.refetch} />
          </Card>
        ) : !board.data ? (
          <KanbanSkeleton />
        ) : stats.total === 0 ? (
          <Card>
            <EmptyState
              icon={<Briefcase className="h-6 w-6" />}
              title={debounced || owner ? 'No deals match your filters' : 'No deals yet'}
              description={debounced || owner ? 'Try a different search or owner.' : 'Create your first deal to start building your pipeline.'}
              action={!debounced && !owner ? emptyAction : undefined}
            />
          </Card>
        ) : (
          <KanbanBoard board={board.data} canDrag={canDrag} onMove={onMove} />
        )
      ) : (
        <Card bodyClassName="p-0">
          <DataTable
            columns={columns}
            rows={list.data?.items}
            rowKey={(d) => d.id}
            loading={list.loading}
            refreshing={list.refreshing}
            error={list.error}
            onRetry={list.refetch}
            onRowClick={(d) => navigate(`/deals/${d.id}`)}
            sort={sort}
            onSortChange={(s) => {
              setSort(s);
              setPage(1);
            }}
            empty={
              <EmptyState
                icon={<Briefcase className="h-6 w-6" />}
                title="No deals found"
                description={debounced || stage || status || owner ? 'Try adjusting your search or filters.' : 'Create your first deal to get started.'}
                action={!debounced && !stage && !status && !owner ? emptyAction : undefined}
              />
            }
            footer={
              list.data && (
                <Pagination
                  page={list.data.meta.page}
                  totalPages={list.data.meta.totalPages}
                  total={list.data.meta.total}
                  limit={list.data.meta.limit}
                  onPageChange={setPage}
                />
              )
            }
          />
        </Card>
      )}

      <DealFormModal open={formOpen} onClose={closeForm} onSaved={onSaved} defaultContactId={prefillContactId} />
      <LostReasonModal
        open={Boolean(lostPending)}
        dealTitle={lostPending?.title}
        loading={moving}
        onCancel={() => setLostPending(null)}
        onConfirm={(reason) => {
          const d = lostPending;
          setLostPending(null);
          if (d) void commitMove(d, 'LOST', reason);
        }}
      />
    </div>
  );
}
