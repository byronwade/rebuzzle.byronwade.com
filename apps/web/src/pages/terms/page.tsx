import { LegalLayout } from "@/components/legal/LegalLayout";
import { TERMS_SECTIONS, TermsBody } from "./terms-body";

/** Static legal copy — no request-time Date/connection (keeps the page prerenderable). */
const LAST_UPDATED = "July 1, 2026";

export default function TermsOfServicePage() {
  return (
    <LegalLayout
      description="The rules for using Rebuzzle, in as plain language as we could manage."
      lastUpdated={LAST_UPDATED}
      sections={TERMS_SECTIONS}
      title="Terms of service."
    >
      <TermsBody />
    </LegalLayout>
  );
}
