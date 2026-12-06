import Link from "next/link";
import {
  PRICING_CURRENCY_NOTE,
  PRICING_FAQ,
  PRICING_PRODUCT_LINE,
  TEAM_SEATS_LINE,
  TRIAL_MARKETING_LINE,
} from "@chatbot/domain";
import { MarketingShell } from "@/components/marketing-shell";
import { MarketingHero } from "@/components/marketing-hero";
import { MarketingHeroScene } from "@/components/marketing-hero-scene";
import { PlanCards } from "@/components/plan-cards";
import { PlanFeatureTable } from "@/components/plan-feature-table";
import { ProductPanelPreview } from "@/components/product-panel-preview";
import { FaqAccordion } from "@/components/faq-accordion";
import { Shell } from "@/components/shell";
import { planFeatureMatrix } from "@/content/platform";

export default function PricingPage() {
  return (
    <MarketingShell>
      <MarketingHero
        variant="scene"
        eyebrow="Precios"
        title={
          <>
            Invierte en atención,
            <br />
            <span className="text-[var(--signal)]">no en otra licencia por agente.</span>
          </>
        }
        description="Tres planes según cuántos clientes atiendes y cuántas personas operan contigo. Mismo producto; distinto techo mensual."
        primaryHref="/register"
        primaryLabel="Comenzar gratis →"
        secondaryHref="/plataforma"
        secondaryLabel="Ver plataforma"
        footnote={TRIAL_MARKETING_LINE}
        aside={<MarketingHeroScene />}
      />

      <Shell className="py-14">
        <p className="text-sm text-[var(--muted)]">{PRICING_CURRENCY_NOTE}</p>
        <p className="mt-3 max-w-2xl text-sm">{PRICING_PRODUCT_LINE}</p>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">{TEAM_SEATS_LINE}</p>

        <div className="mt-10">
          <PlanCards />
        </div>

        <section className="mt-16">
          <span className="marketing-kicker">Comparativa</span>
          <h2 className="mt-2 font-display text-2xl md:text-3xl">Por plan</h2>
          <div className="mt-8">
            <PlanFeatureTable rows={planFeatureMatrix} />
          </div>
        </section>

        <section className="mt-16">
          <span className="marketing-kicker">Panel</span>
          <h2 className="mt-2 font-display text-2xl md:text-3xl">Así se ve en producción</h2>
          <div className="mt-8">
            <ProductPanelPreview />
          </div>
        </section>

        <section className="mt-16">
          <h2 className="font-display text-xl md:text-2xl">Preguntas frecuentes</h2>
          <p className="mt-2 text-sm text-[var(--muted)]">
            <Link href="/preguntas" className="font-semibold text-[var(--signal)] underline underline-offset-2">
              /preguntas
            </Link>
          </p>
          <div className="mt-6">
            <FaqAccordion items={PRICING_FAQ} />
          </div>
        </section>

        <section className="marketing-cta-band mt-16 flex flex-col gap-5 px-8 py-8 md:flex-row md:items-center md:justify-between">
          <div className="relative z-[1]">
            <h2 className="font-display text-lg md:text-xl">¿Más volumen o varias marcas?</h2>
            <p className="mt-2 text-sm text-[#b7bac0]">
              <a href="mailto:contact@rekov.co" className="underline">
                contact@rekov.co
              </a>
            </p>
          </div>
          <Link href="/plataforma" className="btn-primary relative z-[1]">
            Ver plataforma →
          </Link>
        </section>
      </Shell>
    </MarketingShell>
  );
}