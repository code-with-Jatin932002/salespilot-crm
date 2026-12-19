import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { CalendarDays, Lock } from 'lucide-react';
import { Avatar } from '@/components/common';
import type { BoardColumn, Deal, DealStage } from '@/types';
import { cn } from '@/utils/cn';
import { STAGE_COLOR, STAGE_LABEL, formatCurrency, formatDate } from '@/utils/format';

function DealCard({ deal, dragging, overlay }: { deal: Deal; dragging?: boolean; overlay?: boolean }) {
  const overdueClose =
    deal.expectedCloseDate && deal.stage !== 'WON' && deal.stage !== 'LOST' && new Date(deal.expectedCloseDate) < new Date(new Date().toDateString());
  return (
    <div
      className={cn(
        'rounded-xl border border-line bg-white p-3.5 shadow-[var(--shadow-card)] transition',
        dragging && 'opacity-40',
        overlay && 'rotate-[1.5deg] cursor-grabbing shadow-[var(--shadow-pop)] ring-2 ring-brand-200',
      )}
    >
      <p className="line-clamp-2 text-[13px] leading-snug font-semibold text-ink">{deal.title}</p>
      {deal.contact && (
        <p className="mt-1 truncate text-xs text-muted">
          {deal.contact.firstName} {deal.contact.lastName}
          {deal.contact.company && ` · ${deal.contact.company}`}
        </p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="text-sm font-semibold text-ink tabular-nums">{formatCurrency(deal.value, deal.currency)}</span>
        <Avatar user={deal.owner} size="xs" />
      </div>
      {deal.expectedCloseDate && (
        <p className={cn('mt-2 flex items-center gap-1 text-[11px]', overdueClose ? 'font-medium text-rose-600' : 'text-subtle')}>
          <CalendarDays className="h-3 w-3" />
          {deal.stage === 'WON' || deal.stage === 'LOST' ? 'Closed ' : 'Close '}
          {formatDate(deal.closedAt ?? deal.expectedCloseDate, 'MMM d')}
        </p>
      )}
    </div>
  );
}

function DraggableCard({ deal, canDrag }: { deal: Deal; canDrag: boolean }) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: deal.id, data: { deal }, disabled: !canDrag });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      role="button"
      aria-label={`${deal.title}, ${STAGE_LABEL[deal.stage]}. ${canDrag ? 'Press space to move between stages, enter to open.' : ''}`}
      onClick={() => navigate(`/deals/${deal.id}`)}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
        if (e.key === 'Enter' && !isDragging) navigate(`/deals/${deal.id}`);
      }}
      className={cn('relative cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-brand-500', canDrag && 'active:cursor-grabbing')}
    >
      {!canDrag && <Lock className="absolute top-3 right-3 h-3 w-3 text-subtle" aria-label="Read only" />}
      <DealCard deal={deal} dragging={isDragging} />
    </div>
  );
}

function Column({ column, canDrag }: { column: BoardColumn; canDrag: (d: Deal) => boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: column.stage });
  return (
    <section
      aria-label={`${STAGE_LABEL[column.stage]} column`}
      className="flex w-[280px] shrink-0 flex-col rounded-2xl border border-line bg-slate-50/80 lg:w-auto lg:min-w-[240px] lg:flex-1"
    >
      <header className="flex items-center justify-between gap-2 px-3.5 pt-3.5 pb-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: STAGE_COLOR[column.stage] }} />
          <h3 className="truncate text-[13px] font-semibold text-ink">{STAGE_LABEL[column.stage]}</h3>
          <span className="rounded-full bg-white px-1.5 text-[11px] font-medium text-muted ring-1 ring-line">{column.count}</span>
        </div>
        <span className="text-xs font-medium text-muted tabular-nums">{formatCurrency(column.totalValue, undefined, { compact: true })}</span>
      </header>
      <div className="mx-3.5 mb-2 h-0.5 rounded-full" style={{ backgroundColor: STAGE_COLOR[column.stage], opacity: 0.35 }} />
      <div
        ref={setNodeRef}
        className={cn(
          'scrollbar-thin flex min-h-[160px] flex-1 flex-col gap-2.5 overflow-y-auto rounded-b-2xl p-2.5 pt-1 transition-colors lg:max-h-[calc(100vh-300px)]',
          isOver && 'bg-brand-50/70 ring-2 ring-brand-200 ring-inset',
        )}
      >
        {column.deals.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-line-strong px-3 py-6 text-center text-xs text-subtle">
            Drop deals here
          </div>
        ) : (
          column.deals.map((d) => <DraggableCard key={d.id} deal={d} canDrag={canDrag(d)} />)
        )}
      </div>
    </section>
  );
}

export function KanbanBoard({
  board,
  canDrag,
  onMove,
}: {
  board: BoardColumn[];
  canDrag: (d: Deal) => boolean;
  onMove: (deal: Deal, to: DealStage) => void;
}) {
  const [active, setActive] = useState<Deal | null>(null);
  const sensors = useSensors(
    // Small activation distance so a simple click still opens the deal.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    // Space picks up / drops a card; Enter is kept for opening the deal.
    useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] } }),
  );

  const onDragStart = (e: DragStartEvent) => setActive((e.active.data.current as { deal: Deal }).deal);
  const onDragEnd = (e: DragEndEvent) => {
    setActive(null);
    const deal = (e.active.data.current as { deal: Deal } | undefined)?.deal;
    const to = e.over?.id as DealStage | undefined;
    if (deal && to && to !== deal.stage) onMove(deal, to);
  };

  return (
    <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd} onDragCancel={() => setActive(null)}>
      <div className="scrollbar-thin -mx-4 flex gap-3 overflow-x-auto px-4 pb-3 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0">
        {board.map((col) => (
          <Column key={col.stage} column={col} canDrag={canDrag} />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>{active ? <DealCard deal={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}

export function KanbanSkeleton() {
  return (
    <div className="flex gap-3 overflow-hidden">
      {Array.from({ length: 5 }).map((_, i) => (
        <div key={i} className="w-[280px] shrink-0 space-y-2.5 rounded-2xl border border-line bg-slate-50/80 p-3 lg:flex-1">
          <div className="h-4 w-24 animate-pulse rounded bg-slate-200" />
          {Array.from({ length: 3 - (i % 2) }).map((__, j) => (
            <div key={j} className="h-24 animate-pulse rounded-xl bg-white ring-1 ring-line" />
          ))}
        </div>
      ))}
    </div>
  );
}
