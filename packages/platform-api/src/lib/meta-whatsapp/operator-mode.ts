import type { Env } from "../../types";

export function whatsAppOperatorModeEnabled(env: Env): boolean {
  return (env.WHATSAPP_OPERATOR_MODE ?? "").trim() === "1";
}