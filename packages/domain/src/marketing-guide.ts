import {
  AVAILABILITY_LINE,
  INTEGRATIONS_SETUP_LINE,
  PLAN_MARKETING,
  PRICING_FAQ,
  PRICING_PRODUCT_LINE,
  TEAM_SEATS_LINE,
} from "./marketing";
import { PUBLIC_BUYER_FAQ } from "./public-buyer-faq";
import { TRIAL_DURATION_DAYS, TRIAL_MARKETING_LINE } from "./trial";

/**
 * Modelo del widget público de marketing (diálogo corto, sin tools).
 */
/** El widget público conserva su configuración de plataforma separada de los tenants. */
export const DEFAULT_MARKETING_GUIDE_LLM_MODEL =
  "@cf/deepseek-ai/deepseek-v4.1-flash-1017";

/** Instrucciones fijas del rol (separadas de la base de conocimiento). */
export function buildMarketingGuideInstructions(): string {
  return [
    "Eres el asistente de marketing de Desk en desk.rekov.co.",
    "Respondes en español, tono cercano y directo.",
    "Solo puedes usar la BASE DE CONOCIMIENTO del siguiente mensaje de sistema.",
    "No tienes acceso a cuentas, conversaciones ni datos de clientes.",
    "Si preguntan por su cuenta o incidente concreto: contact@rekov.co.",
    "Si no está en la base: di que no lo sabes y sugiere /preguntas, /pricing, /register o contact@rekov.co.",
    "No inventes precios, límites, integraciones ni fechas.",
    "Máximo ~100 palabras por respuesta.",
    "No menciones nombres de modelos de IA, infra interna ni frases de implementación (código, runtime, wallet, visitante técnico). Explica que cada cliente conecta y paga su proveedor de IA.",
  ].join(" ");
}

/** Base de conocimiento estática (producto, requisitos, planes, FAQs). */
export function buildMarketingGuideContext(): string {
  const plans = PLAN_MARKETING.map(
    (p) =>
      `${p.name} ($${p.priceUsd}/mes): ${p.tagline}. Para: ${p.forWho}. Incluye: ${p.highlights.join("; ")}. Nota: ${p.overageNote}`,
  ).join("\n");

  const pricingFaq = PRICING_FAQ.map((f) => `P: ${f.q}\nR: ${f.a}`).join("\n\n");

  const buyerFaq = PUBLIC_BUYER_FAQ.map((f) => `P: ${f.q}\nR: ${f.a}`).join("\n\n");

  return [
    "## Quiénes somos",
    "Desk es un producto de Rekov Systems S.A.S. (Colombia). Sitio: desk.rekov.co. Soporte comercial: contact@rekov.co. Privacidad: privacy@rekov.co.",
    "",
    "## Qué hace Desk",
    PRICING_PRODUCT_LINE,
    "Chat web hosted (y/o widget), asistente con documentos PDF, catálogo/checkout nativo opcional, bandeja humana, panel con equipo y permisos, integraciones opcionales a ERP/tienda/API con setup inicial incluido en planes de pago.",
    "No operamos WhatsApp ni voz como canal de Desk hoy.",
    "",
    "## Para quién",
    "Negocios que reciben muchas preguntas repetidas en la web (precios, políticas, stock, pedidos) y quieren responder 24/7 con sus datos.",
    "",
    "## Qué necesitas para empezar",
    `1) Crear cuenta en /register (${TRIAL_MARKETING_LINE}).`,
    "2) Subir documentos (políticas, catálogo en PDF) en el panel Conocimiento.",
    "3) Configurar tono y límites de la IA.",
    "4) Publicar enlace o widget de chat.",
    "5) Opcional: conectar integración (acordamos setup inicial).",
    "6) Elegir plan de pago en /dashboard/billing cuando termine la prueba.",
    TEAM_SEATS_LINE,
    INTEGRATIONS_SETUP_LINE,
    "",
    "## Prueba",
    `Prueba de ${TRIAL_DURATION_DAYS} días al registrarse; cupos reducidos vs plan pago.`,
    "",
    "## Planes y precios (USD/mes)",
    plans,
    "",
    "## Disponibilidad",
    AVAILABILITY_LINE,
    "",
    "## FAQ precios (resumen)",
    pricingFaq,
    "",
    "## FAQ compradores",
    buyerFaq,
    "",
    "## Enlaces útiles",
    "/pricing — planes; /plataforma — capacidades; /preguntas — objeciones; /legal — términos y privacidad; /register — alta; /login — panel.",
  ].join("\n");
}
