# Desk — proveedores de IA (migración)

## Estado

El chat principal admite claves por organización para OpenAI, Anthropic, Gemini y endpoints OpenAI-compatible. Las claves se cifran en la base de datos. El proveedor elegido factura el uso de chat al tenant.

La búsqueda documental todavía usa embeddings de Workers AI y Vectorize. Las ingestas existentes usan vectores de 1024 dimensiones; eliminar Cloudflare requiere elegir un proveedor de embeddings, agregar configuración independiente para embeddings y reindexar los documentos. El proveedor de IA del chat no migra esos vectores automáticamente.

El widget de marketing, transcripción de medios de WhatsApp, extracción/indexación de documentos y despliegues también conservan dependencias Cloudflare. No retirar los bindings hasta completar esas rutas.

## Arquitectura anterior (transición)

## Sin API keys de OpenAI / DeepSeek externas

La IA corre en **Workers AI** (binding `AI` en el Worker). Se factura en tu cuenta Cloudflare; los **clientes Desk no configuran keys de LLM**.

## Modelos por defecto

| Uso | Variable | Default |
|-----|----------|---------|
| Chat / razonamiento | `WORKERS_AI_CHAT_MODEL` | `@cf/deepseek-ai/deepseek-v4.1-flash-1017` |
| Guía marketing (público) | `MARKETING_GUIDE_LLM_MODEL` | `@cf/zai-org/glm-4.7-flash` (más barato que v4.1; contexto fijo en dominio; sin RAG) |
| Embeddings (RAG) | `WORKERS_AI_EMBEDDING_MODEL` | `@cf/baai/bge-m3` |
| Dimensión Vectorize | `EMBEDDING_DIMENSIONS` | `1024` (BGE-M3) |

Alternativas (solo cambia la var en `.env` y redeploy), por ejemplo:

- `@cf/zai-org/glm-5.3-flash` — retirado CF nov 2026; no usar
- `@cf/deepseek-ai/deepseek-r1-distill-qwen-32b` — más razonador, más lento/caro en neurona
- `@cf/qwen/qwq-32b` — razonamiento
- `@cf/meta/llama-3.3-70b-instruct-fp8-fast` — contexto amplio
- `@cf/baai/bge-base-en-v1.5` — embeddings más baratos (768 dims → cambiar índice Vectorize)

## Flujo

```text
PDF → R2 → cola → BGE-M3 (ingesta) → Vectorize
Chat → WebSocket → ConversationDO → BGE-M3 (query) → Vectorize → DeepSeek v4.1 Flash → stream al cliente
```

- **Durable Object**: conversación + llamadas a Workers AI.
- **Vectorize**: chunks con `org_id` en metadata.
- **Timeout**: `LLM_REQUEST_TIMEOUT_MS` (default 45s).
- **Streaming**: `LLM_STREAM_ENABLED=true` (default).

## Vectorize

El índice debe crearse con **1024 dimensiones** si usas BGE-M3. Si cambias modelo de embedding, recrea el índice o usa un índice nuevo con la dimensión correcta.

## Deploy

No hace falta `LLM_API_KEY` en secrets. Solo:

```bash
npm run desk:deploy:test
```

En DeepSeek v4.1 Flash el runtime envía `reasoning_effort: none`; en GLM (legacy) usa `low`.

Opcional en `.env.test` / producción para override de modelos:

```bash
WORKERS_AI_CHAT_MODEL=@cf/deepseek-ai/deepseek-v4.1-flash-1017
WORKERS_AI_EMBEDDING_MODEL=@cf/baai/bge-m3
EMBEDDING_DIMENSIONS=1024
```

## Checkout agente (flags Worker)

Por defecto desactivados (`0`). En `.env.test` / `.env.production` antes de `desk:deploy:*`:

```bash
AGENT_FLOW_TOOLS=1          # tools commerce_view_cart, commerce_provide_buyer_fields, …
AGENT_DRIVEN_WIZARD=1       # prosa libre en wizard comprador → LLM (requiere flow tools)
```

Sin `AGENT_FLOW_TOOLS`, el nativo sigue manejando clicks y las interrupciones fijas (`show_cart`, corrección tel/email/nombre).

## Agente visitante (bucle OpenClaw-like)

### Contexto comercial que recibe la IA

Desk usa los registros estructurados de su empresa como fuente de verdad y los
documentos para políticas e instrucciones. El POS de referencia sigue el mismo
patrón: buscar catálogo, cotizar, confirmar y recién entonces registrar el
pedido. En Desk el agente obtiene ese contexto por herramientas de comercio:

- `commerce_search_products` consulta el catálogo de la organización: nombre,
  descripción, precio, moneda, promoción, imagen, existencias cuando están
  configuradas y opciones/adiciones permitidas. También puede consultar un
  catálogo externo conectado mediante `catalog.search`.
- `commerce_view_cart` y `commerce_*` de checkout construyen el resumen y piden
  los datos faltantes antes de confirmar.
- La orden conserva estados explícitos: `created`, `awaiting_payment`, `paid`,
  `pending_fulfillment`, `fulfilled`, `cancelled` o `failed`. La falta de datos
  de entrega (`pending_delivery_info`) es una condición de fulfillment aparte.
  Pago y entrega son estados distintos; la IA no debe anunciar un pedido como
  entregado solo porque esté pagado.
- RAG aporta horarios, políticas, cobertura, instrucciones y conocimiento que
  no es un dato transaccional. No se debe inferir inventario actual desde un PDF.
  Si `stock_qty` es nulo o el conector no reporta existencias, la IA no promete
  disponibilidad: pide confirmación o deriva la pregunta al equipo.

