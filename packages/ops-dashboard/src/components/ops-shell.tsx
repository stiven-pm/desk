"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, Building2, LayoutDashboard, LogOut, Menu } from "lucide-react";
import { useState } from "react";

const NAV = [
  { href: "/metrics", label: "Resumen", icon: LayoutDashboard },
  { href: "/orgs", label: "Empresas", icon: Building2 },
  { href: "/health", label: "Salud de plataforma", icon: Activity },
] as const;

export function OpsShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "";
  const [menuOpen, setMenuOpen] = useState(false);
  function logout() {
    localStorage.removeItem("ops_token");
    window.location.href = "/";
  }
  return (
    <div className="ops-layout">
      {menuOpen && <button className="ops-backdrop" aria-label="Cerrar menú" onClick={() => setMenuOpen(false)} />}
      <aside className={`ops-sidebar ${menuOpen ? "is-open" : ""}`}>
        <Link href="/metrics" className="ops-brand" onClick={() => setMenuOpen(false)}>
          <span className="ops-mark">D</span><span><strong>Desk</strong><small>by Rekov Systems</small></span>
        </Link>
        <p className="ops-nav-label">PLATAFORMA</p>
        <nav className="ops-nav">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || (href !== "/metrics" && pathname.startsWith(href));
            return <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`ops-nav-item ${active ? "active" : ""}`} onClick={() => setMenuOpen(false)}><Icon size={17} strokeWidth={1.8} /><span>{label}</span></Link>;
          })}
        </nav>
        <div className="ops-sidebar-bottom">
          <p>Administración de negocios y accesos de Desk.</p>
          <div className="ops-profile"><span className="ops-avatar">R</span><span><strong>Rekov Systems</strong><small>Administración</small></span></div>
          <button type="button" className="ops-logout" onClick={logout}><LogOut size={15} />Cerrar sesión</button>
        </div>
      </aside>
      <div className="ops-main">
        <header className="ops-topbar">
          <div className="ops-crumb"><button className="ops-menu-button" onClick={() => setMenuOpen(true)} aria-label="Abrir menú"><Menu size={20} /></button><span>Desk</span><i>/</i><strong>{NAV.find((n) => pathname === n.href || (n.href !== "/metrics" && pathname.startsWith(n.href)))?.label ?? "Resumen"}</strong></div>
          <div className="ops-top-right"><span className="ops-online"><i /> Plataforma activa</span><span className="ops-top-divider" /><span className="ops-top-user"><strong>Rekov Systems</strong><small>Control de plataforma</small></span></div>
        </header>
        {children}
      </div>
    </div>
  );
}
