import { NextResponse, type NextRequest } from "next/server";

const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "https://desk.rekov.co";
const APP_HOST = new URL(APP_URL).hostname.toLowerCase();
const OPS_URL = process.env.NEXT_PUBLIC_OPS_APP_URL ?? "https://control.desk.rekov.co";
const OPS_ORIGIN = new URL(OPS_URL).origin;
const RESERVED = new Set(["www", "api", "admin", "control", "test"]);

function tenantSlug(host: string): string | null {
  const suffix = `.${APP_HOST}`;
  if (!host.endsWith(suffix)) return null;
  const slug = host.slice(0, -suffix.length);
  if (!slug || slug.includes(".") || RESERVED.has(slug)) return null;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
}

export function middleware(request: NextRequest) {
  const requestHost = request.nextUrl.hostname.toLowerCase();
  const path = request.nextUrl.pathname;
  if (requestHost === APP_HOST && path.startsWith("/dashboard/ops")) {
    const legacyPath = path.slice("/dashboard/ops".length);
    const destination = legacyPath === "" || legacyPath === "/login" ? "/" : legacyPath;
    return NextResponse.redirect(
      new URL(`${destination}${request.nextUrl.search}`, OPS_ORIGIN),
    );
  }

  const slug = tenantSlug(requestHost);
  if (!slug) return NextResponse.next();

  if (path === "/login" || path.startsWith("/dashboard")) {
    return NextResponse.redirect(new URL(`${path}${request.nextUrl.search}`, APP_URL));
  }

  let destination: string | null = null;
  if (path === "/") destination = `/${encodeURIComponent(slug)}`;
  else if (path === "/chat" || path === "/chat/") {
    destination = `/chat/${encodeURIComponent(slug)}`;
  }
  if (!destination) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = destination;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/).*)"],
};
