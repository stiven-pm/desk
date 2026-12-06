"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Settings = {
  available?: boolean;
  enabled: boolean;
  environment: "test" | "production";
  testKeySet: boolean;
  productionKeySet: boolean;
  issuer?: {
    companyId?: string; companyName?: string; companyTaxId?: string; companyAddress?: string;
    municipality?: string; resolutionPrefix?: string; resolutionNumber?: string;
    rangeStart?: number; rangeEnd?: number; validFrom?: string; validTo?: string;
    nextNumber?: string; documentsUsed?: number; documentsAvailable?: number;
    documentLimit?: number; syncedAt: string;
  } | null;
};

type SequenceDiagnostic = {
  httpStatus: number | null;
  responsePaths: string[];
  result: "resolved" | "missing" | "http_error" | "request_error";
  mappedPath?: string;
};

function sequenceNotice(diagnostic: SequenceDiagnostic | null | undefined, nextNumber?: string): string {
  if (nextNumber != null) return "Consecutivo consultado. El sistema de facturación asignará el número definitivo al emitir cada factura.";
  if (!diagnostic) return "El sistema de facturación asignará el consecutivo al emitir; todavía no hay un número de consulta disponible.";
  if (diagnostic.result === "request_error") return "No se pudo consultar el consecutivo. La clave no se registra en este diagnóstico.";
  if (diagnostic.result === "http_error") return `El servicio de facturación respondió HTTP ${diagnostic.httpStatus ?? "?"} al consultar el consecutivo.`;
  return `El servicio de facturación respondió HTTP ${diagnostic.httpStatus ?? "?"}, pero no se reconoció el campo del consecutivo. Campos recibidos (solo nombres): ${diagnostic.responsePaths.join(", ") || "ninguno"}. No se guardó la respuesta cruda.`;
}

const empty: Settings = {
  enabled: false, environment: "test",
  testKeySet: false, productionKeySet: false,
};

