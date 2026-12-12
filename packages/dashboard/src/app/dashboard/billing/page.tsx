"use client";

import { useCallback, useEffect, useState } from "react";
import { PLAN_MARKETING, type PlanSlug } from "@chatbot/domain";
import { api } from "@/lib/api";
import { redirectToBillingCheckout } from "@/lib/billing-checkout";
import { DashboardShell } from "@/components/shell";
import { DashboardPageHeader } from "@/components/dashboard-page-header";

type Me = {
  org: { plan_slug: string; status: string };
  usage: { messagesCount: number };
  limits: { monthlyMessages: number; maxSeats: number };
  seats: { used: number; max: number };
};

export default function BillingPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [planPreview, setPlanPreview] = useState<{
    targetPlan: PlanSlug;
    isDowngrade: boolean;
    warnings: string[];
    limits: Array<{
      label: string;
      current: number;
      target: number;
    }>;
    effectiveNote: string;
    billingNote: string | null;
  } | null>(null);

  const load = useCallback(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      window.location.href = "/login";
      return;
    }
    api<Me>("/v1/admin/me", { token })
      .then(setMe)
      .catch(() => setError("No pudimos cargar facturación."));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function upgrade(plan: PlanSlug) {
    setError(null);
    const ok = await redirectToBillingCheckout(plan);
    if (!ok) setError("No se pudo abrir el checkout. Revisa la configuración de pago.");
  }

  async function startPlanChange(plan: PlanSlug) {
    setError(null);
    const token = localStorage.getItem("token");
    if (!token) return;
    try {
      const preview = await api<{
        isDowngrade: boolean;
        warnings: string[];
        limits: Array<{ label: string; current: number; target: number }>;
        effectiveNote: string;
        billingNote: string | null;
      }>(`/v1/admin/billing/plan-change-preview?targetPlan=${plan}`, { token });
      if (preview.isDowngrade || preview.warnings.length > 0) {
        setPlanPreview({
          targetPlan: plan,
          ...preview,
        });
        return;
      }
      await upgrade(plan);
    } catch {
      setError("No pudimos validar el cambio de plan.");
    }
  }

  if (!me) {
    return (
      <DashboardShell>
        <p className="text-[var(--muted)]">Cargando facturación…</p>
      </DashboardShell>
    );
  }

  const planSlug = me.org.plan_slug as PlanSlug;
  const planMeta = PLAN_MARKETING.find((p) => p.slug === planSlug);

  return (
    <DashboardShell>
      <DashboardPageHeader
        title="Uso y límites"
        meta={
          <>
            Plan actual: <strong>{planMeta?.name ?? planSlug}</strong>
            {planMeta ? ` · $${planMeta.priceUsd}/mes` : ""}
          </>
        }
      />

      {error && (
        <p className="mb-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-red-800">
          {error}
        </p>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(320px,400px)] 2xl:gap-8">
      <section className="surface-card space-y-4 p-5">
        <p className="text-xs text-[var(--muted)]">
          Mensajes ilimitados · {me.usage.messagesCount.toLocaleString("es")} mensajes procesados este mes
        </p>
        <p className="text-xs text-[var(--muted)]">
          Usuarios del panel: {me.seats.used} / {me.seats.max}
        </p>
      </section>

      <div className="space-y-6">
      <section className="surface-card p-5">
        <h2 className="font-medium">Cambiar plan</h2>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Desk cobra por infraestructura y capacidades del plan. Los mensajes son ilimitados y la IA usa la cuenta que conectes en Configuración → IA.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          {PLAN_MARKETING.map((p) => (
            <button
              key={p.slug}
              type="button"
              disabled={p.slug === planSlug}
              className="rounded-md border border-[var(--border)] px-4 py-2 text-xs disabled:opacity-40"
              onClick={() => void startPlanChange(p.slug)}
            >
              {p.name} · ${p.priceUsd}
            </button>
          ))}
        </div>
        <p className="mt-4 text-xs text-[var(--muted)]">
          Los botones de arriba abren el checkout de tu plan.
        </p>
      </section>
      </div>
      </div>

      {planPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-labelledby="plan-preview-title"
        >
          <div className="max-w-md rounded-lg bg-[var(--card)] p-5 shadow-lg">
            <h2 id="plan-preview-title" className="font-medium">
              Revisa tu cambio de plan
            </h2>
            <p className="mt-2 text-xs text-[var(--muted)]">{planPreview.effectiveNote}</p>
            {planPreview.billingNote && (
              <p className="mt-2 text-xs text-amber-800">{planPreview.billingNote}</p>
            )}
            <ul className="mt-4 space-y-2 text-xs">
              {planPreview.limits.map((l) => (
                <li key={l.label} className="flex justify-between gap-2">
                  <span>{l.label}</span>
                  <span className="tabular-nums text-[var(--muted)]">
                    {l.current.toLocaleString("es")} → {l.target.toLocaleString("es")}
                  </span>
                </li>
              ))}
            </ul>
            {planPreview.warnings.length > 0 && (
              <ul className="mt-4 list-disc pl-4 text-xs text-red-700">
                {planPreview.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded-md border px-3 py-2 text-xs"
                onClick={() => setPlanPreview(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className="rounded-md bg-[var(--foreground)] px-3 py-2 text-xs text-[var(--background)]"
                onClick={() => {
                  const p = planPreview.targetPlan;
                  setPlanPreview(null);
                  void upgrade(p);
                }}
              >
                Continuar al checkout
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
