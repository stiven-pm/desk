"use client";

import { useState } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { opsApi } from "@/lib/api";
import { humanizeApiError } from "@/lib/errors";

export default function OpsLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(null); setBusy(true);
    try {
      const data = await opsApi<{ token: string }>("/v1/ops/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
      localStorage.setItem("ops_token", data.token); window.location.href = "/metrics";
    } catch (err) {
      setError(err instanceof Error ? err.message : humanizeApiError("request_failed")); setBusy(false);
    }
  }
  return (
    <main className="ops-login">
      <section className="ops-login-story">
        <div className="ops-login-brand"><span className="ops-mark">D</span><span><strong>Desk</strong><small>by Rekov Systems</small></span></div>
        <div className="ops-login-copy"><p className="ops-eyebrow">DESK · CENTRO DE CONTROL</p><h1>Tu plataforma.<br /><em>Cada negocio,</em><br />en su lugar.</h1><p>Administra los negocios y sus accesos a Desk.</p></div>
        <small className="ops-login-foot">© {new Date().getFullYear()} Rekov Systems · Acceso interno</small>
      </section>
      <section className="ops-login-panel"><form className="ops-login-form" onSubmit={submit}>
        <p className="ops-eyebrow">PANEL DE PLATAFORMA</p><h2>Bienvenido</h2><p className="ops-login-subtitle">Ingresa con la cuenta administradora de Rekov para gestionar los negocios.</p>
        {error && <div className="ops-error" role="alert"><LockKeyhole size={16} />{error}</div>}
        <label className="ops-field">Correo administrador<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="ops-field">Contraseña<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <button type="submit" className="ops-button ops-button-dark" disabled={busy}>{busy ? "Validando…" : <>Iniciar sesión <ArrowRight size={16} /></>}</button>
        <p className="ops-login-note">Sin registro público · Administrado por Rekov Systems</p>
      </form></section>
    </main>
  );
}
