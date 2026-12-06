"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Building2, CheckCircle2, Plus, Search, Users } from "lucide-react";
import { ORG_TIMEZONE_OPTIONS } from "@chatbot/domain";
import { OpsShell } from "@/components/ops-shell";
import { opsApi } from "@/lib/api";
import { humanizeApiError } from "@/lib/errors";

type Org = {
  id: string;
  name: string;
  slug: string;
  plan_slug: string;
  status: string;
  messages_count: number;
};

export default function OpsOrgsPage() {
  const [orgs, setOrgs] = useState<Org[]>([]);
  const [name, setName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [timezone, setTimezone] = useState("America/Bogota");
  const [inviteUrl, setInviteUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!localStorage.getItem("ops_token")) {
      window.location.href = "/";
      return;
    }
    opsApi<{ orgs: Org[] }>("/v1/ops/orgs")
      .then((d) => setOrgs(d.orgs))
      .catch((err) => {
        if (err instanceof Error && err.message.includes("NEXT_PUBLIC_API_URL")) {
          setError(err.message);
          setLoading(false);
          return;
        }
        localStorage.removeItem("ops_token");
        window.location.href = "/";
      })
      .finally(() => setLoading(false));
  }, []);

  async function createOrg(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInviteUrl(null);
    try {
      const data = await opsApi<{ inviteUrl: string }>("/v1/ops/orgs", {
        method: "POST",
        body: JSON.stringify({ name, adminEmail, status: "invited", timezone }),
      });
      setInviteUrl(data.inviteUrl);
      const list = await opsApi<{ orgs: Org[] }>("/v1/ops/orgs");
      setOrgs(list.orgs);
      setName("");
      setAdminEmail("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : humanizeApiError("request_failed"),
      );
    }
  }

  async function setOrgStatus(orgId: string, status: "active" | "suspended") {
    await opsApi(`/v1/ops/orgs/${orgId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    const list = await opsApi<{ orgs: Org[] }>("/v1/ops/orgs");
    setOrgs(list.orgs);
  }

  const activeCount = orgs.filter((org) => org.status === "active").length;
  const pendingCount = orgs.filter((org) => org.status === "invited").length;
  const filteredOrgs = orgs.filter((org) => `${org.name} ${org.slug} ${org.plan_slug} ${org.status}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <OpsShell>
      <main className="ops-page">
        <div className="ops-page-head"><div><p className="ops-eyebrow">GESTIÓN COMERCIAL</p><h1>Empresas</h1><p className="ops-page-subtitle">Administra los negocios, sus accesos y su actividad en Desk.</p></div><a href="#crear-empresa" className="ops-primary-link"><Plus size={16} /> Crear empresa</a></div>
        <section className="ops-stat-grid">
          <article className="ops-stat-card"><div className="ops-stat-top">Empresas registradas<span><Building2 size={15} /></span></div><strong>{orgs.length}</strong><small>Negocios en la plataforma</small></article>
          <article className="ops-stat-card"><div className="ops-stat-top">Acceso habilitado<span><CheckCircle2 size={15} /></span></div><strong>{activeCount}</strong><small>Empresas activas</small></article>
          <article className="ops-stat-card"><div className="ops-stat-top">Invitaciones pendientes<span><Users size={15} /></span></div><strong>{pendingCount}</strong><small>Esperando primer acceso</small></article>
        </section>
        <form
          id="crear-empresa"
          onSubmit={createOrg}
          className="ops-create-card"
        >
          <div className="ops-create-heading"><div><h2>Crear y habilitar empresa</h2><p>Prepara su espacio e invita a la persona responsable.</p></div><span className="ops-create-icon"><Plus size={17} /></span></div>
          <div className="ops-create-fields">
          <input
            className="rounded-[var(--ops-radius)] border border-[var(--ops-border)] px-3 py-2 text-sm"
            placeholder="Nombre empresa"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <input
            type="email"
            className="rounded-[var(--ops-radius)] border border-[var(--ops-border)] px-3 py-2 text-sm"
            placeholder="Email del owner"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            required
          />
          <select
            className="rounded-[var(--ops-radius)] border border-[var(--ops-border)] px-3 py-2 text-sm"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
          >
            {ORG_TIMEZONE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="ops-create-submit"
          >
            Crear e invitar <Plus size={15} />
          </button>
          </div>
        </form>
        {inviteUrl && (
          <p className="ops-invite-result">
            Invitación:{" "}
            <a className="underline text-[var(--ops-ink)]" href={inviteUrl}>
              {inviteUrl}
            </a>
          </p>
        )}
        {error && (
          <p className="mt-3 text-sm text-[oklch(0.45_0.15_25)]" role="alert">
            {error}
          </p>
        )}
        <div className="ops-list-head"><div><h2>Todos los negocios</h2><p>Estado de las empresas y actividad reciente.</p></div><label className="ops-search"><Search size={15} /><input placeholder="Buscar empresa" value={search} onChange={(event) => setSearch(event.target.value)} /></label></div>
        {loading ? (
          <p className="mt-8 text-sm text-[var(--ops-muted)]">Cargando…</p>
        ) : (
          <div className="ops-table-wrap">
            <table className="ops-org-table w-full min-w-[720px] text-left text-sm">
              <thead>
                <tr className="border-b text-xs text-[var(--ops-muted)]">
                  <th className="py-2 pr-4">Empresa</th>
                  <th className="py-2 pr-4">Mensajes procesados</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody>
                {filteredOrgs.map((o) => (
                  <tr key={o.id} className="border-b border-[var(--ops-border)]">
                    <td className="py-3 pr-4">
                      <Link href={`/orgs/${o.id}`} className="font-medium underline-offset-2 hover:underline">
                        {o.name}
                      </Link>
                        <span className={`ops-status ${o.status === "active" ? "is-active" : o.status === "suspended" ? "is-suspended" : "is-pending"}`}>
                          <i />{o.status === "active" ? "Activa" : o.status === "suspended" ? "Suspendida" : "Invitada"}
                      </span>
                    </td>
                    <td className="tabular-nums">{o.messages_count.toLocaleString("es")}</td>
                    <td className="text-right">
                      {o.status !== "active" ? (
                        <button
                          type="button"
                          className="ops-row-action enable"
                          onClick={() => setOrgStatus(o.id, "active")}
                        >
                          Habilitar
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="ops-row-action suspend"
                          onClick={() => setOrgStatus(o.id, "suspended")}
                        >
                          Suspender
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {filteredOrgs.length === 0 && (
              <p className="ops-empty">{search ? "No encontramos empresas con esa búsqueda." : "Aún no hay empresas. Crea la primera para comenzar."}</p>
            )}
          </div>
        )}
      </main>
    </OpsShell>
  );
}
