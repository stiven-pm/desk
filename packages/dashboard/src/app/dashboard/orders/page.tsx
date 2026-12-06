"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import type { CommerceBuyer } from "@chatbot/domain";
import {
  DEFAULT_ORG_TIMEZONE,
  formatOrgDateTime,
  utcD1RangeForOrgLocalDay,
  utcD1RangeForOrgLocalToday,
} from "@chatbot/domain";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { PromptDialog } from "@/components/prompt-dialog";
import { DashboardShell } from "@/components/shell";
import { DashboardPageHeader } from "@/components/dashboard-page-header";

type Fulfillment = {
  mode: "pickup" | "delivery";
  fullName?: string;
  phone?: string;
  city?: string;
  address?: string;
  extra?: string;
  capturedAt?: string;
};

type Order = {
  id: string;
  public_ref: string | null;
  status: string;
  currency: string;
  subtotal_cents: number;
  summary: string;
  buyer_json: string | null;
  fulfillment_json: string | null;
  lines_json: string | null;
  ops_log_json: string | null;
  invoice_status?: "processing" | "submitted" | "failed" | null;
  jcflow_document_id?: string | null;
  invoice_prefix?: string | null;
  invoice_number?: string | null;
  invoice_qr_url?: string | null;
  invoice_dian_status?: string | null;
  invoice_cufe?: string | null;
  invoice_error?: string | null;
  created_at: string;
};

type DeliveryFilter = "all" | "pickup" | "delivery" | "pending_delivery_info";
type SortOrder = "desc" | "asc";

function parseFulfillment(raw: string | null): Fulfillment | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Fulfillment;
  } catch {
    return null;
  }
}

function parseBuyer(raw: string | null): CommerceBuyer | null {
  if (!raw?.trim()) return null;
  try {
    return JSON.parse(raw) as CommerceBuyer;
  } catch {
    return null;
  }
}

function formatBuyerLines(buyer: CommerceBuyer | null): string[] {
  if (!buyer) return [];
  const lines: string[] = [];
  if (buyer.name?.trim()) lines.push(`Nombre: ${buyer.name.trim()}`);
  if (buyer.documentId?.trim()) {
    lines.push(`Documento: ${buyer.documentId.trim()}`);
  }
  if (buyer.phone?.trim()) lines.push(`Teléfono: ${buyer.phone.trim()}`);
  if (buyer.city?.trim()) lines.push(`Ciudad: ${buyer.city.trim()}`);
  if (buyer.address?.trim()) lines.push(`Dirección: ${buyer.address.trim()}`);
  if (buyer.companyName?.trim()) {
    lines.push(`Empresa: ${buyer.companyName.trim()}`);
  }
  if (buyer.taxId?.trim()) lines.push(`NIT: ${buyer.taxId.trim()}`);
  return lines;
}

function formatLines(linesJson: string | null): string {
  if (!linesJson) return "";
  try {
    const lines = JSON.parse(linesJson) as Array<{
      name?: string;
      quantity?: number;
      priceCents?: number;
    }>;
    return lines
      .map((l) => `${l.quantity ?? 1}× ${l.name ?? "Ítem"}`)
      .join(" · ");
  } catch {
    return linesJson;
  }
}

