import { PLAN_LIMITS, type PlanSlug } from "./plans";

/** Legacy internal RAG metering retained while migrating the usage schema. */
export const RAG_METERING_CREDITS_PER_MESSAGE = 3;

/**
 * Canonical metering (must match runtime + platform-api usage.ts / do-usage.ts).
 *
 * - monthlyMessages limit → usage_counters.messages_count (+1 per visitor user turn)
 * - monthlyAiCredits is legacy telemetry only; no AI credit limit or wallet billing.
 */

/** Product copy: messages are not metered for billing. */
export const METER_VISITOR_MESSAGES_LABEL = "Mensajes ilimitados";

/** Short label for processing quota (Spanish). */
export const METER_PROCESSING_CREDITS_LABEL = "Uso de IA del proveedor conectado";

/** Copy shown in pricing FAQ and buyer-facing surfaces only — lenguaje de producto, sin implementación. */
export const USAGE_METERING_COPY = {
  visitorMessage: "Todos los planes incluyen mensajes ilimitados.",
  processingCredit: "Desk no vende créditos de IA ni cobra por modelo.",
  ragPerMessage: "El uso de IA y documentos se procesa con el proveedor que conectes.",
  twoLimits: "No hay cobro por mensaje ni por crédito de IA.",
  notConversationBilling: "Desk cobra por la infraestructura y las capacidades del plan.",
} as const;

/** Rough planning: typical credits per visitor message (chat + RAG), not a guarantee. */
export const TYPICAL_CREDITS_PER_VISITOR_MESSAGE = {
  light: 8,
  typical: 14,
  heavy: 28,
} as const;

export function estimateCreditsForVisitorMessages(
  messageCount: number,
  profile: keyof typeof TYPICAL_CREDITS_PER_VISITOR_MESSAGE = "typical",
): number {
  const per = TYPICAL_CREDITS_PER_VISITOR_MESSAGE[profile];
  return messageCount * (per + RAG_METERING_CREDITS_PER_MESSAGE);
}

/** Illustrative chats/month if each chat has `messagesPerChat` visitor turns. */
export function illustrativeChatsPerMonth(
  plan: PlanSlug,
  messagesPerChat = 5,
): number {
  const cap = PLAN_LIMITS[plan].monthlyMessages;
  return Math.floor(cap / Math.max(1, messagesPerChat));
}
