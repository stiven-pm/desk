"use client";

import Link from "next/link";

export type SummaryMetric = {
  label: string;
  value: string;
  delta?: string;
  deltaPositive?: boolean;
};

export function DashboardSummaryCard({
  title = "Resumen del negocio",
  periodLabel = "Últimos 30 días",
  metrics,
  chartTitle = "Rendimiento",
  chartPeriod = "Este mes",
  chartPoints,
  footerHref,
  footerLabel,
}: {
  title?: string;
  periodLabel?: string;
  metrics: SummaryMetric[];
  chartTitle?: string;
  chartPeriod?: string;
  chartPoints: Array<{ label: string; value: number }>;
  footerHref?: string;
  footerLabel?: string;
}) {
  const peak = Math.max(...chartPoints.map((p) => p.value), 1);

  return (
    <section className="dashboard-summary-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2 text-sm font-extrabold text-[var(--desk-ink)]">
          <span className="marketing-brand-mark !h-7 !w-7 !text-xs">D</span>
          {title}
        </div>
        <span className="rounded-full border border-[var(--line)] bg-[var(--soft)] px-3 py-1 text-xs font-semibold text-[var(--muted)]">
          {periodLabel}
        </span>
      </header>

      <MotionMetrics metrics={metrics} />

      <div className="border-t border-[var(--line)] px-4 py-4 sm:px-5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--desk-ink)]">
          <span>{chartTitle}</span>
          <span className="text-[var(--muted)]">{chartPeriod}</span>
        </div>
        <ul className="mt-3 space-y-2">
          {chartPoints.map((p) => (
            <li key={p.label} className="flex items-center gap-3 text-xs">
              <span className="w-20 shrink-0 text-[var(--muted)]">{p.label}</span>
              <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--soft)]">
                <div
                  className="h-full rounded-full bg-[var(--signal)]"
                  style={{ width: `${Math.min(100, (p.value / peak) * 100)}%` }}
                />
              </div>
              <span className="w-8 shrink-0 text-right font-semibold tabular-nums">{p.value}</span>
            </li>
          ))}
        </ul>
        {footerHref && footerLabel ? (
          <Link
            href={footerHref}
            className="mt-4 inline-block text-xs font-extrabold text-[var(--signal)]"
          >
            {footerLabel} →
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function MotionMetrics({ metrics }: { metrics: SummaryMetric[] }) {
  return (
    <ul className="grid gap-2 px-4 py-4 sm:grid-cols-3 sm:px-5">
      {metrics.map((m) => (
        <li
          key={m.label}
          className="rounded-xl border border-[var(--line)] bg-[var(--soft)] px-3 py-2.5"
        >
          <small className="block text-[10px] font-medium text-[var(--muted)]">{m.label}</small>
          <strong className="font-display mt-1 block text-lg font-bold tabular-nums tracking-tight text-[var(--desk-ink)] sm:text-xl">
            {m.value}
          </strong>
          {m.delta ? (
            <em
              className={`text-[10px] not-italic ${
                m.deltaPositive === false ? "text-red-600" : "text-[#15965f]"
              }`}
            >
              {m.delta}
            </em>
          ) : null}
        </li>
      ))}
    </ul>
  );
}