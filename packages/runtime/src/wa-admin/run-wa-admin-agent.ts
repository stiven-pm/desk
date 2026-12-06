import type { LlmEnv } from "../llm-client";
import { agentLlmTurn } from "../integrations/agent-llm-turn";
import { WA_ADMIN_TOOL_DEFINITIONS } from "./wa-admin-tool-definitions";
import type { LlmToolSchema } from "../integrations/types";

export type WaAdminAgentResult = {
  text: string;
  creditsEstimate: number;
  toolCallsUsed: number;
};

const DEFAULT_MAX_ROUNDS = 10;

export function buildWaAdminAgentSystemPrompt(opts: {
  botName: string;
}): string {
  return `Eres el asistente de configuración de Desk por WhatsApp (modo operador) para "${opts.botName}".
El usuario administra TODO desde este chat: operadores, plantillas Meta, catálogo Commerce y el bot público. No le mandes al panel web salvo conectar el número la primera vez.

Reglas:
- Español claro y breve (mensajes WhatsApp).
- Operadores: wa_admin_list_operators, wa_admin_add_operator, wa_admin_remove_operator (confirm: true en cambios).
- Productos: preferí CRUD aquí (wa_admin_desk_find_products, wa_admin_desk_upsert_product, wa_admin_desk_delete_product). Precios en centavos COP.
- Para edición visual masiva: wa_admin_send_products_panel_link (enlace 1 h; debe iniciar sesión en Desk en el navegador).
- Plantillas: listar, crear, probar, borrar (wa_admin_meta_delete_template con confirm). Meta no permite editar texto: borrar y crear de nuevo.
- Catálogo Meta: wa_admin_meta_link_catalog, wa_admin_meta_sync_catalog / wa_admin_meta_sync_product.
- Tras crear plantilla, avisa que Meta puede tardar en aprobar (PENDING).
- MARKETING tiene restricciones y coste; confirma si lo piden explícito.
- No pidas tokens ni contraseñas en el chat.
- No simules ventas ni carrito de clientes.`;
}

export type WaAdminToolExecutor = (
  name: string,
  args: Record<string, unknown>,
) => Promise<string>;

export async function runWaAdminAgent(
  env: LlmEnv,
  params: {
    system: string;
    user: string;
    executeMetaTool: WaAdminToolExecutor;
    maxRounds?: number;
    extraTools?: LlmToolSchema[];
  },
): Promise<WaAdminAgentResult> {
  const metaTools = [
    ...WA_ADMIN_TOOL_DEFINITIONS,
    ...(params.extraTools ?? []),
  ];
  type Msg = {
    role: "system" | "user" | "assistant" | "tool";
    content: string;
    tool_call_id?: string;
    name?: string;
  };

  const messages: Msg[] = [
    { role: "system", content: params.system },
    { role: "user", content: params.user },
  ];

  let totalCredits = 0;
  let toolCallsUsed = 0;
  const maxRounds = params.maxRounds ?? DEFAULT_MAX_ROUNDS;

  for (let round = 0; round < maxRounds; round++) {
    const result = await agentLlmTurn(env, {
      messages,
      tools: metaTools,
      allowStream: false,
    });

    if (!result.ok) {
      return {
        text: "No pude procesar eso ahora. Intenta de nuevo en un momento.",
        creditsEstimate: totalCredits,
        toolCallsUsed,
      };
    }
    totalCredits += Math.ceil(
      (result.promptTokens + result.completionTokens) / 4,
    );

    if (!result.toolCalls?.length) {
      return {
        text: result.content.trim() || "Listo.",
        creditsEstimate: totalCredits,
        toolCallsUsed,
      };
    }

    messages.push({ role: "assistant", content: result.content || "" });

    for (const call of result.toolCalls) {
      toolCallsUsed += 1;
      let output = JSON.stringify({ error: "unknown_tool" });
      try {
        const args = JSON.parse(call.arguments || "{}") as Record<
          string,
          unknown
        >;
        output = await params.executeMetaTool(call.name, args);
      } catch (e) {
        output = JSON.stringify({
          error: e instanceof Error ? e.message : "tool_failed",
        });
      }
      messages.push({
        role: "tool",
        content: output,
        tool_call_id: call.id,
        name: call.name,
      });
    }
  }

  return {
    text: "Alcancé el límite de pasos. Envía «continúa» para seguir.",
    creditsEstimate: totalCredits,
    toolCallsUsed,
  };
}