import Link from "next/link";

export function MarketingBrand({
  href = "/",
  tone = "dark",
}: {
  href?: string;
  tone?: "dark" | "light";
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-2.5 font-display text-[1.35rem] font-bold tracking-tight ${
        tone === "dark" ? "text-white" : "text-[var(--desk-ink)]"
      }`}
    >
      <span className="marketing-brand-mark" aria-hidden>
        D
      </span>
      Desk
    </Link>
  );
}