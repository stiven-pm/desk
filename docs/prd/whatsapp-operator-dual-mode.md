# PRD — WhatsApp modo dual (operador + cliente)

Objetivo: **un número WABA por org**, dos experiencias según quién escribe:

1. **Modo operador** — el dueño/admin escribe al número de la empresa desde su WhatsApp personal; la IA actúa como **setup + gestión Meta/Desk** (plantillas, catálogo, menús de prueba, productos).
2. **Modo cliente** — cualquier otro `from` → mismo motor que el chat público (RAG, `commerce_*`), con salida enriquecida hacia Graph API cuando corresponda.

Referencias: [SETUP_AGENT.md](../SETUP_AGENT.md), [whatsapp-onboarding.md](../runbooks/whatsapp-onboarding.md), [whatsapp-embedded-signup-test.md](./whatsapp-embedded-signup-test.md), Meta [message templates](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/), [share products](https://developers.facebook.com/docs/whatsapp/guides/commerce-guides/share-products-with-customers/).

---

## Fuera de alcance (v1.0)

- Campañas masivas / audiences / MM API for WhatsApp.
- WhatsApp Flows diseñador visual en panel (sí API send flow en v1.2 si aplica).
- Sustituir el chat web de Capabilities (coexiste; el operador WA es canal alternativo).
- Multi-WABA por org.
- Billing / límites Meta del cliente (mensajes claros de error Graph).
- Debounce de ráfagas (v1.3; ver fase).
- Transcripción/visión de media (v1.3).
- App Review scopes nuevos más allá de los del Embedded Signup actual (documentar si hace falta `catalog_management`).

---

## Baseline (código actual)

| Pieza | Estado |
|-------|--------|
| Embedded Signup + disconnect | ✅ |
| Inbound → `ConversationDO` visitante, `visitor_id` `wa:{from}` | ✅ |
| Outbound visitante | Solo `metaSendWhatsAppText` |
| Setup agent (panel) | ✅ `POST /v1/admin/bots/:id/setup-agent/chat` |
| Catálogo Desk (`commerce_*`, D1) | ✅ visitante web |
| Sync productos → Meta Catalog | ❌ |
| Plantillas Meta (Graph create/list/send) | ❌ en código; tabla `org_whatsapp_templates` en `0054` sin uso |
| Routing operador vs cliente | ❌ |
| `orgs.admin_phone_e164` | Columna + set desde Ops; **un solo teléfono** |
| Inbox `human-reply` → WhatsApp | ❌ |
| `desk-ui` → interactive WA | ❌ |

---

## Principios de producto

1. **Un hilo operador ≠ hilo cliente** — el operador no comparte `ConversationDO` con visitantes; usa sesión `wa-operator:{orgId}:{phoneE164}` (KV o D1, ver datos).
2. **Misma fuente de verdad para productos** — publicar/actualizar en Desk dispara sync async a Meta (`retailer_id` estable = `product_id` o SKU).
3. **Secretos nunca en WhatsApp** — tokens de terceros igual que setup web: `desk_request_credentials` + modal panel o magic link firmado.
4. **Coexistencia** — validar en piloto qué tipos Graph funcionan con `whatsapp_business_app_onboarding`; no prometer catálogo interactivo hasta smoke en prod del tenant.
5. **Regla de seguridad** — el operador **no** ejecuta flujos de carrito/checkout de visitante salvo tool explícita de prueba contra su propio número.

---

## Identidad operador

### Normalización

- Inbound Meta `from` = dígitos sin `+` (ej. `573024137751`).
- Comparar contra lista en **E.164 sin `+`** o solo dígitos (misma función en todo el Worker).

### Almacenamiento (v1.0)

| Campo / tabla | Uso |
|---------------|-----|
| `orgs.admin_phone_e164` | **Operador principal** (migrar a fuente canónica si hay uno solo) |
| Nueva `org_whatsapp_operators` | Filas extra: `org_id`, `phone_e164`, `label`, `verified_at`, `created_at`; máx 10/org v1 |
| `org_whatsapp_accounts.meta_catalog_id` | Columna nueva nullable — catálogo Commerce ligado al WABA |

### Registro del operador (onboarding)

**Opción A (v1.0):** panel Configuración → WhatsApp → “Teléfono administrador” (`PATCH /v1/admin/whatsapp/operators`) — solo `owner`/`admin`.

**Opción B (v1.1):** primer mensaje de un `owner` del panel desde un número no listado → respuesta con código OTP 6 dígitos; `POST` verificación en panel o respuesta `VERIFICAR 123456` en el chat.

### Decisión de ruta (inbound)

```
if normalize(from) in operators(org):
  → processOperatorInbound(...)
else:
  → processVisitorInbound(...)  // código actual, extendido
```

Log en `whatsapp_delivery_log` con `code: operator_turn` | `visitor_turn`.

---

## Modo operador — agente WA admin

### Runtime

- Nuevo runner `run-wa-admin-agent.ts` en `packages/runtime` (o extensión de `run-setup-agent` con toolset filtrado).
- Invocado síncrono desde `whatsapp-inbound-processor` (como hoy el DO visitante), **sin** `ConversationDO` público.
- Historial: `wa_admin_sessions` (D1) últimos N mensajes por `(org_id, operator_phone)` o KV TTL 7d.
- Modelo: mismo stack que setup agent; plan mínimo Growth+ (o flag `wa_admin_enabled` en org).

### Herramientas (`wa_admin_*`)

Herramientas expuestas al LLM; implementación en `packages/platform-api/src/lib/wa-admin/executor.ts` reutilizando Graph + commerce admin donde aplique.

| Tool | Descripción | Efecto |
|------|-------------|--------|
| `wa_admin_workspace_status` | Estado WA + catálogo Meta + plantillas cache + operadores | Lectura |
| `wa_admin_set_operator_phones` | Añadir/quitar operadores (máx 10) | D1; requiere confirmación en tool args `confirm: true` |
| `wa_admin_meta_list_templates` | `GET /{waba_id}/message_templates` | Graph + merge `org_whatsapp_templates` |
| `wa_admin_meta_create_template` | `POST /{waba_id}/message_templates` | Graph; guarda fila local `status` de respuesta |
| `wa_admin_meta_delete_template` | `DELETE /{template_id}` si API lo permite / o por nombre | Graph |
| `wa_admin_meta_send_template_test` | Envía plantilla **solo** a `operator_phone` (session) | Graph `type: template` |
| `wa_admin_meta_link_catalog` | `POST /{waba_id}/product_catalogs` `{ catalog_id }` | Persist `meta_catalog_id` |
| `wa_admin_meta_get_catalog` | `GET /{waba_id}/product_catalogs` | Lectura |
| `wa_admin_desk_upsert_product` | Wrapper `admin-commerce` publish/update | D1 + encola sync Meta |
| `wa_admin_desk_list_products` | Lista publicados (paginado) | Lectura |
| `wa_admin_meta_sync_product` | Push un producto por `product_id` a Catalog Items API | Graph batch |
| `wa_admin_meta_sync_catalog` | Reintenta pendientes / error (máx 100 por call) | Graph |
| `wa_admin_send_interactive_test` | Lista o botones de prueba al operador | Graph interactive |
| `wa_admin_set_instructions` | Alias delegado a `desk_set_instructions` del bot ligado a WA | Misma mutación que setup |
| `wa_admin_skill_read` / `wa_admin_skill_save` | Subconjunto skills (sin archive masivo sin confirm) | Reuso setup executor |

**No incluir en v1.0:** `desk_register_mcp_server`, OpenAPI import, enterprise shell — siguen en panel.

### System prompt (resumen)

- Español; confirmar antes de crear plantillas `MARKETING` o borrar productos.
- Tras crear plantilla, informar que Meta puede tardar minutos en `APPROVED`.
- Para catálogo: si falta `meta_catalog_id`, guiar a crear catálogo en Commerce Manager y pegar ID en panel **o** tool `wa_admin_meta_link_catalog` cuando el usuario lo provea en chat.

### Salida al operador

- Texto plano por defecto (`metaSendWhatsAppText`).
- Mensajes largos: partir en ≤4096 chars.
- Opcional v1.1: enviar preview interactivo cuando la tool sea `send_interactive_test`.

---

## Modo cliente — extensiones

### v1.0 (mínimo viable tras routing)

- Sin cambio de lógica IA salvo **no mezclar** con sesión operador.
- Mantener texto outbound.

### v1.1 — salida rica

Nuevo módulo `packages/platform-api/src/lib/meta-whatsapp/outbound-mapper.ts`:

| Origen (runtime) | Destino Graph |
|------------------|---------------|
| `desk-ui` block `choices` (≤3) | `interactive` `button` |
| `choices` (4–10) | `interactive` `list` |
| `productCatalog` / single product | `interactive` `product` o `catalog_message` si hay `meta_catalog_id` |
| Fallback | texto (strip fences / markdown ligero) |

Requiere `metaSendWhatsAppMessage` genérico (reemplazo incremental de `metaSendWhatsAppText`).

### v1.2 — human inbox

En `routes/human.ts` (o DO callback): si `visitor_id` empieza con `wa:`, tras guardar mensaje llamar `metaSendWhatsAppText` (o mapper).

### v1.3 — debounce

- KV key `wa:debounce:{orgId}:{from}` + cola `waitUntil` 2.5s (configurable).
- Acumular textos en array; un solo turno DO con texto concatenado.
- No aplicar debounce a operadores.

### v1.3 — media inbound

- Descargar `audio`/`image` con Graph media API.
- Workers AI: transcripción / caption corta → texto al agente.
- Operador: permitir “crear producto desde esta imagen” (tool encadenada).

---

## Sync catálogo Desk → Meta

### Modelo

- Columnas en `products` o tabla `product_meta_sync`: `meta_sync_status` (`pending` \| `synced` \| `error`), `meta_last_error`, `meta_retailer_id`.
- Job inline post-`upsert` (v1.0) o `waitUntil` + batch (v1.1).

### Graph (referencia)

- Catálogo creado en Commerce Manager; vincular con `wa_admin_meta_link_catalog`.
- Items: Catalog **Items Batch API** con `retailer_id`, `name`, `price`, `currency`, `image_url`, `availability`, `url` (página producto Desk o tenant).

### `magic_catalog_tokens` (0054)

- v1.2: enlace HTTPS firmado para que operador edite catálogo en móvil sin chat (opcional); no bloquea v1.0.

---

## API panel (admin JWT)

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/v1/admin/whatsapp/operators` | Lista operadores + principal |
| PATCH | `/v1/admin/whatsapp/operators` | `{ phones: string[] }` E.164 |
| GET | `/v1/admin/whatsapp/meta-catalog` | `{ linked, catalogId, name? }` |
| PATCH | `/v1/admin/whatsapp/meta-catalog` | `{ catalogId }` → link Graph |
| GET | `/v1/admin/whatsapp/templates` | Cache local + optional sync |
| POST | `/v1/admin/whatsapp/templates/sync` | Pull desde Graph |

Permisos: `owner`, `admin` (mismo criterio que desconectar WA).

---

## Migraciones D1 (propuesta `0055_wa_operator.sql`)

```sql
-- org_whatsapp_operators (si no usar solo admin_phone_e164)
CREATE TABLE org_whatsapp_operators (
  org_id TEXT NOT NULL REFERENCES orgs(id) ON DELETE CASCADE,
  phone_e164 TEXT NOT NULL,
  verified_at TEXT,
  label TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, phone_e164)
);

