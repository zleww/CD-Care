import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal/LegalDocument';
import { TERMS } from '@/lib/legal/terms';
import { LEGAL_VERSIONS } from '@/lib/legal/versions';

export const metadata: Metadata = {
  title: 'Terms of use (draft) · CD Care',
  description: TERMS.summary,
};

export default function TermsPage() {
  return <LegalDocument text={TERMS} version={LEGAL_VERSIONS.terms} />;
}
