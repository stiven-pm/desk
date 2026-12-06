import type { Metadata } from "next";
import { MarketingShell } from "@/components/marketing-shell";
import { MarketingHero } from "@/components/marketing-hero";
import { LegalProse } from "@/components/legal-prose";
import { LEGAL_ENTITY } from "@/content/legal/entity";
import { DataProcessingAddendumEs } from "@/content/legal/dpa-es";

export const metadata: Metadata = {
  title: "Anexo de tratamiento de datos (DPA) | Desk",
};

export default function DpaPage() {
  return (
    <MarketingShell>
      <MarketingHero
        eyebrow="Legal"
        title="Anexo de tratamiento de datos (DPA)"
        description="Términos B2B para el tratamiento de datos personales cuando Desk actúa como encargado."
        primaryHref="/legal"
        primaryLabel="Centro legal"
        secondaryHref="/legal"
        secondaryLabel="Volver al hub"
      />
      <LegalProse
        skipTitle
        title="Anexo de tratamiento de datos (DPA)"
        lastUpdated={LEGAL_ENTITY.lastUpdatedEs}
        lang="es"
      >
        <DataProcessingAddendumEs />
      </LegalProse>
    </MarketingShell>
  );
}