import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BentoGrid,
  BentoTile,
  Button,
  DataTable,
  DateField,
  Field,
  Progress,
  StatusPill,
  itemStatusTone,
  todayIso,
  type Column,
} from '@/components/ui';
import type { ItemStatus } from '@/lib/contracts/credentials';

const html = (el: Parameters<typeof renderToStaticMarkup>[0]) =>
  renderToStaticMarkup(el);

describe('Button', () => {
  it('is thumb-sized and defaults to type="button"', () => {
    const out = html(h(Button, null, 'Save'));
    expect(out).toContain('min-h-12');
    expect(out).toContain('type="button"');
  });

  it('is disabled and busy while loading', () => {
    const out = html(h(Button, { loading: true }, 'Save'));
    expect(out).toContain('disabled=""');
    expect(out).toContain('aria-busy="true"');
  });
});

describe('Field', () => {
  it('links label, hint and error to the input', () => {
    const out = html(
      h(Field, {
        id: 'prc',
        label: 'PRC licence number',
        hint: '7 digits',
        error: 'Enter 7 digits',
      }),
    );
    expect(out).toContain('for="prc"');
    expect(out).toContain('aria-invalid="true"');
    expect(out).toContain('aria-describedby="prc-hint prc-error"');
    expect(out).toContain('role="alert"');
  });

  it('omits aria-invalid when valid', () => {
    const out = html(h(Field, { id: 'a', label: 'A' }));
    expect(out).not.toContain('aria-invalid');
    expect(out).not.toContain('aria-describedby');
  });
});

describe('StatusPill', () => {
  it('always pairs the colour with an icon and a word', () => {
    const out = html(h(StatusPill, { tone: 'ok', label: 'Verified' }));
    expect(out).toContain('<svg');
    expect(out).toContain('Verified');
  });
});

describe('itemStatusTone', () => {
  it('never shows a failed upload or scan as bad', () => {
    const fixable: ItemStatus[] = ['upload_failed', 'file_not_accepted'];
    for (const s of fixable) expect(itemStatusTone(s)).toBe('warn');
  });

  it('shows reviewer rejection as bad and verified as ok', () => {
    expect(itemStatusTone('rejected')).toBe('bad');
    expect(itemStatusTone('verified')).toBe('ok');
  });
});

type Row = { id: string; name: string; docs: number };
const columns: Column<Row>[] = [
  { key: 'name', header: 'Name', cell: (r) => r.name, primary: true },
  { key: 'docs', header: 'Documents', cell: (r) => r.docs, numeric: true },
];
const table = (extra: object) =>
  html(
    h(DataTable<Row>, {
      caption: 'Applicants',
      columns,
      rows: [],
      rowKey: (r) => r.id,
      ...extra,
    }),
  );

describe('DataTable', () => {
  it('renders phone cards and a desktop table from one set of columns', () => {
    const out = table({ rows: [{ id: '1', name: 'Test Nurse', docs: 4 }] });
    expect(out).toContain('sm:hidden');
    expect(out).toContain('<table');
    expect(out).toContain('tabular-nums');
    expect(out.match(/Test Nurse/g)).toHaveLength(2);
  });

  it('shows loading, error and empty states', () => {
    expect(table({ loading: true })).toContain('aria-busy="true"');
    expect(table({ error: 'Could not load' })).toContain('role="alert"');
    expect(table({ emptyTitle: 'Queue is clear' })).toContain(
      'Queue is clear',
    );
  });
});

describe('DateField', () => {
  it('uses the native date picker', () => {
    const out = html(h(DateField, { id: 'exp', label: 'Expiry date' }));
    expect(out).toContain('type="date"');
  });

  it('formats today as YYYY-MM-DD for min', () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });
});

describe('Button link variant', () => {
  it('keeps a 44px tap area without side padding', () => {
    const out = html(h(Button, { variant: 'link' }, 'Upload again'));
    expect(out).toContain('min-h-11');
    expect(out).not.toContain('px-5');
  });
});

describe('Bento', () => {
  it('is one column on phones and spans only from sm/lg up', () => {
    const out = html(
      h(
        BentoGrid,
        null,
        h(BentoTile, { cols: 2, rows: 2, children: 'Next step' }),
      ),
    );
    expect(out).toContain('grid-cols-1');
    expect(out).toContain('lg:grid-cols-4');
    expect(out).toContain('lg:col-span-2');
    expect(out).toContain('lg:row-span-2');
  });
});

describe('Progress', () => {
  it('exposes value and max to assistive tech', () => {
    const out = html(h(Progress, { value: 4, max: 7, label: 'Docs' }));
    expect(out).toContain('role="progressbar"');
    expect(out).toContain('aria-valuenow="4"');
    expect(out).toContain('width:57%');
  });
});
