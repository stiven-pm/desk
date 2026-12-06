"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { publicApi } from "@/lib/public-api";
import { ApiHttpError } from "@/lib/api-error";
import { humanizeApiError } from "@/lib/errors";

type WhatsAppStatus = {
  wabaId: string;
  phoneNumberId: string | null;
  displayPhoneNumber: string | null;
  verifiedName: string | null;
  status: string;
  onboardingStep: string;
  webhookSubscribed: boolean;
  lastError: string | null;
};

type ConnectConfig = {
  enabled: boolean;
  metaAppId: string | null;
  embeddedConfigId: string | null;
  graphVersion: string;
};

type FbSdk = {
  init: (opts: Record<string, unknown>) => void;
  login: (
    cb: (res: { authResponse?: { code?: string }; status?: string }) => void,
    opts: Record<string, unknown>,
  ) => void;
};

function formatError(e: unknown): string {
  if (e instanceof ApiHttpError) {
    return e.message.trim() || humanizeApiError(e.code);
  }
  if (e instanceof Error) return e.message;
  return humanizeApiError("request_failed");
}

function parseEmbeddedSignupMessage(raw: unknown): {
  wabaId?: string;
  phoneNumberId?: string;
  event?: string;
} {
  if (!raw || typeof raw !== "object") return {};
  const o = raw as Record<string, unknown>;
  const event =
    typeof o.event === "string" ? o.event : undefined;
  const data = (o.data ?? o) as Record<string, unknown>;
  const wabaId = String(data.waba_id ?? data.wabaId ?? "").trim();
  const phoneNumberId = String(
    data.phone_number_id ?? data.phoneNumberId ?? "",
  ).trim();
  const wabaIds = data.waba_ids;
  const firstWaba =
    Array.isArray(wabaIds) && wabaIds.length > 0
      ? String(wabaIds[0] ?? "").trim()
      : "";
  return {
    event,
    wabaId: wabaId || firstWaba || undefined,
    phoneNumberId: phoneNumberId || undefined,
  };
}

function isFacebookOrigin(origin: string): boolean {
  try {
    const host = new URL(origin).hostname;
    return host === "facebook.com" || host.endsWith(".facebook.com");
  } catch {
    return origin.endsWith("facebook.com");
  }
}

