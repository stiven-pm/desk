"use client";

import { useCallback, useEffect, useState } from "react";
import { opsApi } from "@/lib/api";
import { humanizeApiError } from "@/lib/errors";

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

type Props = { orgId: string };

export function OrgWhatsAppPanel({ orgId }: Props) {
  const [wa, setWa] = useState<WhatsAppStatus | null | undefined>(undefined);
  const [wabaId, setWabaId] = useState("");
  const [accessToken, setAccessToken] = useState("");
  const [tokenType, setTokenType] = useState<"temporary" | "system_user">(
    "temporary",
  );
  const [tokenExpiresAt, setTokenExpiresAt] = useState("");
  const [existingPhoneNumberId, setExistingPhoneNumberId] = useState("");
  const [displayPhone, setDisplayPhone] = useState("");
  const [cc, setCc] = useState("57");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [verifiedName, setVerifiedName] = useState("");
  const [otp, setOtp] = useState("");
  const [pin, setPin] = useState("");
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
      setWabaId(data.whatsapp.wabaId);
    } else {
      setWa(null);
    }
  }, [orgId]);

  useEffect(() => {
    void reload().catch(() => setWa(null));
  }, [reload]);

  async function run<T>(fn: () => Promise<T>) {
    setBusy(true);
    setErr(null);
    setFlash(null);
    try {
      const out = await fn();
      await reload();
      return out;
    } catch (e) {
      setErr(e instanceof Error ? e.message : humanizeApiError("request_failed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-10 rounded border border-[var(--ops-border)] bg-white p-4">
      <h2 className="font-medium text-sm">WhatsApp (WABA del cliente)</h2>
      {wa === undefined ? (
        <p className="mt-2 text-xs text-[var(--ops-muted)]">Cargando…</p>
      ) : null}

      {wa?.tokenExpiryWarning?.level !== "none" && wa?.tokenExpiryWarning?.message ? (
        <p className="mt-2 text-xs text-amber-800" role="status">
          {wa.tokenExpiryWarning.message}
        </p>
      ) : null}

      {wa?.lastError ? (
        <p className="mt-2 text-xs text-red-700">{wa.lastError}</p>
      ) : null}

      <form
        className="mt-4 grid gap-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/credentials`, {
              method: "PUT",
              body: JSON.stringify({
                wabaId: wabaId.trim(),
                accessToken: accessToken.trim(),
                tokenType,
                tokenExpiresAt:
                  tokenType === "temporary" && tokenExpiresAt.trim()
                    ? tokenExpiresAt.trim()
                    : null,
              }),
            });
            setFlash("Credenciales guardadas");
          });
        }}
      >
        <label className="block">
          WABA ID
          <input
            className="mt-1 block w-full rounded border border-[var(--ops-border)] px-2 py-1.5 font-mono text-xs"
            value={wabaId}
            onChange={(e) => setWabaId(e.target.value)}
            required
          />
        </label>
        <label className="block">
          Access token
          <input
            type="password"
            className="mt-1 block w-full rounded border border-[var(--ops-border)] px-2 py-1.5 font-mono text-xs"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            required
          />
        </label>
        <div className="flex flex-wrap gap-3">
          <label>
            Tipo
            <select
              className="ml-2 rounded border border-[var(--ops-border)] px-2 py-1"
              value={tokenType}
              onChange={(e) =>
                setTokenType(e.target.value as "temporary" | "system_user")
              }
            >
              <option value="temporary">Temporal</option>
              <option value="system_user">System user</option>
            </select>
          </label>
          {tokenType === "temporary" ? (
            <label>
              Vence (ISO)
              <input
                className="ml-2 rounded border border-[var(--ops-border)] px-2 py-1 font-mono text-xs"
                placeholder="2026-11-20T12:00:00Z"
                value={tokenExpiresAt}
                onChange={(e) => setTokenExpiresAt(e.target.value)}
              />
            </label>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={busy}
          className="w-fit rounded px-3 py-1.5 text-sm font-medium"
          style={{ background: "var(--ops-accent)" }}
        >
          Guardar credenciales
        </button>
      </form>

      {wa ? (
        <p className="mt-3 text-xs text-[var(--ops-muted)]">
          {wa.status} · paso {wa.onboardingStep}
          {wa.phoneNumberId ? ` · ${wa.phoneNumberId}` : ""}
          {wa.displayPhoneNumber ? ` · ${wa.displayPhoneNumber}` : ""}
          {wa.webhookSubscribed ? " · webhook ✓" : ""}
        </p>
      ) : null}

      <form
        className="mt-4 grid gap-2 border-t border-[var(--ops-border)] pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            if (existingPhoneNumberId.trim()) {
              await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/phone-numbers`, {
                method: "POST",
                body: JSON.stringify({
                  existingPhoneNumberId: existingPhoneNumberId.trim(),
                  displayPhoneNumber: displayPhone.trim() || undefined,
                }),
              });
            } else {
              await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/phone-numbers`, {
                method: "POST",
                body: JSON.stringify({
                  cc,
                  phoneNumber,
                  verifiedName,
                }),
              });
            }
            setFlash("Número vinculado en Meta");
          });
        }}
      >
        <p className="text-xs font-medium">1 — Número</p>
        <label className="block text-xs">
          phone_number_id existente (sin POST)
          <input
            className="mt-1 block w-full rounded border px-2 py-1 font-mono"
            value={existingPhoneNumberId}
            onChange={(e) => setExistingPhoneNumberId(e.target.value)}
          />
        </label>
        <label className="block text-xs">
          Display
          <input
            className="mt-1 block w-full rounded border px-2 py-1"
            value={displayPhone}
            onChange={(e) => setDisplayPhone(e.target.value)}
            placeholder="+573024137751"
          />
        </label>
        <p className="text-xs text-[var(--ops-muted)]">o alta nueva:</p>
        <div className="flex flex-wrap gap-2">
          <input
            className="w-14 rounded border px-2 py-1"
            value={cc}
            onChange={(e) => setCc(e.target.value)}
            placeholder="57"
          />
          <input
            className="min-w-[140px] flex-1 rounded border px-2 py-1"
            value={phoneNumber}
            onChange={(e) => setPhoneNumber(e.target.value)}
            placeholder="3001234567"
          />
          <input
            className="min-w-[160px] flex-1 rounded border px-2 py-1"
            value={verifiedName}
            onChange={(e) => setVerifiedName(e.target.value)}
            placeholder="Nombre comercial"
          />
        </div>
        <button type="submit" disabled={busy} className="w-fit text-sm underline">
          Vincular / crear número
        </button>
      </form>

      <form
        className="mt-4 flex flex-wrap items-end gap-2 border-t pt-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/request-code`, {
              method: "POST",
              body: JSON.stringify({ codeMethod: "SMS", language: "es" }),
            });
            setFlash("SMS solicitado");
          });
        }}
      >
        <span className="text-xs font-medium">2 — request_code</span>
        <button type="submit" disabled={busy} className="text-sm underline">
          Enviar código
        </button>
      </form>

      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/verify-code`, {
              method: "POST",
              body: JSON.stringify({ code: otp }),
            });
            setFlash("OTP verificado");
          });
        }}
      >
        <span className="text-xs font-medium">3 — verify_code</span>
        <input
          className="w-24 rounded border px-2 py-1"
          value={otp}
          onChange={(e) => setOtp(e.target.value)}
          placeholder="123456"
        />
        <button type="submit" disabled={busy} className="text-sm underline">
          Confirmar OTP
        </button>
      </form>

      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void run(async () => {
            await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/register`, {
              method: "POST",
              body: JSON.stringify({ pin }),
            });
            setFlash("register OK");
          });
        }}
      >
        <span className="text-xs font-medium">4 — register (PIN 2FA)</span>
        <input
          className="w-24 rounded border px-2 py-1"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          placeholder="PIN"
        />
        <button type="submit" disabled={busy} className="text-sm underline">
          Registrar Cloud API
        </button>
      </form>

      <div className="mt-4 flex flex-wrap gap-3 border-t pt-4">
        <span className="text-xs font-medium">5 — subscribed_apps</span>
        <button
          type="button"
          disabled={busy}
          className="text-sm underline"
          onClick={() =>
            void run(async () => {
              await opsApi(`/v1/ops/orgs/${orgId}/whatsapp/subscribe-webhook`, {
                method: "POST",
                body: JSON.stringify({}),
              });
              setFlash("Webhook suscrito");
            })
          }
        >
          Suscribir webhook
        </button>
      </div>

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
    </section>
  );
}