"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { clearOpsSession, hasOpsSession } from "@/lib/ops-session";

const NAV = [
  { href: "/dashboard/ops/metrics", label: "Métricas" },
  { href: "/dashboard/ops/health", label: "Salud" },
  { href: "/dashboard/ops/orgs", label: "Empresas" },
] as const;

const MARK = "/brand/desk-mark-white.jpg";

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";

  function logout() {
    clearOpsSession();
    window.location.href = "/dashboard/ops/login";
  }

  return (
    <div className="ops-layout min-h-screen">
      <aside className="ops-sidebar">
        <Link href="/dashboard/ops/metrics" className="ops-brand" aria-label="Desk Control">
          <img src={MARK} alt="" width={34} height={34} decoding="async" />
          <span><strong>Desk</strong><small>CONTROL DE PLATAFORMA</small></span>
        </Link>
        <div className="ops-nav-label">REKOV SYSTEMS</div>
        <nav className="ops-nav">
            {NAV.map((n) => {
              const active =
                pathname === n.href ||
                (n.href !== "/dashboard/ops/metrics" && pathname.startsWith(n.href));
              return (
                <Link
                  key={n.href}
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={[
                    "ops-nav-link",
                    active
                      ? "is-active"
                      : "",
                  ].join(" ")}
                >
                  {n.label}
                  {active ? (
                    <span className="ops-active-mark" aria-hidden />
                  ) : null}
                </Link>
              );
            })}
        </nav>
        <div className="ops-sidebar-bottom">
          <span className="ops-status"><i /> Sistema activo</span>
          <button
            type="button"
            onClick={logout}
            className="ops-logout"
          >
            Salir
          </button>
        </div>
      </aside>
      <div className="ops-main">
        <header className="ops-topbar"><span>Centro de control <b>/ {NAV.find((n) => pathname.startsWith(n.href))?.label ?? "Desk"}</b></span><span className="ops-topbar-tag">REKOV SYSTEMS</span></header>
        <div className="ops-content">{children}</div>
      </div>
    </div>
  );
}

export function useOpsAuthRedirect(): void {
  if (typeof window === "undefined") return;
  if (!hasOpsSession()) {
    window.location.href = "/dashboard/ops/login";
  }
}
