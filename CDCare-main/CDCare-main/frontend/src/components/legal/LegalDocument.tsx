import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';
import type { LegalBlock, LegalText } from '@/lib/legal/types';
import { LEGAL_UPDATED } from '@/lib/legal/versions';
import { HOME, PRIVACY, TERMS } from '@/lib/routes';

// Public legal page (privacy notice, Terms). Server component: plain
// text from src/lib/legal, no data from the database. DRAFT wording
// carries a banner, and undecided items show as "To be decided".

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <>
      {/* Phones: one card per row, no sideways scrolling. */}
      <ul className="flex flex-col gap-3 sm:hidden">
        {rows.map((row) => (
          <li
            key={row.join('|')}
            className="rounded-control border border-line p-4"
          >
            <dl className="flex flex-col gap-2 text-sm">
              {row.map((cell, i) => (
                <div key={head[i]} className="flex flex-col gap-0.5">
                  <dt className="text-eyebrow text-ink-muted uppercase">
                    {head[i]}
                  </dt>
                  <dd className={i === 0 ? 'font-medium' : undefined}>
                    {cell}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
      <div className="hidden overflow-hidden rounded-control border border-line sm:block">
        <table className="w-full text-left text-sm">
          <thead className="bg-neutral-soft">
            <tr>
              {head.map((h) => (
                <th key={h} scope="col" className="px-4 py-3 font-semibold">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((row) => (
              <tr key={row.join('|')} className="align-top">
                {row.map((cell, i) => (
                  <td
                    key={head[i]}
                    className={i === 0 ? 'px-4 py-3 font-medium' : 'px-4 py-3'}
                  >
                    {cell}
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

function Block({ block }: { block: LegalBlock }) {
  switch (block.kind) {
    case 'p':
      return <p>{block.text}</p>;
    case 'list':
      return (
        <ul className="flex list-disc flex-col gap-2 pl-5">
          {block.items.map((item) => <li key={item}>{item}</li>)}
        </ul>
      );
    case 'table':
      return <Table head={block.head} rows={block.rows} />;
    case 'todo':
      return (
        <p className="rounded-control border border-dashed border-line-strong px-4 py-3 text-sm text-ink-muted">
          <span className="font-semibold text-ink">To be decided: </span>
          {block.text}
        </p>
      );
  }
}

export function LegalDocument({
  text,
  version,
}: {
  text: LegalText;
  version: string;
}) {
  return (
    <div className="min-h-screen bg-canvas font-ui text-ink">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-4 sm:px-8 lg:pb-14">
        <header className="flex items-center justify-between gap-4 py-2">
          <BrandMark href={HOME} />
          <nav aria-label="Legal" className="flex gap-1 text-sm">
            <Link
              href={PRIVACY}
              className="flex min-h-11 items-center rounded-control px-2 text-ink-muted hover:text-ink"
            >
              Privacy
            </Link>
            <Link
              href={TERMS}
              className="flex min-h-11 items-center rounded-control px-2 text-ink-muted hover:text-ink"
            >
              Terms
            </Link>
          </nav>
        </header>

        <p
          role="note"
          className="rounded-card bg-warn-soft px-5 py-4 text-sm"
        >
          <span className="font-semibold">Draft for review.</span> This text
          has not been approved by a legal adviser yet. It is not final and
          will change before CD Care accepts real applicants.
        </p>

        <section className="flex flex-col gap-3">
          <p className="text-eyebrow text-ink-muted uppercase">
            Version {version} · Updated {LEGAL_UPDATED}
          </p>
          <h1 className="font-display text-hero lg:text-[3rem]">
            {text.title}
          </h1>
          <p className="max-w-2xl text-base text-ink-muted">{text.summary}</p>
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
          <nav
            aria-label="On this page"
            className="rounded-card bg-surface p-5 lg:sticky lg:top-6 lg:self-start"
          >
            <p className="mb-3 text-eyebrow text-ink-muted uppercase">
              On this page
            </p>
            <ol className="flex flex-col gap-1 text-sm">
              {text.sections.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    className="flex min-h-9 items-center rounded-control text-ink-muted hover:text-ink"
                  >
                    {s.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <article className="flex flex-col gap-10 rounded-card bg-surface p-5 sm:p-8 lg:col-span-3">
            {text.sections.map((s) => (
              <section
                key={s.id}
                id={s.id}
                aria-labelledby={`${s.id}-title`}
                className="flex scroll-mt-6 flex-col gap-4 leading-relaxed"
              >
                <h2 id={`${s.id}-title`} className="font-display text-headline">
                  {s.title}
                </h2>
                {s.blocks.map((b, i) => <Block key={i} block={b} />)}
              </section>
            ))}
          </article>
        </div>
      </div>
    </div>
  );
}
