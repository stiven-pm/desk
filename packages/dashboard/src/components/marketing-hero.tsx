import Link from "next/link";
import { Shell } from "@/components/shell";

export type MarketingHeroStat = { value: string; label: string };

function HeroStats({
  stats,
  compact,
}: {
  stats: MarketingHeroStat[];
  compact?: boolean;
}) {
  return (
    <dl
      className={`grid gap-3 ${
        compact ? "mt-6 grid-cols-2" : "mt-8 sm:grid-cols-2 xl:grid-cols-4"
      }`}
    >
      {stats.map((s) => (
        <div
          key={s.label}
          className="rounded-[var(--radius-md)] border border-white/10 bg-white/5 px-3 py-2.5 backdrop-blur-sm"
        >
          <dt className={`font-display text-[var(--desk-white)] ${compact ? "text-xl" : "text-2xl"}`}>
            {s.value}
          </dt>
          <dd
            className={`mt-0.5 text-[var(--desk-muted)] ${
              compact ? "text-xs leading-snug" : "text-sm"
            }`}
          >
            {s.label}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function MarketingHero({
  eyebrow,
  title,
  description,
  primaryHref,
  primaryLabel,
  secondaryHref,
  secondaryLabel,
  stats,
  aside,
  footnote,
  variant = "default",
}: {
  eyebrow: string;
  title: React.ReactNode;
  description: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref?: string;
  secondaryLabel?: string;
  stats?: MarketingHeroStat[];
  aside?: React.ReactNode;
  footnote?: string;
  variant?: "default" | "scene";
}) {
  const withVisual = Boolean(aside);
  const scene = variant === "scene";

  return (
    <section
      className={`hero-surface relative overflow-hidden border-b border-[var(--desk-border)] text-[var(--desk-white)] ${
        scene ? "hero-surface--scene" : ""
      }`}
    >
      <Shell
        className={`relative z-[1] ${
          scene
            ? "grid min-h-[590px] items-center gap-10 pb-10 pt-8 lg:grid-cols-[0.88fr_1.12fr] lg:pb-[38px]"
            : withVisual
              ? "grid gap-8 py-10 md:py-12 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] lg:py-14 xl:grid-cols-[1.1fr_0.9fr] xl:gap-12"
              : "max-w-3xl py-10 md:py-12 lg:py-14"
        }`}
      >
        <div className={withVisual ? "max-w-xl lg:max-w-2xl" : ""}>
          {scene ? (
            <span className="marketing-hero-pill">
              <i className="marketing-led" aria-hidden />
              {eyebrow}
            </span>
          ) : (
            <p className="marketing-kicker">{eyebrow}</p>
          )}
          <h1
            className={`font-display text-[var(--desk-white)] ${
              scene
                ? "mt-6 max-w-[650px] text-[clamp(2.4rem,5.8vw,4.6rem)] leading-[0.98] tracking-[-0.06em]"
                : withVisual
                  ? "mt-3 text-[1.85rem] leading-[1.12] md:text-[2.35rem] xl:text-[2.65rem]"
                  : "mt-3 text-[1.95rem] leading-[1.12] md:text-[2.45rem]"
            }`}
          >
            {title}
          </h1>
          <p
            className={`max-w-md leading-relaxed text-[#b9bbc0] ${
              scene ? "mt-5 text-base" : withVisual ? "mt-4 text-base" : "mt-4 text-base md:text-[1.05rem]"
            }`}
          >
            {description}
          </p>
          <div className={`flex flex-wrap items-center gap-3 ${scene ? "mt-8" : withVisual ? "mt-6" : "mt-7"}`}>
            <Link href={primaryHref} className="btn-primary btn-primary--hero px-5 py-2.5 transition duration-[250ms]">
              {primaryLabel}
            </Link>
            {secondaryHref && secondaryLabel ? (
              <Link href={secondaryHref} className="btn-ghost-light px-5 py-2.5">
                {scene ? (
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-white/45 text-xs">
                    ▶
                  </span>
                ) : null}
                <span>{secondaryLabel}</span>
              </Link>
            ) : null}
          </div>
          {footnote ? (
            <p className={`max-w-xl text-[var(--desk-muted)] ${scene ? "mt-4 text-xs" : "mt-4 text-sm"}`}>{footnote}</p>
          ) : null}
          {stats && stats.length > 0 && withVisual && !scene ? <HeroStats stats={stats} compact /> : null}
        </div>

        {aside ? (
          <div className={scene ? "w-full" : "w-full justify-self-center lg:max-w-md lg:justify-self-end xl:max-w-lg"}>
            {aside}
          </div>
        ) : null}

        {stats && stats.length > 0 && !withVisual ? <HeroStats stats={stats} /> : null}
      </Shell>
    </section>
  );
}