import type { ReactNode } from 'react';
import { Inbox, AlertTriangle } from 'lucide-react';
import { cn } from './cn';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';

export type Column<Row> = {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  // Right-aligned with tabular figures (counts, dates, IDs).
  numeric?: boolean;
  // Shown as the card title on phones instead of a label/value row.
  primary?: boolean;
};

type DataTableProps<Row> = {
  caption: string;
  columns: Column<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  loading?: boolean;
  error?: string;
  onRetry?: ReactNode;
  emptyTitle?: string;
  emptyBody?: string;
};

// A table from 640px up; stacked cards below it, so phones never
// scroll sideways. Both layouts come from the same columns.
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  loading = false,
  error,
  onRetry,
  emptyTitle = 'Nothing here yet',
  emptyBody,
}: DataTableProps<Row>) {
  if (loading) {
    return (
      <div aria-busy="true" aria-label={`Loading ${caption}`}>
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="mb-3 h-14 w-full" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <EmptyState
        kind="error"
        icon={AlertTriangle}
        title={error}
        action={onRetry}
      />
    );
  }
  if (rows.length === 0) {
    return <EmptyState icon={Inbox} title={emptyTitle} body={emptyBody} />;
  }

  const primary = columns.find((c) => c.primary) ?? columns[0];
  const rest = columns.filter((c) => c !== primary);

  return (
    <>
      <ul
        aria-label={caption}
        className="flex flex-col divide-y divide-line sm:hidden"
      >
        {rows.map((row) => (
          <li key={rowKey(row)} className="py-4 first:pt-0 last:pb-0">
            <div className="font-ui text-base font-semibold text-ink">
              {primary.cell(row)}
            </div>
            <dl className="mt-2 flex flex-col gap-1.5">
              {rest.map((c) => (
                <div
                  key={c.key}
                  className="flex items-center justify-between gap-4"
                >
                  <dt className="font-ui text-sm text-ink-muted">
                    {c.header}
                  </dt>
                  <dd
                    className={cn(
                      'text-right font-ui text-sm text-ink',
                      c.numeric && 'tabular-nums',
                    )}
                  >
                    {c.cell(row)}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>

      <div className="hidden overflow-x-auto sm:block">
        <table className="w-full border-collapse font-ui text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-line">
              {columns.map((c) => (
                <th
                  key={c.key}
                  scope="col"
                  className={cn(
                    'sticky top-0 bg-surface px-4 py-3 font-medium',
                    'text-xs tracking-wide text-ink-muted uppercase',
                    c.numeric ? 'text-right' : 'text-left',
                  )}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-line">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      'px-4 py-3 text-ink',
                      c.numeric && 'text-right tabular-nums',
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
