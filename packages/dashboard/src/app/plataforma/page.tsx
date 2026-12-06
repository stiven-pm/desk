import Link from "next/link";
import { MarketingShell } from "@/components/marketing-shell";
import { MarketingHero } from "@/components/marketing-hero";
import { MarketingHeroScene } from "@/components/marketing-hero-scene";
import { Shell, ShellBand } from "@/components/shell";
import { PlanFeatureTable } from "@/components/plan-feature-table";
import { ProductPanelPreview } from "@/components/product-panel-preview";
import { KnowledgeDocumentsPreview } from "@/components/knowledge-documents-preview";
import { InboxMarketingPreview } from "@/components/inbox-marketing-preview";
import { DataFlowPreview } from "@/components/data-flow-preview";
import {
  planFeatureMatrix,
  platformBenefits,
  platformModules,
  typicalQuestions,
} from "@/content/platform";
import {
  howDeskWorksSteps,
  MARKETING_TAGLINE,
} from "@/content/marketing";
import { TRIAL_MARKETING_LINE } from "@chatbot/domain";

export default function PlataformaPage() {
  return (
    <MarketingShell>
      <MarketingHero
        variant="scene"
        eyebrow="La plataforma"
        title={
          <>
            Tu equipo no es el FAQ
            <br />
            <span className="text-[var(--signal)]">de tu empresa.</span>
          </>
        }
        description="Atiende más clientes en tu chat web con el mismo equipo. Tus datos, tu tono y un precio mensual que puedes defender ante finanzas."
        primaryHref="/register"
        primaryLabel="Comenzar gratis →"
        secondaryHref="/pricing"
        secondaryLabel="Ver precios"
        footnote={TRIAL_MARKETING_LINE}
        aside={<MarketingHeroScene />}
      />

      <Shell className="border-b border-[var(--line)] py-10">
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--muted)]">{MARKETING_TAGLINE}</p>
      </Shell>

      <Shell className="py-14 lg:py-16" >
        <div id="como-funciona" className="scroll-mt-24" />
        <span className="marketing-kicker">Operación</span>
        <h2 className="mt-2 font-display text-2xl md:text-3xl lg:text-4xl">Qué cambia en tu operación</h2>
        <ol className="mt-10 space-y-6">
          {howDeskWorksSteps.map((s) => (
            <li
              key={s.step}
              className="flex gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--card)] p-5 md:gap-6"
            >
              <span className="font-display text-2xl text-[var(--muted)]">{s.step}</span>
              <div>
                <h3 className="font-medium">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </Shell>

      <ShellBand className="border-y border-[var(--line)] bg-white">
        <Shell className="grid gap-10 py-14 lg:grid-cols-2 lg:items-center lg:py-16">
          <ProductPanelPreview />
          <div>
            <span className="marketing-kicker">Políticas</span>
            <h2 className="mt-2 font-display text-2xl md:text-3xl">Tu política comercial, siempre bien dicho</h2>
          </div>
        </Shell>
      </ShellBand>

      <Shell className="py-14 lg:py-16">
        <span className="marketing-kicker">Flujo</span>
        <h2 className="mt-2 font-display text-2xl md:text-3xl">Del catálogo al pago (o a tu bandeja) en el mismo chat</h2>
        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          <DataFlowPreview />
          <InboxMarketingPreview />
        </div>
      </Shell>

      <ShellBand className="border-y border-[var(--line)] bg-[var(--soft)]">
        <Shell className="grid gap-10 py-14 lg:grid-cols-2 lg:items-start lg:py-16">
          <KnowledgeDocumentsPreview />
          <div className="lg:pt-6">
            <span className="marketing-kicker">Conocimiento</span>
            <h2 className="mt-2 font-display text-2xl md:text-3xl">Biblioteca de conocimiento</h2>
          </div>
        </Shell>
      </ShellBand>

      <Shell className="py-14 lg:py-16">
        <span className="marketing-kicker">Beneficios</span>
        <h2 className="mt-2 font-display text-2xl md:text-3xl lg:text-4xl">Para tu operación</h2>
        <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {platformBenefits.map((b) => (
            <li
              key={b.title}
              className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--card)] p-5"
            >
              <h3 className="font-medium">{b.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{b.body}</p>
            </li>
          ))}
        </ul>
      </Shell>

      <ShellBand className="border-t border-[var(--line)] bg-white">
        <Shell className="py-14 lg:py-16">
          <span className="marketing-kicker">Módulos</span>
          <h2 className="mt-2 font-display text-2xl md:text-3xl">Por plan</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {platformModules.map((m) => (
              <article
                key={m.title}
                className="flex flex-col rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--card)] p-5"
              >
                <h3 className="font-medium">{m.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-[var(--muted)]">{m.body}</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {m.tags.map((t) => (
                    <li
                      key={t}
                      className="rounded-full bg-[var(--muted-bg)] px-2.5 py-0.5 text-xs text-[var(--muted)]"
                    >
                      {t}
                    </li>
                  ))}
                </ul>
              </article>
            ))}
          </div>
        </Shell>
      </ShellBand>

      <Shell className="py-14 lg:py-16">
        <span className="marketing-kicker">Comparativa</span>
        <h2 className="mt-2 font-display text-2xl md:text-3xl">Por plan</h2>
        <p className="mt-2 max-w-2xl text-sm text-[var(--muted)]">
          <Link href="/pricing" className="font-semibold text-[var(--signal)] underline underline-offset-2">
            Ver precios
          </Link>
        </p>
        <div className="mt-8">
          <PlanFeatureTable rows={planFeatureMatrix} />
        </div>
      </Shell>

      <Shell className="pb-8">
        <span className="marketing-kicker">Casos</span>
        <h2 className="mt-2 font-display text-2xl md:text-3xl">Que resuelve cada día</h2>
        <ul className="mt-6 flex flex-wrap gap-2">
          {typicalQuestions.map((q) => (
            <li
              key={q}
              className="rounded-full border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-sm text-[var(--muted)]"
            >
              {q}
            </li>
          ))}
        </ul>
      </Shell>

      <Shell className="pb-16">
        <div className="marketing-cta-band flex flex-col gap-5 px-8 py-10 md:flex-row md:items-center md:justify-between md:px-10">
          <div className="relative z-[1]">
            <h2 className="font-display text-2xl md:text-3xl">Menos ruido en soporte. Más ventas cerradas.</h2>
          </div>
          <div className="relative z-[1] flex flex-wrap gap-3">
            <Link href="/register" className="btn-primary">
              Comenzar gratis →
            </Link>
            <Link href="/" className="btn-ghost-light">
              Inicio
            </Link>
          </div>
        </div>
      </Shell>
    </MarketingShell>
  );
}
