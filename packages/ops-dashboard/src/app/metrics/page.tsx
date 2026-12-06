"use client";

import { useEffect, useState } from "react";
import { OpsShell } from "@/components/ops-shell";
import { opsApi } from "@/lib/api";

type Overview = {
  orgCount: number;
  activeOrgCount: number;
  mrrUsd: number;
  messagesMonth: number;
  periodStart: string;
};

export default function OpsMetricsPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!localStorage.getItem("ops_token")) {
      window.location.href = "/";
      return;
    }
    opsApi<Overview>("/v1/ops/economics/overview")
      .then(setData)
      .catch((e) => {
        setError(e instanceof Error ? e.message : "Error");
      });
  }, []);

  return (
    <OpsShell>
      <main className="ops-page">
        <div className="ops-page-head"><div><p className="ops-eyebrow">RESUMEN DE PLATAFORMA</p><h1>Hola, Rekov</h1><p className="ops-page-subtitle">Actividad, consumo y economía de Desk en un solo lugar.</p></div><span className="ops-online"><i /> Plataforma activa</span></div>
        <p className="max-w-3xl text-sm leading-relaxed text-[var(--ops-muted)]">
          MRR, empresas activas y mensajes procesados. Para errores y latencia, abre{" "}
          <a href="/health" className="underline">
            Salud
          </a>
          .
        </p>
        {error && (
          <p className="mt-4 text-sm text-[oklch(0.45_0.15_25)]" role="alert">{error}</p>
        )}
        {!data && !error && (
          <p className="mt-8 text-sm text-[var(--ops-muted)]">Cargando…</p>
        )}
        {data && (
          <div className="ops-metric-grid mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card label="MRR activo (USD)" value={`$${data.mrrUsd.toFixed(0)}`} />
            <Card label="Empresas activas" value={String(data.activeOrgCount)} />
            <Card
              label="Mensajes (mes)"
              value={data.messagesMonth.toLocaleString("es")}
            />
            <Card label="Periodo" value={data.periodStart} />
          </div>
        )}
      </main>
    </OpsShell>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[var(--ops-radius)] border border-[var(--ops-border)] bg-white p-4">
      <p className="text-xs text-[var(--ops-muted)]">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
    </div>
  );
}
