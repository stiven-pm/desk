import type { Env } from "../types";

export function isPublicOriginAllowed(
  env: Env,
  allowedOrigins: string[],
  origin: string,
): boolean {
  if (!origin) return true;
  const normalized = origin.replace(/\/$/, "");
  if (allowedOrigins.some((o) => o.replace(/\/$/, "") === normalized)) {
    return true;
  }
  const appUrl = env.APP_URL?.trim().replace(/\/$/, "");
  if (appUrl && normalized === appUrl) return true;
  if (appUrl) {
    try {
      const base = new URL(appUrl);
      const candidate = new URL(normalized);
      const suffix = `.${base.hostname}`;
      const tenantLabel = candidate.hostname.endsWith(suffix)
        ? candidate.hostname.slice(0, -suffix.length)
        : "";
      if (
        candidate.protocol === base.protocol &&
        tenantLabel.length > 0 &&
        !tenantLabel.includes(".") &&
        /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tenantLabel)
      ) return true;
    } catch {
      // Invalid origins remain denied.
    }
  }
  return false;
}
