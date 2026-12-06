import { PLAN_LIMITS, planFromSlug, type PlanSlug } from "@chatbot/domain";
import type { Env } from "../../types";
import { getUsage } from "../usage";

export async function effectiveMonthlyMessageLimit(
  env: Env,
  orgId: string,
): Promise<number> {
  const row = await env.DB.prepare(
    `SELECT plan_slug FROM orgs WHERE id = ?`,
  )
    .bind(orgId)
    .first<{ plan_slug: string }>();
  if (!row) return PLAN_LIMITS.trial.monthlyMessages;
  const plan = planFromSlug(row.plan_slug as PlanSlug);
  return PLAN_LIMITS[plan].monthlyMessages;
}

export async function assertWhatsAppOutboundAllowed(
  env: Env,
  orgId: string,
  planSlug: PlanSlug,
  delta = 1,
): Promise<{ ok: true } | { ok: false; code: string }> {
  const limit = await effectiveMonthlyMessageLimit(env, orgId);
  const usage = await getUsage(env, orgId);
  if (limit > 0 && usage.messagesCount + delta > limit) {
    return { ok: false, code: "monthly_outbound_limit_exceeded" };
  }
  return { ok: true };
}
