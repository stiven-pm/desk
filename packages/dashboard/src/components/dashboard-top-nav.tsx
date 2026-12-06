"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MarketingBrand } from "@/components/marketing-brand";
import { DashboardProfileMenu } from "@/components/dashboard-profile-menu";
import { Shell } from "@/components/shell";
import { useNativeInventory } from "@/lib/use-native-inventory";
import { useMemberAccess } from "@/lib/member-access-context";
import {
  canOpenBilling,
  canOpenMetrics,
  canOpenPanel,
  canOpenSettings,
  hasCapability,
} from "@/lib/member-access-ui";

type NavTab = {
  href: string;
  label: string;
  isActive: (p: string) => boolean;
};

const BASE_TABS: NavTab[] = [
  {
    href: "/dashboard/metrics",
    label: "Inicio",
    isActive: (p: string) => p === "/dashboard/metrics" || p === "/dashboard",
  },
  {
    href: "/dashboard/panel",
    label: "Bandeja",
    isActive: (p: string) =>
      p === "/dashboard/panel" ||
      p === "/dashboard/documents" ||
      p.startsWith("/dashboard/bots"),
  },
  {
    href: "/dashboard/billing",
    label: "Uso",
    isActive: (p: string) => p === "/dashboard/billing",
  },
  {
    href: "/dashboard/configuracion",
    label: "Config",
    isActive: (p: string) => p === "/dashboard/configuracion",
  },
];

export function DashboardTopNav() {
  const pathname = usePathname() ?? "";
  const { enabled: inventoryOn } = useNativeInventory();
  const member = useMemberAccess();

  let tabs: NavTab[] = [...BASE_TABS];
  if (inventoryOn && (hasCapability(member, "knowledge") || member.role === "owner" || member.role === "admin")) {
    tabs = [
      ...tabs.slice(0, 2),
      {
        href: "/dashboard/products",
        label: "Catálogo",
        isActive: (p: string) => p === "/dashboard/products",
      },
      {
        href: "/dashboard/orders",
        label: "Ventas",
        isActive: (p: string) => p === "/dashboard/orders",
      },
      ...tabs.slice(2),
    ];
  }

  tabs = tabs.filter((tab) => {
    if (tab.href === "/dashboard/metrics") return canOpenMetrics(member);
    if (tab.href === "/dashboard/panel") return canOpenPanel(member);
    if (tab.href === "/dashboard/billing") return canOpenBilling(member);
    if (tab.href === "/dashboard/configuracion") return canOpenSettings(member);
    return true;
  });

  return (
    <header className="nav-dark sticky top-0 z-40" aria-label="Navegación del panel">
      <Shell className="flex items-center gap-3 py-2.5 md:gap-4 md:py-3">
        <MarketingBrand href="/dashboard/metrics" tone="dark" />
        <nav className="nav-scroll flex min-w-0 flex-1 items-center gap-0.5">
          {tabs.map((tab) => {
            const active = tab.isActive(pathname);
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={[
                  "relative shrink-0 rounded-md px-2.5 py-1.5 text-sm transition-colors sm:px-3",
                  active
                    ? "font-semibold text-white"
                    : "font-medium text-[var(--desk-muted)] hover:bg-white/5 hover:text-white",
                ].join(" ")}
              >
                {tab.label}
                {active ? (
                  <span
                    className="absolute inset-x-2 -bottom-2.5 h-0.5 rounded-full bg-[var(--signal)]"
                    aria-hidden
                  />
                ) : null}
              </Link>
            );
          })}
        </nav>
        <DashboardProfileMenu variant="dark" />
      </Shell>
    </header>
  );
}
