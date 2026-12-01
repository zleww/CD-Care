import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal/LegalDocument';
import { PRIVACY_NOTICE } from '@/lib/legal/privacy-notice';
import { LEGAL_VERSIONS } from '@/lib/legal/versions';

export const metadata: Metadata = {
  title: 'Privacy notice (draft) · CD Care',
  description: PRIVACY_NOTICE.summary,
};

export default function PrivacyPage() {
  return (
    <LegalDocument
      text={PRIVACY_NOTICE}
      version={LEGAL_VERSIONS.privacy_notice}
    />
  );
}
