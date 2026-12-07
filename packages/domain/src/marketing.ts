import type { PlanSlug } from "./plans";
import { PLAN_LIMITS } from "./plans";
import { USAGE_METERING_COPY } from "./usage-metering";

export interface PlanMarketing {
  slug: PlanSlug;
  name: string;
  priceUsd: number;
  tagline: string;
  forWho: string;
  highlights: string[];
  overageNote: string;
}

export const PRICING_PRODUCT_LINE =
  "Atención y operaciones automatizadas con tu propia IA, WhatsApp, documentos e integraciones. Desk cobra por infraestructura y capacidades.";

export const INTEGRATIONS_SETUP_LINE =
  "Cada empresa conecta sus propios sistemas (API, conectores o tienda Desk). En Starter, Growth y Business incluimos setup inicial contigo hasta dejar operativa la primera conexión acordada.";

export const AVAILABILITY_LINE =
  "En planes estándar no hay porcentaje de uptime garantizado en contrato; el servicio corre en infraestructura de nube gestionada.";

export const SERVICE_CREDIT_LINE =
  "Si un incidente nuestro te afectó de forma relevante, podemos reconocer un saldo a favor a criterio de Rekov (impacto, duración, historial). En Enterprise pueden pactarse reglas por escrito.";

export const TEAM_SEATS_LINE =
  "Asientos de panel incluidos: admins configuran; agentes solo bandeja y métricas.";

function seatHighlight(slug: PlanSlug): string {
  const n = PLAN_LIMITS[slug].maxSeats;
  return `${n} asientos de panel (admins + agentes con login propio)`;
}

function msgHighlight(): string {
  return "Mensajes ilimitados";
}

export const PLAN_MARKETING: PlanMarketing[] = [
  {
    slug: "starter",
    name: "Starter",
    priceUsd: 19,
    tagline: "Deja de responder lo mismo en la web.",
    forWho:
      "Un negocio con consultas de pedidos, stock o horarios que hoy caen en WhatsApp o correo.",
    highlights: [
      msgHighlight(),
      "Setup inicial de integración con tu stack",
      "Conecta tu propia IA: Gemini, Claude, OpenAI o API compatible",
      "Conecta el WhatsApp de tu negocio",
      seatHighlight("starter"),
      `Hasta ${PLAN_LIMITS.starter.maxRagSources} documentos para entrenar la IA`,
      `Historial de ${PLAN_LIMITS.starter.logRetentionDays} días`,
    ],
    overageNote: "La facturación electrónica está disponible desde Growth.",
  },
  {
    slug: "growth",
    name: "Growth",
    priceUsd: 49,
    tagline: "Volumen diario en la web y datos de tu operación conectados.",
    forWho:
      "Equipos que ya usan el chat a diario y necesitan ERP, tienda o API en las respuestas.",
    highlights: [
      msgHighlight(),
      "Setup inicial de integración con tu stack",
      "Conecta tu propia IA: Gemini, Claude, OpenAI o API compatible",
      "Conecta el WhatsApp de tu negocio",
      seatHighlight("growth"),
      `${PLAN_LIMITS.growth.monthlyInvoiceDocuments} facturas electrónicas al mes incluidas`,
      `Hasta ${PLAN_LIMITS.growth.maxRagSources} documentos para entrenar la IA`,
      `Historial de ${PLAN_LIMITS.growth.logRetentionDays} días`,
    ],
    overageNote: "Puedes comprar paquetes adicionales de facturas electrónicas.",
  },
  {
    slug: "business",
    name: "Business",
    priceUsd: 99,
    tagline: "Alto volumen, historial largo, integraciones al tope.",
    forWho:
      "Equipos grandes con mucho tráfico en el chat web y conexiones exigentes a su operación.",
    highlights: [
      msgHighlight(),
      "Setup inicial de integración con tu stack",
      "Conecta tu propia IA: Gemini, Claude, OpenAI o API compatible",
      "Conecta el WhatsApp de tu negocio",
      seatHighlight("business"),
      `${PLAN_LIMITS.business.monthlyInvoiceDocuments} facturas electrónicas al mes incluidas`,
      `Hasta ${PLAN_LIMITS.business.maxRagSources} documentos para entrenar la IA`,
      `Historial de ${PLAN_LIMITS.business.logRetentionDays} días`,
    ],
    overageNote: "Puedes comprar paquetes adicionales de facturas electrónicas.",
  },
];

export const PRICING_FAQ = [
  {
    q: "¿Hay límite de mensajes?",
    a: "No. Los planes incluyen mensajes ilimitados. Conectas tus propias cuentas de IA y WhatsApp; Desk cobra por la infraestructura y las capacidades del plan.",
  },
  {
    q: "¿Cómo se cobra el consumo de IA?",
    a: "Conectas tu propia cuenta de Gemini, Claude, OpenAI o una API compatible. Desk proporciona la infraestructura y no cobra por modelo ni por créditos de IA.",
  },
  {
    q: "¿Puedo quedarme sin mensajes?",
    a: "No. Todos los planes incluyen mensajes ilimitados. El uso de IA depende de la cuenta del proveedor que conectes.",
  },
  {
    q: "¿Me van a cobrar de más si hay un mes fuerte?",
    a: "Cuota fija mensual por infraestructura Desk. No cobramos por modelo ni por mensaje.",
  },
  {
    q: "¿Qué incluye el precio de Desk?",
    a: "Chat web hosted, panel, bandeja humana, documentos para la IA, tienda/checkout Desk, integraciones según plan y setup inicial con tus sistemas en todos los planes.",
  },
  {
    q: "¿Cómo funcionan las integraciones?",
    a: INTEGRATIONS_SETUP_LINE,
  },
  {
    q: "¿Hay SLA de disponibilidad?",
    a: AVAILABILITY_LINE + " Detalle: /legal/disponibilidad. Uptime garantizado solo bajo contrato enterprise.",
  },
  {
    q: "¿Qué pasa si hay una caída?",
    a: SERVICE_CREDIT_LINE,
  },
  {
    q: "¿Enlace y widget son chats distintos?",
    a: "No. Es el mismo chat de tu empresa: el enlace hosted y el botón en tu web abren la misma IA y documentos.",
  },
  {
    q: "¿Compiten con empresas que quieren millones de chats?",
    a: "Desk está pensado para PYMEs y equipos que quieren automatizar atención y operaciones sin pagar por mensaje. Contact centers masivos requieren una arquitectura a medida.",
  },
  {
    q: "¿Por qué no un chatbot barato?",
    a: "Porque resuelve pedidos y políticas con tus documentos y sistemas — y un humano puede tomar el hilo — con tu propia IA e infraestructura incluida.",
  },
  {
    q: "¿En qué moneda pago?",
    a: "USD al mes. Lo ves en el checkout antes de pagar.",
  },
  {
    q: "¿Puedo dar acceso a mi equipo sin compartir contraseña?",
    a:
      "Sí. Invitas por correo; cada persona tiene login. Los agentes atienden la bandeja; solo dueño y administradores cambian integraciones, documentos y facturación. Las acciones relevantes quedan en el registro de actividad.",
  },
];

export const PRICING_CURRENCY_NOTE =
  "USD/mes · infraestructura Desk y capacidades según tu plan. IA y WhatsApp con tus propias cuentas.";