export function WhatsAppConnectPanel() {
  const [config, setConfig] = useState<ConnectConfig | null>(null);
  const [wa, setWa] = useState<WhatsAppStatus | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sdkReady, setSdkReady] = useState(false);
  const sessionRef = useRef<{ wabaId?: string; phoneNumberId?: string }>({});
  const codeRef = useRef<string | null>(null);
  const completingRef = useRef(false);

  const reload = useCallback(async () => {
    const data = await api<{
      configured: boolean;
      whatsapp?: WhatsAppStatus;
    }>("/v1/admin/whatsapp");
    if (data.configured && data.whatsapp) {
      setWa(data.whatsapp);
    } else {
      setWa(null);
    }
  }, []);

  const tryCompleteSignup = useCallback(async () => {
    if (completingRef.current) return false;
    const code = codeRef.current?.trim();
    const wabaId = sessionRef.current.wabaId?.trim();
    const phoneNumberId = sessionRef.current.phoneNumberId?.trim();
    if (!code || !wabaId || !phoneNumberId) return false;

    completingRef.current = true;
    setBusy(true);
    setErr(null);
    try {
      await api("/v1/admin/whatsapp/embedded-signup/complete", {
        method: "POST",
        body: JSON.stringify({ code, wabaId, phoneNumberId }),
      });
      codeRef.current = null;
      sessionRef.current = {};
      await reload();
      return true;
    } catch (e) {
      setErr(formatError(e));
      return false;
    } finally {
      completingRef.current = false;
      setBusy(false);
    }
  }, [reload]);

  const scheduleCompleteRetry = useCallback(() => {
    window.setTimeout(() => {
      void tryCompleteSignup().then((ok) => {
        if (ok) return;
        const hasIds =
          sessionRef.current.wabaId && sessionRef.current.phoneNumberId;
        const hasCode = Boolean(codeRef.current);
        if (hasIds && !hasCode) {
          setErr(
            "WhatsApp quedó vinculado en Meta. Volvé al popup y pulsa Finalizar (no cierres con X).",
          );
          setBusy(false);
        }
      });
    }, 800);
  }, [tryCompleteSignup]);

  useEffect(() => {
    void publicApi<{
      whatsappConnect: ConnectConfig | null;
    }>("/v1/public/meta")
      .then((m) => setConfig(m.whatsappConnect))
      .catch(() => setConfig(null));
  }, []);

  useEffect(() => {
    if (!config?.enabled || !config.metaAppId) return;
    void reload().catch(() => setWa(null));
  }, [config, reload]);

  useEffect(() => {
    if (!config?.enabled || !config.metaAppId) return;

    const onMessage = (event: MessageEvent) => {
      if (!isFacebookOrigin(event.origin)) return;
      let data: unknown = event.data;
      if (typeof event.data === "string") {
        try {
          data = JSON.parse(event.data) as unknown;
        } catch {
          return;
        }
      }
      if (!data || typeof data !== "object") return;
      const envelope = data as Record<string, unknown>;
      if (envelope.type !== "WA_EMBEDDED_SIGNUP") return;

      const parsed = parseEmbeddedSignupMessage(data);
      if (parsed.wabaId) sessionRef.current.wabaId = parsed.wabaId;
      if (parsed.phoneNumberId) {
        sessionRef.current.phoneNumberId = parsed.phoneNumberId;
      }

      if (parsed.event === "CANCEL") {
        setBusy(false);
        setErr("Registro cancelado en Meta");
        return;
      }

      if (
        parsed.event === "FINISH" ||
        parsed.event === "FINISH_ONLY_WABA" ||
        parsed.wabaId
      ) {
        void tryCompleteSignup().then((ok) => {
          if (!ok) scheduleCompleteRetry();
        });
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [config, tryCompleteSignup, scheduleCompleteRetry]);

  useEffect(() => {
    if (!config?.enabled || !config.metaAppId) return;

    const appId = config.metaAppId;

    const w = window as Window & {
      fbAsyncInit?: () => void;
      FB?: FbSdk;
    };

    w.fbAsyncInit = () => {
      w.FB?.init({
        appId,
        autoLogAppEvents: true,
        cookie: true,
        xfbml: false,
        version: config.graphVersion.startsWith("v")
          ? config.graphVersion
          : `v${config.graphVersion.replace(/^v/, "")}`,
      });
      setSdkReady(true);
    };

    if (document.getElementById("facebook-jssdk")) {
      if (w.FB) setSdkReady(true);
      return;
    }

    const script = document.createElement("script");
    script.id = "facebook-jssdk";
    script.crossOrigin = "anonymous";
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.defer = true;
    document.body.appendChild(script);
  }, [config]);

  async function connect() {
    if (!config?.embeddedConfigId) {
      setErr(humanizeApiError("feature_disabled"));
      return;
    }
    const FB = (window as Window & { FB?: FbSdk }).FB;
    if (!FB || !sdkReady) {
      setErr("Meta SDK no listo");
      return;
    }

    setBusy(true);
    setErr(null);
    sessionRef.current = {};
    codeRef.current = null;
    completingRef.current = false;

    FB.login(
      (response) => {
        const code = response.authResponse?.code?.trim();
        if (code) {
          codeRef.current = code;
          void tryCompleteSignup().then((ok) => {
            if (!ok) scheduleCompleteRetry();
          });
          return;
        }
        if (response.status === "not_authorized" || !response.authResponse) {
          scheduleCompleteRetry();
          if (!sessionRef.current.wabaId) {
            setBusy(false);
            setErr("Inicio de sesión cancelado o sin código");
          }
        }
      },
      {
        config_id: config.embeddedConfigId,
        response_type: "code",
        override_default_response_type: true,
        extras: {
          setup: {},
          version: "v4",
          featureType: "whatsapp_business_app_onboarding",
          sessionInfoVersion: "3",
        },
      },
    );
  }

  if (config === null) {
    return null;
  }

  if (!config.enabled) {
    return null;
  }

  return (
    <section className="max-w-lg space-y-4">
      <h2 className="text-base font-semibold">WhatsApp</h2>

      {wa === undefined ? (
        <p className="text-sm text-[var(--muted)]">Cargando…</p>
      ) : null}

      {wa?.status === "connected" && wa.webhookSubscribed ? (
        <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-emerald-900" role="status">
            Conectado
            {wa.displayPhoneNumber
              ? ` · ${wa.displayPhoneNumber}`
              : wa.phoneNumberId
                ? ` · ${wa.phoneNumberId}`
                : ""}
          </p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              setErr(null);
              void api("/v1/admin/whatsapp/disconnect", { method: "POST" })
                .then(() => reload())
                .catch((e) => setErr(formatError(e)))
                .finally(() => setBusy(false));
            }}
            className="rounded-md border border-[var(--border)] px-3 py-1.5 text-sm disabled:opacity-50"
          >
            Desconectar
          </button>
        </div>
        <p className="text-xs text-[var(--muted)]">
          Para quitar el vínculo en el teléfono: WhatsApp Business → Cuenta →
          Plataforma para empresas → desconectar.
        </p>
        </div>
      ) : wa ? (
        <p className="text-sm text-[var(--muted)]">
          {wa.status}
          {wa.lastError ? ` · ${wa.lastError}` : ""}
        </p>
      ) : null}

      {err ? (
        <p className="text-sm text-red-800" role="alert">
          {err}
        </p>
      ) : null}

      {wa?.status !== "connected" || !wa.webhookSubscribed ? (
        <button
          type="button"
          disabled={busy || !sdkReady || !config.embeddedConfigId}
          onClick={() => void connect()}
          className="btn-primary disabled:opacity-50"
        >
          {busy ? "Conectando…" : "Conectar WhatsApp"}
        </button>
      ) : null}

    </section>
  );
}