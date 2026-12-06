import { recordOpsSignal } from "./ops-telemetry";
import type { DeskTraceEnv, DeskTraceScope } from "./desk-trace";

/** Cloudflare Observability cobra GB en console → usa D1 + DESK_CONSOLE_LOG. */
export type DeskLogSinkEnv = DeskTraceEnv & {
  DESK_CONSOLE_LOG?: string;
  DESK_DEBUG_D1?: string;
  DB?: D1Database;
};

export type DeskConsoleLogMode = "off" | "errors" | "all";

export function deskConsoleLogMode(env: DeskLogSinkEnv | undefined): DeskConsoleLogMode {
  const v = env?.DESK_CONSOLE_LOG?.trim().toLowerCase();
  if (v === "0" || v === "off" || v === "false") return "off";
  if (v === "all" || v === "true") return "all";
  if (v === "errors" || v === "error") return "errors";
  return "off";
}

export function deskDebugD1Enabled(env: DeskLogSinkEnv | undefined): boolean {
  return env?.DESK_DEBUG_D1?.trim() === "1";
}

export function deskShouldConsoleLog(
  env: DeskLogSinkEnv | undefined,
  severity: "info" | "error",
): boolean {
  const mode = deskConsoleLogMode(env);
  if (mode === "all") return true;
  if (mode === "errors") return severity === "error";
  return false;
}

export function deskLogToD1(
  env: DeskLogSinkEnv | undefined,
  input: {
    code: string;
    category: "llm" | "agent";
    severity: "info" | "warn" | "error";
    summary: string;
    scope?: DeskTraceScope & { orgId?: string };
    detail?: Record<string, unknown>;
  },
): void {
  if (!deskDebugD1Enabled(env) || !env?.DB) return;
  void recordOpsSignal(env.DB, {
    severity: input.severity,
    category: input.category,
    code: input.code,
    summary: input.summary,
    orgId: input.scope?.orgId ?? null,
    botId: input.scope?.botId ?? null,
    conversationId: input.scope?.conversationId ?? null,
    detail: input.detail,
  });
}