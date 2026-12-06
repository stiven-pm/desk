import Link from "next/link";
import { Suspense } from "react";
import { MarketingAuthRedirect } from "@/components/marketing-auth-redirect";
import { MarketingBrand } from "@/components/marketing-brand";
import { MarketingNav } from "@/components/marketing-nav";
import { MarketingGuideChat } from "@/components/marketing-guide-chat";
import { Shell } from "@/components/shell";

export function MarketingShell({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[var(--desk-white)]">
      <Suspense fallback={null}>
        <MarketingAuthRedirect />
      </Suspense>
      <header className="nav-dark sticky top-0 z-40">
        <Shell><MarketingNav /></Shell>
      </header>
      <main>{children}</main>
      <footer className="border-t border-[var(--line)] bg-[var(--card)] py-10">
        <Shell className="flex flex-col gap-5 text-sm text-[var(--muted)] md:flex-row md:items-center md:justify-between">
          <MarketingBrand tone="light" />
          <p>
            <Link href="/privacidad" className="underline underline-offset-2 hover:text-[var(--foreground)]">
              Privacidad
            </Link>
            {" · "}
            <Link href="/terminos" className="underline underline-offset-2 hover:text-[var(--foreground)]">
              Términos
            </Link>
            {" · "}
            <Link href="/legal" className="underline underline-offset-2 hover:text-[var(--foreground)]">
              Legal
            </Link>
            {" · "}
            <a href="mailto:contact@rekov.co" className="underline underline-offset-2 hover:text-[var(--foreground)]">
              contact@rekov.co
            </a>
          </p>
        </Shell>
      </footer>
      <MarketingGuideChat />
    </div>
  );
}
