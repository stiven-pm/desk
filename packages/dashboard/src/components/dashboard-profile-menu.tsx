"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { clearSession } from "@/lib/auth-session";
import { useMemberAccess } from "@/lib/member-access-context";
import { canOpenSettings } from "@/lib/member-access-ui";

type AccountSummary = {
  org: { name: string } | null;
};

export function DashboardProfileMenu({ variant = "light" }: { variant?: "light" | "dark" }) {
  const dark = variant === "dark";
  const member = useMemberAccess();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [orgName, setOrgName] = useState<string>("Mi empresa");
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<AccountSummary>("/v1/admin/account")
      .then((d) => {
        if (d.org?.name) setOrgName(d.org.name);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  function signOut() {
    clearSession();
    router.replace("/login?logout=1");
  }

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={[
          "flex max-w-[10rem] items-center gap-1.5 truncate rounded-md border px-2.5 py-1.5 text-xs font-medium sm:max-w-[14rem]",
          dark
            ? "border-[var(--desk-border)] text-[var(--desk-white)] hover:bg-white/10"
            : "border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--muted-bg)]",
        ].join(" ")}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="truncate">{orgName}</span>
        <svg
          className="size-3.5 shrink-0 opacity-70"
          viewBox="0 0 20 20"
          fill="currentColor"
          aria-hidden
        >
          <path
            fillRule="evenodd"
            d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.06 1.06l-4.24 4.25a.75.75 0 01-1.06 0L5.21 8.29a.75.75 0 01.02-1.08z"
            clipRule="evenodd"
          />
        </svg>
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 z-50 mt-1 min-w-[11rem] rounded-md border border-[var(--border)] bg-[var(--card)] py-1 shadow-md"
        >
          <p className="px-3 py-2 text-xs font-semibold text-[var(--foreground)] truncate">
            {orgName}
          </p>
          <hr className="border-[var(--border)]" />
          {canOpenSettings(member) ? (
            <Link
              href="/dashboard/configuracion"
              role="menuitem"
              className="block px-3 py-2 text-sm text-[var(--foreground)] hover:bg-[var(--muted-bg)]"
              onClick={() => setOpen(false)}
            >
              Configuración
            </Link>
          ) : null}
          <button
            type="button"
            role="menuitem"
            className="block w-full px-3 py-2 text-left text-sm text-[var(--foreground)] hover:bg-[var(--muted-bg)]"
            onClick={signOut}
          >
            Cerrar sesión
          </button>
        </div>
      ) : null}
    </div>
  );
}
