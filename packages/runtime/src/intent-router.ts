import type { VisitorTurnIntent } from "@chatbot/domain";

export type { VisitorTurnIntent };

function normalizedVisitorText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function isSimpleVisitorGreeting(text: string): boolean {
  const normalized = normalizedVisitorText(text);
  return (
    /^(?:hola|hey|hi|hello|que tal|como estas)$/.test(normalized) ||
    /^(?:(?:hola|hey|hi|hello)\s+)?(?:buenos? dias|buen dia|buenas?(?: tardes| noches)?)(?:\s+(?:hola|hey|hi))?$/.test(
      normalized,
    )
  );
}

export function isVisitorSupportRequest(text: string): boolean {
  const normalized = normalizedVisitorText(text);
  return /\b(soporte|ayuda|problema|falla|error|no funciona|no sirve|reclamo|consulta tecnica)\b/.test(
    normalized,
  );
}

export function classifyVisitorTurn(text: string): VisitorTurnIntent {
  const normalized = normalizedVisitorText(text);
  if (
    !normalized ||
    isSimpleVisitorGreeting(text) ||
    /^(gracias|muchas gracias|ok|okay|listo)$/.test(
      normalized,
    )
  ) {
    return "small_talk";
  }
  return "general";
}

/** Herramientas commerce_* cuando hay catálogo nativo, carrito o perfil commerce activo. */
export function shouldAttachCommerceTools(opts: {
  cartLineCount: number;
  hasNativeCatalog?: boolean;
  orgHasCommerce?: boolean;
  visitorIntent?: VisitorTurnIntent;
}): boolean {
  if (opts.visitorIntent === "small_talk" && opts.cartLineCount === 0) {
    return false;
  }
  if (opts.hasNativeCatalog) return true;
  if (opts.cartLineCount > 0) return true;
  return Boolean(opts.orgHasCommerce);
}

export function shouldInjectNativeCatalogContext(opts?: {
  attachCommerce?: boolean;
}): boolean {
  return Boolean(opts?.attachCommerce);
}

export function nativeCatalogPromptCompact(
  _intent: VisitorTurnIntent,
): boolean {
  return true;
}
