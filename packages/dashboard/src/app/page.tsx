import Link from "next/link";
import { MarketingShell } from "@/components/marketing-shell";
import { MarketingHero } from "@/components/marketing-hero";
import { MarketingHeroScene } from "@/components/marketing-hero-scene";
import { Shell } from "@/components/shell";
import "@/styles/desk-mock-html.css";

const featureCards = [
  {
    icon: "✦",
    title: "Conecta la IA que tú eliges",
    body: "Usa tu clave de Gemini, Claude, OpenAI o una API compatible. Tú eliges el modelo y manejas esa cuenta.",
    href: "/plataforma",
    shapeClass: "mini-shape",
  },
  {
    icon: "◈",
    title: "WhatsApp y chat web",
    body: "Atiende conversaciones, automatiza respuestas y pasa el caso a tu equipo cuando haga falta una persona.",
    href: "/plataforma",
    shapeClass: "mini-shape dark",
  },
  {
    icon: "↗",
    title: "De la conversación a la venta",
    body: "Conecta productos, pedidos y tus sistemas. Puedes activar facturación electrónica desde la configuración.",
    href: "/plataforma",
    shapeClass: "mini-shape ringmini",
  },
] as const;

export default function LandingPage() {
  return (
    <MarketingShell>
      <MarketingHero
        variant="scene"
        eyebrow="Tu IA, tus canales, tu operación"
        title={
          <>
            Tu IA atiende.
            <br />
            <span className="text-[var(--signal)]">Tu equipo avanza.</span>
          </>
        }
        description="Conecta tu modelo de IA y tu WhatsApp. Desk reúne conversaciones, catálogo, pedidos e integraciones en una sola operación, sin cobrarte por mensaje ni por modelo."
        primaryHref="/register"
        primaryLabel="Comenzar gratis →"
        secondaryHref="/plataforma"
        secondaryLabel="Ver plataforma"
        aside={<MarketingHeroScene />}
      />

      <Shell>
        <HomeMockSections />
      </Shell>

      <Shell className="pb-[75px]">
        <div className="marketing-cta-band flex flex-col items-start justify-between gap-5 px-[42px] py-[38px] md:flex-row md:items-center">
          <div className="relative z-[1]">
            <h2 className="font-display text-[30px] leading-tight">Conecta lo que ya usas y empieza.</h2>
            <p className="mt-2 text-[13px] text-[#b7bac0]">
              Tu modelo de IA y tus canales. La infraestructura corre en Desk.
            </p>
          </div>
          <Link href="/register" className="btn-primary relative z-[1] transition duration-[250ms]">
            Comenzar gratis →
          </Link>
        </div>
      </Shell>
    </MarketingShell>
  );
}

function HomeMockSections() {
  return (
    <div className="desk-mock-home">
      <section className="below">
        <div className="intro">
          <span className="kicker">Una plataforma para atender y vender</span>
          <h2>
            Tu IA, tus canales.
            <br />
            Tu operación conectada.
          </h2>
          <p>
            Elige el modelo, conecta WhatsApp y lleva las conversaciones hasta el pedido o el equipo humano.
          </p>
        </div>
        <div className="cards">
          {featureCards.map((card) => (
            <article key={card.title} className="card">
              <div className="ico">{card.icon}</div>
              <h3>{card.title}</h3>
              <p>{card.body}</p>
              <Link href={card.href}>Saber más →</Link>
              <div className={card.shapeClass} aria-hidden />
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
