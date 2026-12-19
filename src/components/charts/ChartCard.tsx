import type { ReactNode } from 'react';
import { BarChart3 } from 'lucide-react';
import { Card } from '../common';
import { EmptyState, ErrorState, Skeleton } from '../common/States';

/** Card wrapper giving every chart consistent loading / empty / error states. */
export function ChartCard({
  title,
  subtitle,
  action,
  loading,
  error,
  onRetry,
  isEmpty,
  height = 280,
  children,
  className,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  isEmpty?: boolean;
  height?: number;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card title={title} subtitle={subtitle} action={action} className={className}>
      <div style={{ height }} className="w-full">
        {loading ? (
          <Skeleton className="h-full w-full rounded-lg" />
        ) : error ? (
          <ErrorState message={error} onRetry={onRetry} className="py-6" />
        ) : isEmpty ? (
          <EmptyState icon={<BarChart3 className="h-6 w-6" />} title="No data yet" description="Data will appear here as your team works." className="py-6" />
        ) : (
          children
        )}
      </div>
    </Card>
  );
}
