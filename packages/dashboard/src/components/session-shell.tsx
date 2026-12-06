import Link from "next/link";
import { MarketingBrand } from "@/components/marketing-brand";
import { Shell } from "@/components/shell";

/** Chrome for logged-in flows outside the dashboard layout (onboarding, billing). */
export function SessionShell({
  children,
  eyebrow = "Tu cuenta Desk",
}: {
  children: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="desk-grain min-h-screen bg-[var(--background)]">
      <header className="nav-dark">
        <Shell className="flex h-14 items-center justify-between gap-4">
          <MarketingBrand href="/dashboard" />
          <p className="text-sm text-[var(--desk-muted)]">{eyebrow}</p>
        </Shell>
      </header>
      <main>{children}</main>
    </div>
  );
}