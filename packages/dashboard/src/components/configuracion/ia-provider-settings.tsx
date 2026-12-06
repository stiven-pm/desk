"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type ProviderSettings = {
  configured: boolean;
  provider: "openai" | "anthropic" | "gemini" | "openai_compatible";
  model: string;
  baseUrl: string;
  apiKeySet: boolean;
};

const defaults: ProviderSettings = {
  configured: false,
  provider: "openai",
  model: "gpt-4o-mini",
  baseUrl: "",
  apiKeySet: false,
};

const defaultModels: Record<ProviderSettings["provider"], string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.0-flash",
  openai_compatible: "",
};

export function IaProviderSettings() {
  const [settings, setSettings] = useState(defaults);
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    void api<ProviderSettings>("/v1/admin/ai-provider")
      .then((loaded) => { setSettings(loaded); setEditing(!loaded.configured); })
      .catch(() => setError("No pudimos cargar la configuración de IA."))
      .finally(() => setLoading(false));
  }, []);

  async function save() {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const saved = await api<{ apiKeySet: boolean }>("/v1/admin/ai-provider", {
        method: "PUT",
        body: JSON.stringify({ ...settings, apiKey: apiKey || undefined }),
      });
      setSettings({ ...settings, configured: true, apiKeySet: saved.apiKeySet });
      setApiKey("");
      setEditing(false);
      setNotice("Configuración guardada. La clave queda protegida y no se vuelve a mostrar.");
    } catch {
      setError("No se pudo guardar. Revisa la clave y la URL del proveedor.");
    } finally {
      setBusy(false);
    }
  }

  async function testConnection() {
    setBusy(true); setNotice(""); setError("");
    try {
      const result = await api<{ ok: true; provider: string; model: string }>("/v1/admin/ai-provider/test", { method: "POST" });
      setNotice(`Conexión verificada con ${providerLabel(result.provider as ProviderSettings["provider"])} · ${result.model}.`);
    } catch (cause) {
      setError(cause instanceof Error ? `La configuración está guardada, pero el proveedor no respondió: ${cause.message}` : "La configuración está guardada, pero no se pudo verificar la conexión.");
    } finally { setBusy(false); }
  }

  return (
    <section className="surface-card max-w-2xl p-5">
      <h2 className="font-display text-lg">Tu proveedor de IA</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">
        Desk usa la cuenta que conectes aquí. El proveedor te factura su consumo directamente.
      </p>
      {loading ? <p className="mt-4 text-sm text-[var(--muted)]">Cargando configuración…</p> : null}
      {!loading ? <>
      {settings.configured && !editing ? (
        <div className="mt-4 rounded-lg border border-[var(--border)] p-4 text-sm">
          <p className="font-medium">Proveedor conectado</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <Info label="Proveedor" value={providerLabel(settings.provider)} />
            <Info label="Modelo" value={settings.model} />
            {settings.provider === "openai_compatible" ? <Info label="URL base" value={settings.baseUrl} /> : null}
            <Info label="API key" value={settings.apiKeySet ? "Protegida y configurada" : "No configurada"} />
          </dl>
          <button type="button" onClick={() => { setEditing(true); setNotice(""); setError(""); }} className="mt-4 rounded-md border border-[var(--border)] px-4 py-2 text-sm">Editar configuración</button>
          <button type="button" disabled={busy} onClick={() => void testConnection()} className="ml-2 mt-4 rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50">{busy ? "Verificando…" : "Probar conexión"}</button>
        </div>
      ) : null}
      {(!settings.configured || editing) ? <>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs">Proveedor
          <select className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
            value={settings.provider}
            onChange={(e) => {
              const provider = e.target.value as ProviderSettings["provider"];
              setSettings({ ...settings, provider, model: defaultModels[provider] });
            }}>
            <option value="gemini">Google Gemini</option>
            <option value="anthropic">Anthropic Claude</option>
            <option value="openai">OpenAI</option>
            <option value="openai_compatible">OpenAI compatible</option>
          </select>
        </label>
        <label className="text-xs">Modelo
          <input className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
            value={settings.model} onChange={(e) => setSettings({ ...settings, model: e.target.value })}
            placeholder="Modelo publicado por tu proveedor" />
        </label>
        {settings.provider === "openai_compatible" ? (
          <label className="text-xs sm:col-span-2">URL base de la API
            <input type="url" className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
            value={settings.baseUrl} onChange={(e) => setSettings({ ...settings, baseUrl: e.target.value })}
              placeholder="https://api.example.com/v1" />
          </label>
        ) : null}
        <label className="text-xs sm:col-span-2">API key {settings.apiKeySet ? "(configurada; deja vacío para conservarla)" : ""}
          <input type="password" autoComplete="new-password" className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
            value={apiKey} onChange={(e) => setApiKey(e.target.value)} placeholder={settings.apiKeySet ? "Vacío conserva la clave actual" : "Pega tu clave del proveedor"} />
        </label>
      </div>
      <button type="button" disabled={busy || (!apiKey && !settings.apiKeySet)} onClick={() => void save()}
        className="mt-4 rounded-md bg-[var(--foreground)] px-4 py-2 text-sm text-[var(--background)] disabled:opacity-50">
        {busy ? "Guardando…" : "Guardar proveedor"}
      </button>
      {settings.configured && editing ? <button type="button" disabled={busy} onClick={() => { setEditing(false); setApiKey(""); }} className="ml-2 mt-4 rounded-md border border-[var(--border)] px-4 py-2 text-sm">Cancelar</button> : null}
      </> : null}
      {notice ? <p className="mt-3 text-sm text-green-700">{notice}</p> : null}
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      </> : null}
    </section>
  );
}

function providerLabel(provider: ProviderSettings["provider"]): string {
  return { openai: "OpenAI", anthropic: "Anthropic Claude", gemini: "Google Gemini", openai_compatible: "OpenAI compatible" }[provider];
}

function Info({ label, value }: { label: string; value?: string }) {
  return <div><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="mt-0.5 break-words">{value || "No disponible"}</dd></div>;
}
