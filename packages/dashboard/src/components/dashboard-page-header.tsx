export function DashboardPageHeader({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="mb-6 shrink-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <span className="marketing-kicker">Panel</span>
          <h1 className="font-display mt-1.5 text-xl leading-tight tracking-tight text-[var(--desk-ink)] sm:text-2xl">
            {title}
          </h1>
          {meta ? <p className="mt-1 text-sm text-[var(--muted)]">{meta}</p> : null}
        </div>
        {children ? (
          <div className="flex min-w-0 flex-wrap items-center gap-2 sm:max-w-[50%] sm:justify-end">
            {children}
          </div>
        ) : null}
      </div>
    </header>
  );
}