function formatOrderStatus(status: string): string {
  if (status === "paid") return "Pagado";
  if (status === "pending_fulfillment") return "Por entregar";
  if (status === "fulfilled") return "Entregado";
  if (status === "cancelled") return "Cancelado";
  return status;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orgTimezone, setOrgTimezone] = useState(DEFAULT_ORG_TIMEZONE);
  const [todayOnly, setTodayOnly] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [deliveryFilter, setDeliveryFilter] = useState<DeliveryFilter>("all");
  const [sort, setSort] = useState<SortOrder>("desc");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [editAddress, setEditAddress] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [noteTargetId, setNoteTargetId] = useState<string | null>(null);
  const [retryingInvoice, setRetryingInvoice] = useState(false);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    params.set("sort", sort);
    if (deliveryFilter !== "all") params.set("mode", deliveryFilter);
    if (todayOnly) {
      const { from, to } = utcD1RangeForOrgLocalToday(orgTimezone);
      params.set("from", from);
      params.set("to", to);
    } else {
      if (fromDate) {
        params.set("from", utcD1RangeForOrgLocalDay(fromDate, orgTimezone).from);
      }
      if (toDate) {
        params.set("to", utcD1RangeForOrgLocalDay(toDate, orgTimezone).to);
      }
    }
    const d = await api<{ orders: Order[] }>(
      `/v1/admin/sales-orders?${params.toString()}`,
    );
    setOrders(d.orders);
  }, [sort, deliveryFilter, todayOnly, fromDate, toDate, orgTimezone]);

  const patchOrder = useCallback(
    async (
      id: string,
      body: Record<string, unknown>,
    ) => {
      setSaving(true);
      setError(null);
      try {
        await api(`/v1/admin/sales-orders/${id}`, {
          method: "PATCH",
          body: JSON.stringify(body),
        });
        await load();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Error al guardar");
      } finally {
        setSaving(false);
      }
    },
    [load],
  );

  async function retryInvoice(orderId: string) {
    setRetryingInvoice(true);
    setError(null);
    try {
      await api(`/v1/admin/sales-orders/${encodeURIComponent(orderId)}/jcflow/retry`, {
        method: "POST",
      });
      await load();
    } catch {
      setError("No se pudo reintentar la factura. Revisa la configuración de facturación y los datos del comprador.");
    } finally {
      setRetryingInvoice(false);
    }
  }

  useEffect(() => {
    void api<{ org?: { timezone?: string } }>("/v1/admin/account")
      .then((d) => {
        setOrgTimezone(d.org?.timezone?.trim() || DEFAULT_ORG_TIMEZONE);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    void load().catch((e) =>
      setError(e instanceof Error ? e.message : "Error al cargar"),
    );
  }, [load]);

  const selected = useMemo(
    () => orders.find((o) => o.id === selectedId) ?? null,
    [orders, selectedId],
  );

  useEffect(() => {
    if (!selected) return;
    const f = parseFulfillment(selected.fulfillment_json);
    setEditAddress(f?.address ?? "");
    setEditCity(f?.city ?? "");
    setEditPhone(f?.phone ?? "");
  }, [selected]);

  const paidCount = orders.filter((o) => o.status === "paid" || o.status === "fulfilled").length;

  return (
    <DashboardShell>
      <DashboardPageHeader
        title="Ventas"
        meta="Pedidos y estado de entrega · los cancelados no suman en ingresos"
      >
        <span className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs text-[var(--muted)]">
          {orders.length} en lista · {paidCount} pagados/entregados
        </span>
      </DashboardPageHeader>

      <div className="surface-card mb-6 p-4">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setTodayOnly((v) => !v);
            if (!todayOnly) {
              setFromDate("");
              setToDate("");
            }
          }}
          className={[
            "rounded-full px-3 py-1 text-xs border",
            todayOnly
              ? "border-[var(--primary)] bg-[var(--primary)] text-white"
              : "border-[var(--border)] text-[var(--muted)]",
          ].join(" ")}
        >
          Hoy
        </button>
        {(
          [
            ["all", "Todas"],
            ["pickup", "En tienda"],
            ["delivery", "Domicilio"],
            ["pending_delivery_info", "Sin datos de envío"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setDeliveryFilter(id)}
            className={[
              "rounded-full px-3 py-1 text-xs border",
              deliveryFilter === id
                ? "border-[var(--primary)] bg-[var(--primary)] text-white"
                : "border-[var(--border)] text-[var(--muted)]",
            ].join(" ")}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-[var(--muted)]">
          Desde
          <input
            type="date"
            disabled={todayOnly}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 block rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--foreground)] disabled:opacity-50"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          Hasta
          <input
            type="date"
            disabled={todayOnly}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 block rounded-md border border-[var(--border)] px-2 py-1 text-sm text-[var(--foreground)] disabled:opacity-50"
          />
        </label>
        <label className="text-xs text-[var(--muted)]">
          Orden
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortOrder)}
            className="mt-1 block rounded-md border border-[var(--border)] px-2 py-1 text-sm"
          >
            <option value="desc">Más recientes primero</option>
            <option value="asc">Más antiguas primero</option>
          </select>
        </label>
      </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)] lg:items-start">
      <ul className="space-y-2 lg:pr-1">
        {orders.length === 0 ? (
          <li className="surface-card p-6 text-sm text-[var(--muted)]">No hay pedidos con estos filtros.</li>
        ) : null}
        {orders.map((o) => {
          const fulfillment = parseFulfillment(o.fulfillment_json);
          const deliveryLabel = fulfillment
            ? fulfillment.mode === "pickup"
              ? "En tienda"
              : "Domicilio"
            : "Sin datos de envío";
          return (
            <li key={o.id}>
              <button
                type="button"
                onClick={() => setSelectedId(o.id)}
                className={[
                  "w-full rounded-[var(--radius-md)] border px-4 py-3 text-left text-sm transition-colors",
                  selectedId === o.id
                    ? "border-[var(--primary)] bg-[var(--brand-50)]"
                    : "border-[var(--border)] bg-[var(--card)] hover:border-[var(--primary)]/30",
                ].join(" ")}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-medium">
                    {o.public_ref ?? o.id.slice(0, 8)}
                  </span>
                  <span className="text-xs text-[var(--muted)]">
                    {formatOrderStatus(o.status)} · {deliveryLabel}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--muted)] line-clamp-2">
                  {o.summary || formatLines(o.lines_json)}
                </p>
                <p className="mt-1 text-xs font-medium">
                  {(o.subtotal_cents / 100).toLocaleString("es-CO")} {o.currency}
                  <span className="font-normal text-[var(--muted)]">
                    {" "}
                    · {formatOrgDateTime(o.created_at, orgTimezone)}
                  </span>
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      <div className="min-w-0 lg:sticky lg:top-[var(--dashboard-sticky-top)] lg:self-start">
        {selected ? (
          <div
            className="surface-card p-5"
            role="region"
            aria-label="Detalle del pedido"
          >
            <div className="flex items-start justify-between gap-2">
              <h2 className="text-base font-semibold">
                Venta {selected.public_ref ?? selected.id.slice(0, 8)}
              </h2>
              <button
                type="button"
                className="text-xs text-[var(--muted)] underline"
                onClick={() => setSelectedId(null)}
              >
                Cerrar
              </button>
            </div>
            <p className="mt-2 text-sm">{selected.summary}</p>
            <p className="mt-2 text-sm font-medium">
              {(selected.subtotal_cents / 100).toLocaleString("es-CO")}{" "}
              {selected.currency}
            </p>
            <p className="text-xs text-[var(--muted)]">
              {formatOrderStatus(selected.status)} ·{" "}
              {formatOrgDateTime(selected.created_at, orgTimezone)}
            </p>
            {selected.invoice_status ? (
              <div className="mt-4 rounded-md border border-[var(--border)] p-3 text-sm">
                <p className="font-medium">Factura electrónica</p>
                <p className="mt-1 text-xs text-[var(--muted)]">
                  {selected.invoice_status === "submitted" ? "Enviada al servicio de facturación" :
                    selected.invoice_status === "processing" ? "En proceso" : "Error de emisión"}
                  {selected.jcflow_document_id ? ` · Documento ${selected.jcflow_document_id}` : ""}
                </p>
                {selected.invoice_prefix || selected.invoice_number ? <p className="mt-1 text-xs">Numeración: {selected.invoice_prefix ?? ""}{selected.invoice_number ?? ""}</p> : null}
                {selected.invoice_dian_status ? <p className="mt-1 text-xs text-[var(--muted)]">Estado DIAN: {selected.invoice_dian_status}</p> : null}
                {selected.invoice_cufe ? <p className="mt-1 break-all text-[10px]">CUFE: {selected.invoice_cufe}</p> : null}
                {selected.invoice_qr_url ? <a className="mt-1 block text-xs underline" href={selected.invoice_qr_url} target="_blank" rel="noreferrer">Consultar QR DIAN</a> : null}
                {selected.invoice_error ? <p className="mt-1 text-xs text-red-700">{selected.invoice_error}</p> : null}
                {selected.invoice_status === "failed" && selected.status === "paid" ? (
                  <button type="button" disabled={retryingInvoice} onClick={() => void retryInvoice(selected.id)}
                    className="mt-3 rounded-md border border-[var(--border)] px-3 py-1.5 text-xs disabled:opacity-50">
                    {retryingInvoice ? "Reintentando…" : "Reintentar emisión"}
                  </button>
                ) : null}
              </div>
            ) : null}
            {formatLines(selected.lines_json) ? (
              <p className="mt-3 text-xs text-[var(--muted)]">
                {formatLines(selected.lines_json)}
              </p>
            ) : null}
            {(() => {
              const buyerLines = formatBuyerLines(parseBuyer(selected.buyer_json));
              if (!buyerLines.length) return null;
              return (
                <div className="mt-4 rounded-md border border-[var(--border)] p-3 text-sm">
                  <p className="font-medium">Comprador</p>
                  <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
                    {buyerLines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              );
            })()}
            {(() => {
              const f = parseFulfillment(selected.fulfillment_json);
              if (!f) {
                return (
                  <p className="mt-4 text-xs text-[var(--muted)]">
                    El cliente aún no indicó si es recogida en tienda o domicilio.
                  </p>
                );
              }
              return (
                <div className="mt-4 rounded-md border border-[var(--border)] p-3 text-sm">
                  <p className="font-medium">
                    {f.mode === "pickup" ? "Recoger en tienda" : "Envío a domicilio"}
                  </p>
                  {f.mode === "pickup" ? (
                    <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
                      {f.fullName ? <li>Nombre: {f.fullName}</li> : null}
                      {f.phone ? <li>Tel: {f.phone}</li> : null}
                    </ul>
                  ) : (
                    <ul className="mt-2 space-y-1 text-xs text-[var(--muted)]">
                      <li>Nombre: {f.fullName}</li>
                      <li>Tel: {f.phone}</li>
                      <li>Ciudad: {f.city}</li>
                      <li>Dirección: {f.address}</li>
                      {f.extra ? <li>Extra: {f.extra}</li> : null}
                    </ul>
                  )}
                </div>
              );
            })()}
            {(() => {
              let ops: Array<{ at: string; type: string; text?: string }> = [];
              if (selected.ops_log_json) {
                try {
                  ops = JSON.parse(selected.ops_log_json) as typeof ops;
                } catch {
                  ops = [];
                }
              }
              if (!ops.length) return null;
              return (
                <ul className="mt-4 space-y-1 text-xs text-[var(--muted)]">
                  {ops.map((e, i) => (
                    <li key={`${e.at}-${i}`}>
                      {formatOrgDateTime(e.at, orgTimezone)} · {e.type}
                      {e.text ? `: ${e.text}` : ""}
                    </li>
                  ))}
                </ul>
              );
            })()}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={saving || selected.status === "fulfilled"}
                className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                onClick={() =>
                  void patchOrder(selected.id, { status: "fulfilled" })
                }
              >
                Entregado
              </button>
              <button
                type="button"
                disabled={saving || selected.status === "cancelled"}
                className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                onClick={() => setCancelTargetId(selected.id)}
              >
                Cancelar pedido
              </button>
              <button
                type="button"
                disabled={saving}
                className="rounded-full border border-[var(--border)] px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                onClick={() => setNoteTargetId(selected.id)}
              >
                Novedad
              </button>
            </div>
            {parseFulfillment(selected.fulfillment_json)?.mode ===
            "delivery" ? (
              <div className="mt-4 space-y-2">
                <input
                  className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                  placeholder="Dirección"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                />
                <input
                  className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                  placeholder="Ciudad"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                />
                <input
                  className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
                  placeholder="Teléfono contacto"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                />
                <button
                  type="button"
                  disabled={saving}
                  className="rounded-full border border-[var(--foreground)] px-3 py-1.5 text-xs font-medium"
                  onClick={() =>
                    void patchOrder(selected.id, {
                      fulfillment: {
                        mode: "delivery",
                        address: editAddress,
                        city: editCity,
                        phone: editPhone,
                      },
                    })
                  }
                >
                  Guardar domicilio
                </button>
              </div>
            ) : null}
          </div>
        ) : (
          <div className="surface-card flex min-h-[16rem] items-center justify-center p-8 text-center text-sm text-[var(--muted)]">
            Selecciona un pedido de la lista para ver el detalle y las acciones.
          </div>
        )}
      </div>
      </div>

      {error && (
        <p className="mt-4 text-xs text-red-600" role="alert">{error}</p>
      )}

      <ConfirmDialog
        open={cancelTargetId !== null}
        title="Cancelar pedido"
        message="El pedido seguirá en la lista como cancelado y dejará de contar en ingresos."
        confirmLabel="Cancelar pedido"
        destructive
        busy={saving}
        onCancel={() => setCancelTargetId(null)}
        onConfirm={() => {
          const id = cancelTargetId;
          if (!id) return;
          setCancelTargetId(null);
          void patchOrder(id, { status: "cancelled" });
        }}
      />

      <PromptDialog
        open={noteTargetId !== null}
        title="Novedad del pedido"
        placeholder="Ej. cliente pidió cambio de dirección"
        confirmLabel="Guardar"
        busy={saving}
        onCancel={() => setNoteTargetId(null)}
        onConfirm={(note) => {
          const id = noteTargetId;
          if (!id) return;
          setNoteTargetId(null);
          void patchOrder(id, { note });
        }}
      />
    </DashboardShell>
  );
}