export function JcflowSettings() {
  const [value, setValue] = useState(empty);
  const [testKey, setTestKey] = useState("");
  const [productionKey, setProductionKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(true);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [sequenceDiagnostic, setSequenceDiagnostic] = useState<SequenceDiagnostic | null>(null);

  useEffect(() => {
    void api<Settings>("/v1/admin/jcflow").then((loaded) => {
      setValue(loaded);
      setEditing(!(loaded.enabled && (loaded.environment === "production" ? loaded.productionKeySet : loaded.testKeySet)));
    })
      .catch(() => setError("No pudimos cargar la configuración de facturación."))
      .finally(() => setLoading(false));
  }, []);

  if (value.available === false) return (
    <section className="surface-card max-w-2xl p-5">
      <h2 className="font-display text-lg">Facturación electrónica</h2>
      <p className="mt-2 text-sm text-[var(--muted)]">Disponible en Growth y Business. Al cambiar a uno de esos planes podrás conectar tu API key y elegir pruebas o producción. Cada venta pagada podrá generar su factura electrónica automáticamente.</p>
    </section>
  );

  async function save() {
    setBusy(true); setNotice(""); setError("");
    try {
      const saved = await api<{ sequenceDiagnostic?: SequenceDiagnostic | null }>("/v1/admin/jcflow", {
        method: "PUT",
        body: JSON.stringify({
          enabled: value.enabled, environment: value.environment,
          testApiKey: testKey || undefined, productionApiKey: productionKey || undefined,
        }),
      });
      const fresh = await api<Settings>("/v1/admin/jcflow");
      setValue(fresh);
      setSequenceDiagnostic(saved.sequenceDiagnostic ?? null);
      setTestKey(""); setProductionKey("");
      setEditing(false);
      setNotice(fresh.issuer
        ? `Clave guardada. ${sequenceNotice(saved.sequenceDiagnostic, fresh.issuer.nextNumber)}`
        : "Clave verificada y guardada. El sistema asignará el prefijo y consecutivo al emitir; no logramos sincronizar los datos del emisor.");
    } catch {
      setError("No se pudo guardar. Revisa la API key del ambiente seleccionado.");
    } finally { setBusy(false); }
  }

  async function syncIssuer() {
    setBusy(true); setNotice(""); setError("");
    try {
      const result = await api<{ issuer: NonNullable<Settings["issuer"]>; sequenceDiagnostic: SequenceDiagnostic }>("/v1/admin/jcflow/sync", { method: "POST" });
      setValue((previous) => ({ ...previous, issuer: result.issuer }));
      setSequenceDiagnostic(result.sequenceDiagnostic);
      setNotice(`Datos del emisor actualizados. ${sequenceNotice(result.sequenceDiagnostic, result.issuer.nextNumber)}`);
    } catch {
      setError("No se pudieron leer los datos de empresa y resolución con esta clave. La clave sigue guardada; revisa los permisos de consulta del servicio.");
    } finally { setBusy(false); }
  }

  const activeKeySet = value.environment === "production" ? value.productionKeySet : value.testKeySet;
  const connected = value.enabled && activeKeySet;

  return (
    <section className="surface-card max-w-2xl p-5">
      <h2 className="font-display text-lg">Facturación electrónica</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Opcional. Desk solo manejará facturas electrónicas; no notas débito ni crédito.</p>
      <p className="mt-1 text-xs text-[var(--muted)]">Conecta la API de facturación con tu clave y selecciona el ambiente. El sistema consulta los datos del emisor, la resolución y los documentos disponibles; el servicio asigna la numeración al emitir. Al guardar, verificamos la clave sin emitir una factura.</p>
      {loading ? <p className="mt-4 text-sm text-[var(--muted)]">Cargando configuración…</p> : null}
      {!loading ? <>
      {connected && !editing ? (
        <div className="mt-4 rounded-lg border border-[var(--border)] p-4 text-sm">
          <p className="font-medium">Facturación electrónica conectada</p>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <Info label="Estado" value="Activa" />
            <Info label="Ambiente de emisión" value={value.environment === "production" ? "Producción" : "Pruebas"} />
            <Info label="API key" value="Protegida y configurada" />
            <Info label="Emisor" value={value.issuer?.companyName} />
            <Info label="NIT" value={value.issuer?.companyTaxId} />
            <Info label="Resolución" value={value.issuer?.resolutionNumber} />
            <Info label="Prefijo" value={value.issuer?.resolutionPrefix} />
            <Info label="Rango autorizado" value={value.issuer?.rangeStart != null && value.issuer.rangeEnd != null ? `${value.issuer.rangeStart}–${value.issuer.rangeEnd}` : undefined} />
            <Info label="Vigencia" value={value.issuer?.validFrom || value.issuer?.validTo ? `${value.issuer.validFrom ?? "?"} – ${value.issuer.validTo ?? "?"}` : undefined} />
            <Info label="Siguiente consecutivo" value={value.issuer?.nextNumber ?? "El servicio lo asigna al emitir"} />
            <Info label="Documentos disponibles" value={value.issuer?.documentsAvailable?.toLocaleString("es-CO")} />
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={() => { setEditing(true); setNotice(""); setError(""); }} className="rounded-md border border-[var(--border)] px-4 py-2 text-sm">Editar configuración</button>
            <button type="button" disabled={busy} onClick={() => void syncIssuer()} className="rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50">{busy ? "Actualizando…" : "Actualizar datos"}</button>
          </div>
        </div>
      ) : null}
      {(!connected || editing) ? <>
      <label className="mt-4 flex items-center gap-2 text-sm">
        <input type="checkbox" checked={value.enabled} onChange={(e) => setValue({ ...value, enabled: e.target.checked })} />
        Activar facturación electrónica
      </label>
      <label className="mt-4 block text-xs">Ambiente de emisión
        <select className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm" value={value.environment}
          onChange={(e) => setValue({ ...value, environment: e.target.value as Settings["environment"] })}>
          <option value="test">Pruebas</option><option value="production">Producción</option>
        </select>
      </label>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="text-xs">API key · pruebas {value.testKeySet ? "(configurada)" : ""}
          <input type="password" autoComplete="new-password" className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm" value={testKey}
            onChange={(e) => setTestKey(e.target.value)} placeholder={value.testKeySet ? "Vacío conserva la clave actual" : "Clave API de pruebas"} />
        </label>
        <label className="text-xs">API key · producción {value.productionKeySet ? "(configurada)" : ""}
          <input type="password" autoComplete="new-password" className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm" value={productionKey}
            onChange={(e) => setProductionKey(e.target.value)} placeholder={value.productionKeySet ? "Vacío conserva la clave actual" : "Clave API de producción"} />
        </label>
      </div>
      {value.issuer && editing ? (
        <div className="mt-4 rounded-lg border border-[var(--border)] p-4 text-sm">
          <h3 className="font-medium">Datos del emisor sincronizados</h3>
          <dl className="mt-3 grid gap-2 sm:grid-cols-2">
            <Info label="Emisor" value={value.issuer.companyName} />
            <Info label="NIT" value={value.issuer.companyTaxId} />
            <Info label="Resolución" value={value.issuer.resolutionNumber} />
            <Info label="Prefijo" value={value.issuer.resolutionPrefix} />
            <Info label="Rango autorizado" value={value.issuer.rangeStart != null && value.issuer.rangeEnd != null ? `${value.issuer.rangeStart}–${value.issuer.rangeEnd}` : undefined} />
            <Info label="Vigencia" value={value.issuer.validFrom || value.issuer.validTo ? `${value.issuer.validFrom ?? "?"} – ${value.issuer.validTo ?? "?"}` : undefined} />
            <Info label="Siguiente consecutivo" value={value.issuer.nextNumber ?? "El servicio lo asigna al emitir"} />
            <Info label="Documentos disponibles" value={value.issuer.documentsAvailable?.toLocaleString("es-CO")} />
          </dl>
        </div>
      ) : value.enabled ? (
        <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Clave conectada. Aún no se han podido cargar los datos del emisor y su numeración.</p>
      ) : null}
      {notice ? <p className="mt-3 text-sm text-amber-800">{notice}</p> : null}
      {sequenceDiagnostic && sequenceDiagnostic.result !== "resolved" ? <p className="mt-2 text-xs text-[var(--muted)]">Diagnóstico temporal de consulta; solo muestra estado HTTP y nombres de campos. No se conserva la respuesta del servicio.</p> : null}
      {error ? <p className="mt-3 text-sm text-red-700">{error}</p> : null}
      <button type="button" disabled={busy} onClick={() => void save()}
        className="mt-4 rounded-md bg-[var(--foreground)] px-4 py-2 text-sm text-[var(--background)] disabled:opacity-50">
        {busy ? "Guardando…" : "Guardar configuración"}
      </button>
      {value.enabled ? <button type="button" disabled={busy} onClick={() => void syncIssuer()} className="ml-2 mt-4 rounded-md border border-[var(--border)] px-4 py-2 text-sm disabled:opacity-50">Actualizar datos</button> : null}
      {connected && editing ? <button type="button" disabled={busy} onClick={() => { setEditing(false); setTestKey(""); setProductionKey(""); }} className="ml-2 mt-4 rounded-md border border-[var(--border)] px-4 py-2 text-sm">Cancelar</button> : null}
      </> : null}
      </> : null}
    </section>
  );
}

function Info({ label, value }: { label: string; value?: string }) {
  return <div><dt className="text-xs text-[var(--muted)]">{label}</dt><dd className="mt-0.5 break-words">{value || "No disponible"}</dd></div>;
}
