import type { SourceStat } from '@/types';
import { sourceLabel } from '@/utils/format';

export const sourceDonutData = (sources: SourceStat[]) =>
  [...sources].sort((a, b) => b.count - a.count).map((s) => ({ label: sourceLabel(s.source), value: s.count }));
