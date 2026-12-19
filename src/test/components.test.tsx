import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LeadStatusBadge, Pagination, StageBadge, TaskStatusBadge } from '@/components/common';
import { DataTable, type Column } from '@/components/tables/DataTable';
import { formatCurrency, friendlyDue } from '@/utils/format';

describe('Badges', () => {
  it('renders human labels', () => {
    render(
      <>
        <LeadStatusBadge status="QUALIFIED" />
        <StageBadge stage="NEGOTIATION" />
        <TaskStatusBadge status="PENDING" overdue />
      </>,
    );
    expect(screen.getByText('Qualified')).toBeInTheDocument();
    expect(screen.getByText('Negotiation')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });
});

describe('Pagination', () => {
  it('shows the range and moves between pages', async () => {
    const onPage = vi.fn();
    render(<Pagination page={2} totalPages={5} total={95} limit={20} onPageChange={onPage} />);
    expect(screen.getByText('21')).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
    await userEvent.click(screen.getByLabelText('Next page'));
    expect(onPage).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByLabelText('Previous page'));
    expect(onPage).toHaveBeenCalledWith(1);
  });

  it('renders nothing when there are no results', () => {
    const { container } = render(<Pagination page={1} totalPages={1} total={0} limit={20} onPageChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe('DataTable', () => {
  const rows = [
    { id: '1', name: 'Ada' },
    { id: '2', name: 'Grace' },
  ];
  type Row = { id: string; name: string };
  const columns: Column<Row>[] = [{ key: 'name', header: 'Name', sortKey: 'name', cell: (r) => r.name }];

  it('renders rows, handles clicks and toggles sorting', async () => {
    const onRow = vi.fn();
    const onSort = vi.fn();
    render(
      <DataTable columns={columns} rows={rows} rowKey={(r) => r.id} onRowClick={onRow} sort={{ sortBy: 'name', sortOrder: 'asc' }} onSortChange={onSort} />,
    );
    await userEvent.click(screen.getByText('Grace'));
    expect(onRow).toHaveBeenCalledWith(rows[1]);
    await userEvent.click(screen.getByRole('button', { name: /name/i }));
    expect(onSort).toHaveBeenCalledWith({ sortBy: 'name', sortOrder: 'desc' });
  });

  it('shows empty and error states', async () => {
    const { rerender } = render(<DataTable columns={columns} rows={[]} rowKey={(r) => r.id} />);
    expect(screen.getByText('No results')).toBeInTheDocument();
    const retry = vi.fn();
    rerender(<DataTable columns={columns} rows={undefined} error="Server unavailable" onRetry={retry} rowKey={(r) => r.id} />);
    expect(screen.getByText('Server unavailable')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(retry).toHaveBeenCalled();
  });
});

describe('formatters', () => {
  it('formats currency and due dates', () => {
    expect(formatCurrency(12500)).toBe('$12,500');
    expect(formatCurrency(1500000, 'USD', { compact: true })).toBe('$1.5M');
    expect(formatCurrency(null)).toBe('—');
    expect(friendlyDue(null)).toBe('No due date');
    expect(friendlyDue(new Date().toISOString())).toMatch(/^Today/);
  });
});
