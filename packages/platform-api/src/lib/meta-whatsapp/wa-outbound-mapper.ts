import { parseAssistantUi } from "@chatbot/chat-ui/parse";
import type { ChoiceItem, ProductItem } from "@chatbot/chat-ui/types";
import { deskCmdMenuPage } from "@chatbot/domain";
import { waChoiceReplyId } from "./wa-choice-reply-cache";

export type WaOutboundStep =
  | { kind: "text"; body: string }
  | { kind: "image"; url: string; caption?: string }
  | {
      kind: "interactive";
      body: string;
      interactive: Record<string, unknown>;
    };

function mapChoices(
  body: string,
  items: ChoiceItem[],
  replyNonce?: string,
): WaOutboundStep | null {
  const clean = items.filter((i) => i.label?.trim());
  if (!clean.length) return null;
  const prose = body.trim().slice(0, 1024) || "Elige una opción:";

  if (clean.length <= 3) {
    return {
      kind: "interactive",
      body: prose,
      interactive: {
        type: "button",
        body: { text: prose },
        action: {
          buttons: clean.map((it, idx) => ({
            type: "reply",
            reply: {
              id: waChoiceReplyId(idx, replyNonce),
              title: it.label.trim().slice(0, 20),
            },
          })),
        },
      },
    };
  }

  const rows = clean.slice(0, 10).map((it, idx) => ({
    id: waChoiceReplyId(idx, replyNonce),
    title: it.label.trim().slice(0, 24),
    description: it.message?.trim().slice(0, 72) || it.label.trim().slice(0, 72),
  }));

  return {
    kind: "interactive",
    body: prose,
    interactive: {
      type: "list",
      body: { text: prose },
      action: {
        button: "Opciones",
        sections: [{ title: "Menú", rows }],
      },
    },
  };
}

function mapProductList(
  body: string,
  items: ProductItem[],
  buttonLabel: string,
  nextPageOffset?: number,
  replyNonce?: string,
): WaOutboundStep | null {
  const clean = items.filter((item) => item.title?.trim());
  if (!clean.length) return null;
  const prose = body.trim().slice(0, 1024) || "Elige un producto:";
  const pageItems = clean.slice(0, nextPageOffset != null ? 9 : 10);
  const rows = pageItems.map((item, index) => ({
    id: waChoiceReplyId(index, replyNonce),
    title: item.title.trim().slice(0, 24),
    description:
      [item.price, item.badge]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(" · ")
        .slice(0, 72) || "Ver detalles",
  }));
  if (nextPageOffset != null) {
    rows.push({
      id: waChoiceReplyId(rows.length, replyNonce),
      title: "Ver más productos",
      description: "Mostrar más opciones",
    });
  }
  return {
    kind: "interactive",
    body: prose,
    interactive: {
      type: "list",
      body: { text: prose },
      action: {
        button: buttonLabel.trim().slice(0, 20) || "Menú",
        sections: [
          {
            title: "Opciones",
            rows,
          },
        ],
      },
    },
  };
}

function mapProductsFallback(body: string, items: Array<{ title?: string; price?: string }>): string {
  const lines = items
    .slice(0, 8)
    .map((p) => `• ${p.title ?? "Producto"}${p.price ? ` — ${p.price}` : ""}`);
  const prose = body.trim();
  if (!lines.length) return prose;
  return [prose, lines.join("\n")].filter(Boolean).join("\n\n").slice(0, 4096);
}

function htmlText(html: string): string {
  return html
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/<\/(p|div|li|h[34])\s*>/gi, "\n")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n")
    .trim();
}

function cartSummary(block: {
  currency: string;
  lines: Array<{ name: string; priceCents: number; quantity: number }>;
}): string {
  if (!block.lines.length) return "Tu carrito está vacío.";
  const money = (cents: number) =>
    `$${(cents / 100).toLocaleString("es-CO")} ${block.currency}`;
  const total = block.lines.reduce(
    (sum, line) => sum + line.priceCents * line.quantity,
    0,
  );
  const lines = block.lines.map(
    (line) => `• ${line.name} × ${line.quantity} — ${money(line.priceCents)}`,
  );
  return [`Este es tu carrito:`, ...lines, `Total: ${money(total)}`].join("\n");
}

