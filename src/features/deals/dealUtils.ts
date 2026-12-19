import type { BoardColumn, Deal, DealStage } from '@/types';

export const OPEN_STAGES: DealStage[] = ['NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'NEGOTIATION'];
export const isClosedStage = (s: DealStage) => s === 'WON' || s === 'LOST';

/** Moves a card between columns and recomputes the column totals (for optimistic updates). */
export function moveDealInBoard(board: BoardColumn[], dealId: string, to: DealStage, replacement?: Deal): BoardColumn[] {
  let moving: Deal | undefined;
  for (const col of board) {
    const found = col.deals.find((d) => d.id === dealId);
    if (found) moving = found;
  }
  if (!moving) return board;
  const next: Deal = replacement ?? { ...moving, stage: to };
  return board.map((col) => {
    let deals = col.deals.filter((d) => d.id !== dealId);
    if (col.stage === to) deals = [next, ...deals];
    const changed = deals.length !== col.deals.length || col.stage === to;
    if (!changed) return col;
    const removed = col.stage === moving!.stage && col.stage !== to;
    const added = col.stage === to && moving!.stage !== to;
    return {
      ...col,
      deals,
      count: col.count + (added ? 1 : 0) - (removed ? 1 : 0),
      totalValue: col.totalValue + (added ? (next.baseValue ?? 0) : 0) - (removed ? (moving!.baseValue ?? 0) : 0),
    };
  });
}
