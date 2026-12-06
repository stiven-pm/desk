export type PlanSlug = "trial" | "starter" | "growth" | "business";

export type PaidPlanSlug = Exclude<PlanSlug, "trial">;

export interface PlanLimits {
  slug: PlanSlug;
  /** Legacy telemetry field; not sold or enforced as plan credit. */
  monthlyAiCredits: number;
  /** 0 means unlimited. */
  monthlyMessages: number;
  /** Facturas electrónicas incluidas por periodo. Cupo solo para Growth/Business. */
  monthlyInvoiceDocuments: number;
  /** Included panel users (owner counts toward the limit). */
  maxSeats: number;
  maxRagSources: number;
  maxOriginsPerBot: number;
  maxHttpToolsPerBot: number;
  maxMcpServersPerBot: number;
  /** MCP tools materialized in D1 catalog (not sent all to LLM). */
  maxMcpToolsMaterializedPerBot: number;
  maxConnectorsPerBot: number;
  maxOrgWebhooks: number;
  logRetentionDays: number;
  /** Shell / Computer dedicado (cola Enterprise, plan Business). */
  enterpriseShell: boolean;
}

/**
 * Planes diferencian volumen y capacidades. IA usa la cuenta del tenant.
 */
export const PLAN_LIMITS: Record<PlanSlug, PlanLimits> = {
  trial: {
    slug: "trial",
    monthlyAiCredits: 0,
    monthlyMessages: 0,
    monthlyInvoiceDocuments: 0,
    maxSeats: 1,
    maxRagSources: 5,
    maxOriginsPerBot: 1,
    maxHttpToolsPerBot: 6,
    maxMcpServersPerBot: 1,
    maxMcpToolsMaterializedPerBot: 32,
    maxConnectorsPerBot: 2,
    maxOrgWebhooks: 1,
    logRetentionDays: 14,
    enterpriseShell: false,
  },
  starter: {
    slug: "starter",
    monthlyAiCredits: 0,
    monthlyMessages: 0,
    monthlyInvoiceDocuments: 0,
    maxSeats: 3,
    maxRagSources: 20,
    maxOriginsPerBot: 3,
    maxHttpToolsPerBot: 12,
    maxMcpServersPerBot: 2,
    maxMcpToolsMaterializedPerBot: 64,
    maxConnectorsPerBot: 5,
    maxOrgWebhooks: 3,
    logRetentionDays: 30,
    enterpriseShell: false,
  },
  growth: {
    slug: "growth",
    monthlyAiCredits: 0,
    monthlyMessages: 0,
    monthlyInvoiceDocuments: 100,
    maxSeats: 10,
    maxRagSources: 40,
    maxOriginsPerBot: 0,
    maxHttpToolsPerBot: 24,
    maxMcpServersPerBot: 4,
    maxMcpToolsMaterializedPerBot: 128,
    maxConnectorsPerBot: 10,
    maxOrgWebhooks: 5,
    logRetentionDays: 60,
    enterpriseShell: false,
  },
  business: {
    slug: "business",
    monthlyAiCredits: 0,
    monthlyMessages: 0,
    monthlyInvoiceDocuments: 500,
    maxSeats: 35,
    maxRagSources: 120,
    maxOriginsPerBot: 0,
    maxHttpToolsPerBot: 48,
    maxMcpServersPerBot: 8,
    maxMcpToolsMaterializedPerBot: 256,
    maxConnectorsPerBot: 20,
    maxOrgWebhooks: 10,
    logRetentionDays: 90,
    enterpriseShell: true,
  },
};

export function planAllowsEnterpriseShell(limits: PlanLimits): boolean {
  return limits.enterpriseShell;
}

export function planFromSlug(slug: string): PlanSlug {
  if (slug === "trial" || slug === "starter" || slug === "growth" || slug === "business") {
    return slug;
  }
  return "starter";
}

export function isPaidPlanSlug(slug: string): slug is PaidPlanSlug {
  return slug === "starter" || slug === "growth" || slug === "business";
}

/** Integraciones en vivo (HTTP, MCP, conectores) — disponibles en todos los planes (límites numéricos en PLAN_LIMITS). */
export function planAllowsIntegrations(limits: PlanLimits): boolean {
  return (
    limits.maxHttpToolsPerBot > 0 ||
    limits.maxMcpServersPerBot > 0 ||
    limits.maxConnectorsPerBot > 0
  );
}
