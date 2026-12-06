import type { Metadata } from "next";
import { MarketingShell } from "@/components/marketing-shell";
import { MarketingHero } from "@/components/marketing-hero";
import { LegalProse } from "@/components/legal-prose";
import { LEGAL_ENTITY } from "@/content/legal/entity";
import { PrivacyPolicyEs, privacyNavEs } from "@/content/legal/privacy-es";

export const metadata: Metadata = {
  title: "Política de privacidad | Desk",
  description:
    "Privacidad Desk: Cloudflare Workers AI, Creem, retención, cancelación, GDPR y Ley 1581 — Rekov Systems S.A.S.",
  alternates: { canonical: "/privacidad" },
};

export default function PrivacidadPage() {
  return (
    <MarketingShell>
      <MarketingHero
        eyebrow="Legal"
        title="Política de privacidad"
        description={`Cómo tratamos datos en Desk. ${LEGAL_ENTITY.legalName} · NIT ${LEGAL_ENTITY.taxId}.`}
        primaryHref="/legal"
        primaryLabel="Centro legal"
        secondaryHref="/preguntas"
        secondaryLabel="Preguntas frecuentes"
      />
      <LegalProse
        skipTitle
        title="Política de privacidad"
        lastUpdated={LEGAL_ENTITY.lastUpdatedEs}
        lang="es"
        nav={privacyNavEs}
        alternate={{ href: "/privacy", label: "English" }}
      >
        <PrivacyPolicyEs />
      </LegalProse>
    </MarketingShell>
  );
}