En WhatsApp, el teléfono de operador se enruta a un agente de administración
aislado del hilo de compradores. Puede revisar el estado del espacio, consultar
y preparar productos, revisar plantillas/catálogo Meta y cambiar instrucciones;
el agente de comprador usa las mismas herramientas de catálogo y pedido del chat
web. Las credenciales y tokens no se solicitan ni se guardan dentro del chat.

### Productos, disponibilidad y WhatsApp

El agente consulta datos transaccionales desde las herramientas del runtime, no
desde texto generado a partir de documentos. `commerce_search_products` devuelve
productos publicados con identificador, nombre, descripción, precio, promoción,
moneda y `inventoryStatus`: `positive_stock`, `zero_stock` o `untracked`.
`untracked` significa que el negocio no lleva existencias en Desk; no equivale a
stock cero. El dato es el contador de catálogo y puede no descontar reservas, así
que no garantiza unidades vendibles. El carrito valida precio y catálogo en el
servidor y el checkout aplica sus controles de pedido.

El flujo para vender sigue estas etapas: descubrir/buscar producto → consultar
detalle si hace falta → añadir o modificar carrito → confirmar el resumen y los
datos del comprador → crear checkout/pago → consultar el estado de la orden.
Los estados de pago (`awaiting_payment`, `paid`) se interpretan por separado de
fulfillment (`pending_fulfillment`, `fulfilled`) y de datos de entrega faltantes.
La IA debe pedir confirmación antes de iniciar el checkout y no inferir que un
pedido pagado ya fue entregado.

En WhatsApp Cloud API de Meta, el webhook existente recibe el mensaje entrante,
lo entrega al mismo `ConversationDO` y runtime del agente, y el resultado pasa
por `planWhatsAppOutbound`: bloques `desk-ui` de opciones se convierten en
botones/listas interactivas de Meta; las selecciones vuelven a Desk como
respuestas asociadas a la conversación. Si Meta no admite la forma interactiva,
se usa texto legible. La ruta pública permanece `GET/POST
/webhooks/meta/whatsapp`; los patrones del POS se adaptan al proveedor Meta de
Desk, sin adoptar Evolution/Revolution ni cambiar callbacks.

El patrón tomado del POS de referencia es mantener separadas las fuentes de
verdad y las acciones: catálogo/stock estructurados, políticas en RAG, búsqueda
antes de cotizar, y acción de checkout solo después de la confirmación. Desk
conserva sus propios productos, `org_id`, pasarelas y modelo de datos; no se
importan tablas ni RPCs del POS.

- **Herramientas:** tres planos — (1) **integraciones por plantilla** (`integration_operations` → tools LLM; ERP/CRM/Excel/API sin tocar código), (2) **pasarelas** vía capabilities `payment.*` en la misma plantilla, (3) **`commerce_*` opcional** solo tienda nativa Desk (carrito/checkout firmado). HTTP/MCP legacy o instancia Desk; ranking por overlap de tokens (máx. 5) + meta-tools `desk_search_integrations` / `desk_call_integration` si el catálogo no cabe en schema.
- **Fallo LLM:** escalera en `agent-llm-turn.ts` — reintento con más `max_tokens`, suffix de tools (paso 3), luego chat sin tools (`degraded: true`, paso 4). Con tools en el turno, prosa sin `tool_calls` no cierra en paso 1. El mensaje «Tuve un problema técnico…» solo si agota la escalera (`agentTurnFailureOrRescue`).
- **Fallo de tool:** el JSON del error vuelve al modelo; tres errores iguales inyectan una pista de system y otra ronda.
- **Tool calls en prosa:** si GLM devuelve JSON embebido en lugar de `tool_calls` nativos, `llm-client.ts` parsea solo la salida del asistente y solo nombres del allowlist del turno; log `desk_tool_parsed_from_text`. No quitar hasta medir (&lt; 2 % de turnos con tools).

### Logs (prod / tail)

| Tag | Uso |
|-----|-----|
| `desk_agent_llm_attempt` | Cada llamada Workers AI (modelo, tools, duración, finish_reason) |
| `desk_llm_ladder` | Paso 1–3 de la escalera |
| `desk_agent_turn_rescue` | Último recurso tras fallo total |
| `desk_llm_empty_response` | Respuesta vacía del proveedor |
| `desk_tool_parsed_from_text` | Tool call recuperada del texto del asistente (no `tool_calls` nativos); incluye `toolNames`, `model`, `botId`, `conversationId` |

`DESK_LLM_DEBUG=1` (solo test): trunca request/response en `desk_llm_debug`.

### Dónde medir (hoy)

| Qué | Ops (`/metrics`, `/health`, `/orgs/:id`) | Panel tenant | Worker logs |
|-----|------------------------------------------|--------------|-------------|
| MRR, créditos, mensajes mes, COGS | Sí | Uso del plan | — |
| Margen / wallet por org | Sí (por org) | — | — |
| p50/p95 créditos/msg y latencia turno | **Salud** + org | — | — |
| Errores LLM, tools, API, usage | **Salud** (D1) | — | Tail opcional |
| Conversaciones, handoffs, checkout | — | Sí | — |

**Regla parser:** `count(desk_tool_parsed_from_text) / count(turnos con tools)` &lt; 2 % una semana → candidato a quitar parser; si no, mantener.

Analytics Engine `desk_events` (`harness/metrics.ts`) solo registra fase execute + conteos de tools por turno (índice `botId`), no sustituye los logs LLM.

### Comparar modelos

Captura un payload con debug y ejecuta:

```bash
REPLAY_MODELS=@cf/deepseek-ai/deepseek-v4.1-flash-1017 \
CF_ACCOUNT_ID=... CF_API_TOKEN=... \
node --env-file=.env.test scripts/replay-llm.mjs payload.json
```
