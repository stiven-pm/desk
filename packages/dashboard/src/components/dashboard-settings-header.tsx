"use client";

import Link from "next/link";
import { DashboardProfileMenu } from "@/components/dashboard-profile-menu";

/** Cabecera de la vista de configuración (sin tabs del panel). */
export function DashboardSettingsHeader() {
  return (
    <header className="nav-dark" aria-label="Configuración">
      <div className="shell flex items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Link
          href="/dashboard/metrics"
          className="shrink-0 text-sm font-medium text-[var(--desk-muted)] transition-colors hover:text-white"
        >
          ← Volver
        </Link>
        <span className="hidden text-white/20 sm:inline" aria-hidden>
          |
        </span>
        <p className="truncate text-sm font-semibold text-white">Configuración</p>
      </div>
      <DashboardProfileMenu variant="dark" />
      </div>
    </header>
  );
}
