export function Shell({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={["shell", className].filter(Boolean).join(" ")}>{children}</div>;
}

export function ShellBand({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={["shell-band", className].filter(Boolean).join(" ")}>{children}</div>;
}

export function DashboardShell({
  children,
  className = "",
  /** Ocupa el alto bajo la nav; solo bandeja y vistas tipo app de altura fija. */
  workspace = false,
}: {
  children: React.ReactNode;
  className?: string;
  workspace?: boolean;
}) {
  return (
    <main
      className={[
        "shell-dashboard py-6 text-sm lg:py-8 pb-safe",
        workspace ? "flex min-h-0 flex-1 flex-col" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </main>
  );
}
