import type { PlanSlug } from "./plans";
import { TRIAL_DURATION_DAYS } from "./trial";

/** Plain-language answers for buyers, evaluators, and search/AI crawlers. */
export function planMeteringExplanation(slug: PlanSlug): string {
  const name = slug.charAt(0).toUpperCase() + slug.slice(1);
  return (
    `Plan ${name}: mensajes ilimitados. ` +
    `Conectas la API key de tu proveedor de IA; Desk no cobra por modelo, crédito ni mensaje. ` +
    `El plan define puestos y capacidades.`
  );
}

export const PUBLIC_BUYER_FAQ: { id: string; q: string; a: string }[] = [
  {
    id: "producto",
    q: "¿Qué vende Desk hoy?",
    a:
      "Atención y operaciones con tu propia IA conectada, documentos, integraciones, bandeja humana y canales que habilites en Desk. El consumo del modelo se factura por separado en la cuenta de tu proveedor.",
  },
  {
    id: "prueba-gratis",
    q: `¿Hay prueba gratis de ${TRIAL_DURATION_DAYS} días?`,
    a:
      `Sí: al crear cuenta tienes ${TRIAL_DURATION_DAYS} días con panel, chat hosted/widget, documentos e integraciones con capacidades reducidas (1 asiento). Luego eliges Starter, Growth o Business en /dashboard/billing.`,
  },
  {
    id: "pagos-desk",
    q: "¿Qué pasarela cobra la suscripción de Desk?",
    a:
      "Desk factura la infraestructura de tu plan. Tu proveedor de IA factura el uso asociado a la API key que conectes.",
  },
  {
    id: "pagos-tus-clientes",
    q: "¿Qué pasarela usa el checkout cuando mis clientes me compran en el chat?",
    a:
      "Es independiente de la factura de Desk: tú conectas tu pasarela en Integraciones (por ejemplo Wompi u otra vía de pago/API). Desk genera el pedido y el enlace según lo que configures.",
  },
  {
    id: "mensajes-plan",
    q: "¿Qué limita mi plan de Desk?",
    a: "Los mensajes son ilimitados. El plan define puestos y capacidades; Desk no cobra créditos de IA ni por modelo.",
  },
  {
    id: "ia-proveedor",
    q: "¿Qué proveedor de IA puedo conectar?",
    a: "Desde Configuración → IA puedes conectar Gemini, Claude, OpenAI o una API compatible. La clave se cifra en Desk y el consumo se factura a tu cuenta del proveedor.",
  },
  {
    id: "tope-mensajes",
    q: "¿Hay un tope de mensajes?",
    a: "No, los planes incluyen mensajes ilimitados. Desk no cobra créditos de IA ni por mensaje.",
  },
  {
    id: "reembolsos",
    q: "¿Hay reembolsos y cómo cancelo?",
    a:
      "Salvo ley imperativa de consumo, las cuotas son no reembolsables. Cancelas la renovación en el portal de facturación o por escrito a contact@rekov.co; deja de renovarse el mes siguiente. Texto legal: /terminos#facturacion.",
  },
  {
    id: "sla",
    q: "¿Hay SLA de disponibilidad?",
    a: "En planes estándar no publicamos un porcentaje de uptime garantizado; operamos en infraestructura de nube gestionada. Detalle: /legal/disponibilidad. Si un incidente nuestro te afectó, podemos reconocer un saldo a favor a criterio de Rekov.",
  },
  {
    id: "datos-cancelacion",
    q: "¿Qué pasa con mis datos si cancelo?",
    a:
      "Cuenta y conversaciones se conservan según retención del plan y plazo razonable posterior (legal, fiscal, disputas). Puedes exportar o pedir borrado en privacy@rekov.co. Copias en infra cloud pueden persistir un tiempo limitado. Detalle: /privacidad#retencion y /privacidad#derechos.",
  },
  {
    id: "privacidad-ia",
    q: "¿Quién procesa mis conversaciones?",
    a:
      "Las conversaciones se envían al proveedor de IA que conectes y se procesan conforme a sus condiciones. Desk procesa y almacena los datos necesarios para operar el servicio. Revisa /privacidad#ia y la política del proveedor que elegiste.",
  },
  {
    id: "demo",
    q: "¿Hay clientes publicados o demo?",
    a:
      "Las capturas del sitio son del producto real. Para evaluar, pide demo con tus PDFs y una integración acordada: contact@rekov.co. Tras activar plan, recibes correo para agendar setup inicial.",
  },
];