/** Mensajes firmados alineados con índices d0…d9 del interactivo (para KV en envío). */
export function extractChoiceMessagesForWa(assistantText: string): string[] {
  const { blocks } = parseAssistantUi(assistantText);
  for (const block of blocks) {
    if (block.type === "choices" && block.items?.length) {
      return block.items
        .map((i) => i.message?.trim())
        .filter((m): m is string => Boolean(m));
    }
  }
  for (const block of blocks) {
    if (block.type === "products" && block.items?.length) {
      return block.items
        .slice(0, 10)
        .map((p) => (p.prompt?.trim() || p.title?.trim() || "").slice(0, 512))
        .filter((m): m is string => Boolean(m));
    }
    if (block.type === "product_catalog" && block.items?.length) {
      const messages = block.items
        .slice(0, block.nextPageOffset != null ? 9 : 10)
        .map((p) => (p.prompt?.trim() || p.title?.trim() || "").slice(0, 512))
        .filter((m): m is string => Boolean(m));
      if (block.nextPageOffset != null) {
        messages.push(deskCmdMenuPage(block.nextPageOffset));
      }
      return messages;
    }
  }
  return [];
}

export function planWhatsAppOutbound(
  assistantText: string,
  replyNonce?: string,
): WaOutboundStep[] {
  const { prose, blocks } = parseAssistantUi(assistantText);
  const cleanProse = cleanInternalUiResidual(prose);
  const steps: WaOutboundStep[] = [];
  let choicesStep: WaOutboundStep | null = null;
  let productExtra = "";
  let hasCartBlock = false;
  const richSteps: WaOutboundStep[] = [];

  for (const block of blocks) {
    if (block.type === "html") {
      const src = block.html.match(/<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["'][^>]*>/i)?.[1];
      const caption = htmlText(block.html).slice(0, 1024);
      if (src) {
        richSteps.push({ kind: "image", url: src.replace(/&amp;/gi, "&"), caption: caption || undefined });
      } else if (caption) {
        richSteps.push({ kind: "text", body: caption });
      }
    } else if (block.type === "cart") {
      hasCartBlock = true;
      richSteps.push({
        kind: "text",
        body: cartSummary(block).slice(0, 4096),
      });
    } else if (block.type === "choices" && block.items?.length) {
      choicesStep = mapChoices(
        richSteps.length ? "Elige una opción:" : cleanProse,
        block.items,
        replyNonce,
      );
    } else if (block.type === "products" && block.items?.length && !choicesStep) {
      const asChoices: ChoiceItem[] = block.items.slice(0, 10).map((p) => ({
        label: (p.title ?? "Producto").trim(),
        message: (p.prompt?.trim() || p.title?.trim() || "Menú").slice(0, 512),
      }));
      choicesStep = mapChoices(prose || "Elige:", asChoices, replyNonce);
    } else if (block.type === "product_catalog" && block.items?.length && !choicesStep) {
      choicesStep = mapProductList(
        cleanProse,
        block.items,
        block.buttonLabel?.trim() || "Menú",
        block.nextPageOffset,
        replyNonce,
      );
    } else if (
      (block.type === "products" || block.type === "product_catalog") &&
      !choicesStep
    ) {
      const extra = mapProductsFallback("", block.items ?? []);
      if (extra) productExtra = extra;
    }
  }

  let mainText = cleanProse || cleanInternalUiResidual(stripUiFences(assistantText));
  if (productExtra) {
    mainText = [mainText, productExtra].filter(Boolean).join("\n\n").trim();
  }
  if (mainText && !choicesStep && !hasCartBlock) {
    steps.push({ kind: "text", body: mainText.slice(0, 4096) });
  } else if (!choicesStep && !hasCartBlock && !mainText) {
    const fallback = cleanInternalUiResidual(stripUiFences(assistantText)).slice(0, 4096);
    if (fallback) steps.push({ kind: "text", body: fallback });
  }

  steps.push(...richSteps);

  if (choicesStep) steps.push(choicesStep);

  if (!steps.length) {
    steps.push({
      kind: "text",
      body: cleanInternalUiResidual(assistantText).slice(0, 4096) || "No pude preparar una respuesta. ¿Puedes repetirlo?",
    });
  }

  return steps;
}

function stripUiFences(raw: string): string {
  return raw.replace(/```desk-ui\b[\s\S]*?(?:```|$)/gi, "").trim();
}

function cleanInternalUiResidual(raw: string): string {
  return raw
    .replace(/^\s*desk-ui\s*$/gim, "")
    .replace(/```desk-ui\b[\s\S]*?(?:```|$)/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
