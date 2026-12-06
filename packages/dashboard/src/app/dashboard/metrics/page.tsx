"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { SetupChecklist } from "@/components/setup-checklist";
import { DashboardShell } from "@/components/shell";
import { DashboardPageHeader } from "@/components/dashboard-page-header";
import { DashboardSummaryCard } from "@/components/dashboard-summary-card";
import { useNativeInventory } from "@/lib/use-native-inventory";

type Analytics = {
  usage: {
    messagesCount: number;
  };
  summary: {
    conversationsLast30Days: number;
    conversationsLast7Days?: number;
    handoffsLast30Days: number;
    ordersPaidLast30Days?: number;
    checkoutsStartedLast30Days?: number;
    ordersTotalLast30Days?: number;
    revenuePaidCentsLast30Days?: number;
    checkoutConversionPct?: number | null;
    conversationsHandledByAiEstimate?: number;
    clientMessagesThisMonth?: number;
  };
  conversationsByDay: Array<{ day: string; conversations: number }>;
  reportingTimezone?: string;
};

const CHANNELS = [
  { href: "/dashboard/panel", title: "Bandeja", desc: "Conversaciones en vivo" },
  { href: "/dashboard/configuracion?tab=web", title: "Chat web", desc: "Enlace y widget" },
  { href: "/dashboard/configuracion?tab=ia", title: "Asistente", desc: "IA y documentos" },
  { href: "/dashboard/configuracion?tab=whatsapp", title: "WhatsApp", desc: "Conexión y línea" },
  { href: "/dashboard/products", title: "Catálogo", desc: "Productos y sync Meta", needsInventory: true },
  { href: "/dashboard/orders", title: "Ventas", desc: "Pedidos y pagos", needsInventory: true },
  { href: "/dashboard/documents", title: "Conocimiento", desc: "PDFs indexados" },
  { href: "/dashboard/billing", title: "Plan", desc: "Uso y facturación" },
] as const;

function moneyCents(cents: number) {
  return `$${(cents / 100).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

export default function AnalyticsPage() {
  const [data, setData] = useState<Analytics | null>(null);
  const { enabled: inventoryOn } = useNativeInventory();

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) {
      window.location.href = "/login";
      return;
    }
    const load = () => api<Analytics>("/v1/admin/analytics", { token }).then(setData);
    void load();
    const t = setInterval(() => void load(), 60_000);
    return () => clearInterval(t);
  }, []);

  const channels = useMemo(
    () =>
      CHANNELS.filter((c) => {
        if ("needsInventory" in c && c.needsInventory && !inventoryOn) return false;
        return true;
      }),
    [inventoryOn],
  );

  if (!data) {
    return (
      <DashboardShell>
        <p className="text-[var(--muted)]">Cargando inicio…</p>
      </DashboardShell>
    );
  }

  const s = data.summary;
  const conv30 = s.conversationsLast30Days;
  const msgDelta = "Ilimitados";

  const chartPoints =
    data.conversationsByDay.length > 0
      ? data.conversationsByDay.slice(-7).map((row) => ({
          label: row.day.slice(5),
          value: row.conversations,
        }))
      : [{ label: "—", value: 0 }];

  return (
    <DashboardShell>
      <MotionGrid
        data={data}
        conv30={conv30}
        msgDelta={msgDelta}
        chartPoints={chartPoints}
        channels={channels}
        s={s}
      />
    </DashboardShell>
  );
}

function MotionGrid({
  data,
  conv30,
  msgDelta,
  chartPoints,
  channels,
  s,
}: {
  data: Analytics;
  conv30: number;
  msgDelta?: string;
  chartPoints: Array<{ label: string; value: number }>;
  channels: Array<{ href: string; title: string; desc: string }>;
  s: Analytics["summary"];
}) {
  return (
    <>
      <DashboardPageHeader title="Inicio" />
      <div className="grid gap-8 lg:grid-cols-12">
      <div className="space-y-8 lg:col-span-8 xl:col-span-9">
        <DashboardSummaryCard
          metrics={[
            {
              label: "Ingresos (30 d)",
              value: moneyCents(s.revenuePaidCentsLast30Days ?? 0),
              delta: s.ordersPaidLast30Days ? `↗ ${s.ordersPaidLast30Days} pagados` : undefined,
              deltaPositive: true,
            },
            {
              label: "Conversaciones",
              value: conv30.toLocaleString("es"),
              delta: s.handoffsLast30Days ? `↗ ${s.handoffsLast30Days} a humano` : undefined,
              deltaPositive: true,
            },
            {
              label: "Mensajes mes",
              value: data.usage.messagesCount.toLocaleString("es"),
              delta: msgDelta,
              deltaPositive: true,
            },
          ]}
          chartPoints={chartPoints}
          footerHref="/dashboard/billing"
          footerLabel="Ver uso del plan"
        />

        <section>
          <span className="marketing-kicker">Canales</span>
          <div className="dashboard-channel-grid mt-4">
            {channels.map((c) => (
              <Link key={c.href} href={c.href} className="dashboard-channel-tile">
                <strong>{c.title}</strong>
                <span>{c.desc}</span>
              </Link>
            ))}
          </div>
        </section>

      </div>

      <aside className="lg:col-span-4 xl:col-span-3">
        <MotionAside />
      </aside>
    </div>
    </>
  );
}

function MotionAside() {
  return (
    <div className="space-y-5 xl:sticky xl:top-[var(--dashboard-sticky-top)] xl:self-start">
      <SetupChecklist />
      <section className="surface-card--accent overflow-hidden p-5">
        <h2 className="font-display text-lg">Siguiente paso</h2>
        <div className="mt-4 flex flex-col gap-2">
          <Link href="/dashboard/panel" className="btn-primary btn-primary--block text-center">
            Abrir bandeja
          </Link>
          <Link href="/dashboard/configuracion" className="btn-ghost-light !text-[var(--foreground)] !border-[var(--border)] text-center">
            Configuración
          </Link>
        </div>
      </section>
    </div>
  );
}
