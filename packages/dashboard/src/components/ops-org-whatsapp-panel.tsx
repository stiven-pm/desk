"use client";

import { useCallback, useEffect, useState } from "react";
import { opsApi } from "@/lib/ops-api";

type WhatsAppStatus = {
  wabaId: string;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  status: string;
  onboardingStep: string;
  tokenType: string;
  tokenExpiresAt: string | null;
  tokenExpiryWarning: { level: string; message?: string };
  webhookSubscribed: boolean;
  lastError: string | null;
};

type DeliveryEntry = {
  id: string;
  direction: string;
  severity: string;
  code: string | null;
  summary: string;
  created_at: string;
};

type Props = { orgId: string };

export function OrgWhatsAppPanel({ orgId }: Props) {
  const [wa, setWa] = useState<WhatsAppStatus | null | undefined>(undefined);
  const [delivery, setDelivery] = useState<DeliveryEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const reload = useCallback(async () => {
    const data = await opsApi<{
      configured: boolean;
      whatsapp?: WhatsAppStatus;
    }>(`/v1/ops/orgs/${orgId}/whatsapp`);
    if (data.configured && data.whatsapp) {
      setWa(data.whatsapp);
    } else {
      setWa(null);
    }
  }, [orgId]);

  const reloadDelivery = useCallback(async () => {
    const data = await opsApi<{ entries: DeliveryEntry[] }>(
      `/v1/ops/orgs/${orgId}/whatsapp/delivery-log`,
    );
    setDelivery(data.entries ?? []);
  }, [orgId]);

  useEffect(() => {
    void reload().catch(() => setWa(null));
    void reloadDelivery().catch(() => setDelivery([]));
  }, [reload, reloadDelivery]);

  return (
    <section className="mt-10 rounded border border-[var(--ops-border)] bg-white p-4">
      <h2 className="font-medium text-sm">WhatsApp (WABA del cliente)</h2>
      {wa === undefined ? (
        <p className="mt-2 text-xs text-[var(--ops-muted)]">Cargando…</p>
      ) : null}

      {!wa ? (
        <p className="mt-2 text-xs text-[var(--ops-muted)]">
          Sin conectar. El tenant usa Embedded Signup en Configuración.
        </p>
      ) : (
        <>
          {wa.tokenExpiryWarning?.level !== "none" &&
          wa.tokenExpiryWarning?.message ? (
            <p className="mt-2 text-xs text-amber-800" role="status">
              {wa.tokenExpiryWarning.message}
            </p>
          ) : null}
          {wa.lastError ? (
            <p className="mt-2 text-xs text-red-700">{wa.lastError}</p>
          ) : null}
          <p className="mt-3 text-xs text-[var(--ops-muted)]">
            {wa.status} · paso {wa.onboardingStep}
            {wa.phoneNumberId ? ` · ${wa.phoneNumberId}` : ""}
            {wa.displayPhoneNumber ? ` · ${wa.displayPhoneNumber}` : ""}
            {wa.webhookSubscribed ? " · webhook ✓" : " · sin webhook"}
          </p>
          <p className="mt-1 font-mono text-xs text-[var(--ops-muted)]">
            WABA {wa.wabaId}
          </p>
          {!wa.webhookSubscribed ? (
            <button
              type="button"
              disabled={busy}
              className="mt-3 text-sm underline disabled:opacity-50"
              onClick={() => {
                setBusy(true);
                setErr(null);
                setFlash(null);
                void opsApi(`/v1/ops/orgs/${orgId}/whatsapp/subscribe-webhook`, {
                  method: "POST",
                  body: JSON.stringify({}),
                })
                  .then(() => {
                    setFlash("Webhook suscrito");
                    return reload();
                  })
                  .catch((e) =>
                    setErr(e instanceof Error ? e.message : "Error"),
                  )
                  .finally(() => setBusy(false));
              }}
            >
              Suscribir webhook
            </button>
          ) : null}
        </>
      )}

      {flash ? (
        <p className="mt-3 text-xs text-emerald-800" role="status">
          {flash}
        </p>
      ) : null}
      {err ? (
        <p className="mt-2 text-xs text-red-700" role="alert">
          {err}
        </p>
      ) : null}

      {delivery.length > 0 ? (
        <div className="mt-6 border-t border-[var(--ops-border)] pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-medium">Log WA (últimos 50)</h3>
            <button
              type="button"
              className="text-xs underline"
              onClick={() => void reloadDelivery().catch(() => undefined)}
            >
              Actualizar
            </button>
          </div>
          <ul className="mt-2 max-h-64 space-y-1 overflow-y-auto font-mono text-[11px]">
            {delivery.map((row) => (
              <li
                key={row.id}
                className={
                  row.severity === "error"
                    ? "text-red-800"
                    : row.severity === "warning"
                      ? "text-amber-900"
                      : "text-[var(--ops-muted)]"
                }
              >
                <span className="text-[var(--ops-muted)]">{row.created_at}</span>{" "}
                {row.code ? `[${row.code}] ` : ""}
                {row.summary}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}