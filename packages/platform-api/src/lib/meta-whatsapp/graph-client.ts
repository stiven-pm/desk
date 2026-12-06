import type { Env } from "../../types";

export type GraphErrorBody = {
  error?: {
    message?: string;
    type?: string;
    code?: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
};

export type GraphResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; code?: number; subcode?: number; raw?: string };

export function metaGraphVersion(env: Env): string {
  return (env.META_GRAPH_VERSION ?? "v26.0").trim() || "v26.0";
}

export function metaGraphBaseUrl(env: Env): string {
  return `https://graph.facebook.com/${metaGraphVersion(env)}`;
}

export async function metaGraphFetch<T = Record<string, unknown>>(
  env: Env,
  args: {
    accessToken: string;
    path: string;
    method?: "GET" | "POST" | "DELETE";
    body?: Record<string, unknown>;
  },
): Promise<GraphResult<T>> {
  const base = metaGraphBaseUrl(env);
  const path = args.path.replace(/^\//, "");
  const url = `${base}/${path}`;
  const init: RequestInit = {
    method: args.method ?? "GET",
    headers: {
      Authorization: `Bearer ${args.accessToken}`,
      "Content-Type": "application/json",
    },
  };
  if (args.body && (args.method ?? "GET") !== "GET") {
    init.body = JSON.stringify(args.body);
  }
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "network_error";
    return { ok: false, error: msg };
  }
  const raw = await res.text();
  let parsed: unknown = {};
  if (raw) {
    try {
      parsed = JSON.parse(raw) as unknown;
    } catch {
      parsed = { raw };
    }
  }
  if (!res.ok) {
    const err = parsed as GraphErrorBody;
    const message =
      err.error?.message?.trim() ||
      `graph_http_${res.status}`;
    return {
      ok: false,
      error: message,
      code: err.error?.code,
      subcode: err.error?.error_subcode,
      raw: raw.slice(0, 2000),
    };
  }
  return { ok: true, data: parsed as T };
}