ALTER TABLE org_whatsapp_accounts ADD COLUMN meta_catalog_id TEXT;

CREATE TABLE wa_admin_sessions (
  org_id TEXT NOT NULL,
  operator_phone TEXT NOT NULL,
  messages_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (org_id, operator_phone)
);

-- product sync (si no existe en products)
ALTER TABLE products ADD COLUMN meta_sync_status TEXT;
ALTER TABLE products ADD COLUMN meta_last_error TEXT;
```

Validar contra migraciones ya aplicadas en prod (evitar conflicto con `0054` parcial).

---

## Secuencia operador (v1.0)

```mermaid
sequenceDiagram
  participant Op as Operador móvil
  participant M as Meta webhook
  participant API as platform-api
  participant A as wa-admin-agent
  participant G as Graph API
  participant D1 as D1

  Op->>M: texto al número negocio
  M->>API: POST webhook messages
  API->>API: from in org_whatsapp_operators?
  API->>A: run turn + wa_admin_* tools
  A->>D1: productos / templates cache
  A->>G: create_template / catalog batch
  A->>Op: metaSendWhatsAppText(resumen)
```

---

## Criterios de aceptación

### Piloto (org prod Rekov o Snack Bar test)

1. Operador registrado en panel recibe respuesta IA distinta a un cliente de prueba (mismo número WABA).
2. Operador: “Crea plantilla utility hola {{1}}” → fila en `org_whatsapp_templates` + estado `PENDING` en Graph.
3. Operador: publicar producto en Desk vía chat → `meta_sync_status` pasa a `synced` o error legible en WhatsApp.
4. Cliente: mensaje texto → respuesta IA como hoy (sin regresión).
5. Cliente **no** puede invocar tools admin (mensaje normal → visitante aunque pida “crear plantilla”).
6. Delivery log distingue `operator_turn` / `visitor_turn`.

### v1.1 adicional

7. Cliente recibe lista interactiva cuando el bot emite `desk-ui` choices.
8. Agente humano en inbox envía mensaje a `wa:+57…` y llega al teléfono.

---

## Riesgos

| Riesgo | Mitigación |
|--------|------------|
| Operador spoofing (número falso) | Solo E.164 verificados en panel; v1.1 OTP |
| Token sin `whatsapp_business_management` | Errores Graph claros; doc scopes en signup |
| Coexistencia limita product messages | Smoke antes de marketing; fallback texto con link |
| LLM borra catálogo | Tools destructivas requieren `confirm: true` + nombre exacto |
| Coste LLM operador | Límite diario por org (`wa_admin_daily_turns`) v1.1 |

---

## Plan de implementación e issues

Estimación total **~8–12 días** dev (v1.0 + v1.1 parcial). Orden estricto.

| Issue | Título | Alcance | Est. |
|-------|--------|---------|------|
| **WA-1** | Migración operadores + `meta_catalog_id` + sync columns | SQL + tipos | 0.5d |
| **WA-2** | `isWhatsAppOperator` + fork en `whatsapp-inbound-processor` | Routing + logs | 1d |
| **WA-3** | `run-wa-admin-agent` + sesión D1/KV | Runtime package | 1.5d |
| **WA-4** | Graph: templates list/create + store local | `lib/meta-whatsapp/templates.ts` | 1d |
| **WA-5** | `wa_admin_*` executor (templates + status + tests send) | Tools 4 primeras | 1d |
| **WA-6** | Panel operators + meta catalog ID | API + UI mínima en `WhatsAppConnectPanel` | 1d |
| **WA-7** | Desk product upsert/list tools + sync Meta batch | Commerce bridge | 2d |
| **WA-8** | `metaSendWhatsAppMessage` + mapper choices → interactive | Cliente v1.1 | 2d |
| **WA-9** | Human reply → Graph | Inbox | 0.5d |
| **WA-10** | Debounce visitante (KV) | Opt perf | 1d |
| **WA-11** | Media download + Workers AI text | Opt | 1.5d |

### WA-1 — Detalle

- Archivo migración `0055_wa_operator.sql`.
- Tipos en `org-whatsapp-store.ts`.
- Seed: copiar `orgs.admin_phone_e164` → `org_whatsapp_operators` en migración one-shot.

### WA-2 — Detalle

- `processMetaWhatsAppWebhook` → `processOperatorMessage` | `processVisitorMessage`.
- Visitor: extraer función actual sin cambios de comportamiento.
- Operator: no crear fila `conversations` visitante.

### WA-4/5 — Payload ejemplo create template

```json
{
  "name": "desk_bienvenida",
  "language": "es",
  "category": "UTILITY",
  "components": [
    { "type": "BODY", "text": "Hola {{1}}, gracias por escribir a {{2}}.", "example": { "body_text": [["María", "Snack Bar"]] } }
  ]
}
```

---

## Despliegue

1. Aplicar migración D1 test → prod.
2. Deploy API con feature flag `WHATSAPP_OPERATOR_MODE=1` (Worker).
3. Registrar operador en panel antes de prueba chat.
4. Smoke: plantilla + producto + mensaje cliente.

Actualizar [whatsapp-onboarding.md](../runbooks/whatsapp-onboarding.md) sección “Modo operador” al cerrar WA-2.

---

## Labels GitHub sugeridos

`whatsapp`, `meta-api`, `commerce`, `agent-setup`, `prio:high` (WA-1–WA-7), `prio:medium` (WA-8–WA-11).