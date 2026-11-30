import type { ComponentProps } from 'react';
import { Field } from './Field';

type DateFieldProps = Omit<ComponentProps<typeof Field>, 'type'>;

// Native date picker: a calendar on phones, typed or picked on
// desktop, and the value is always ISO (YYYY-MM-DD) for the API.
export function DateField(props: DateFieldProps) {
  return <Field type="date" {...props} />;
}

// Today's date as YYYY-MM-DD in local time, for `min`.
export function todayIso(now: Date = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}
