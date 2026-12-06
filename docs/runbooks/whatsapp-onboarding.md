# WhatsApp Cloud API — onboarding por tenant

Cada cliente opera con **su** `waba_id` + `access_token`. La App Desk (`META_APP_ID`) solo suscribe webhooks vía `POST /{waba_id}/subscribed_apps`.

Graph version: `v26.0` (o `META_GRAPH_VERSION` en wrangler).

Autoservicio Embedded Signup (tenant): ver [PRD test](../prd/whatsapp-embedded-signup-test.md). Este runbook sigue siendo la ruta **Ops / manual**.

**Desconectar (tenant):** `POST /v1/admin/whatsapp/disconnect` — `DELETE /{waba_id}/subscribed_apps` (si el token sirve) y borra credenciales en D1. No revoca coexistencia en el móvil; el cliente debe ir a WhatsApp Business → Cuenta → Plataforma para empresas.

**Modo operador:** con `WHATSAPP_OPERATOR_MODE=1`, el agente admin se usa por WhatsApp (operadores explícitos o ecos `smb_message_echoes` desde la app Business del número). Suscribe el webhook field `smb_message_echoes` en la app Meta. Ver [PRD](../prd/whatsapp-operator-dual-mode.md).

## Webhook en Meta (app + API)

El callback va al **Worker API**, no al dashboard:

| Entorno | URL |
|---------|-----|
| Producción | `https://api-desk.rekov.co/webhooks/meta/whatsapp` |
| Test | `https://api-test-desk.rekov.co/webhooks/meta/whatsapp` |

Verify token: `META_WEBHOOK_VERIFY_TOKEN` del entorno (mismo valor en wrangler). Objeto `whatsapp_business_account`, campo `messages` (y `smb_message_echoes` si modo operador).

## Secuencia (Worker = UI ops = MCP)

| Paso | Endpoint | Notas |
|------|----------|--------|
| 1 | `POST /{waba_id}/phone_numbers` | Solo si el número **no** existe en Meta |
| 2 | `POST /{phone_number_id}/request_code` | SMS o voz |
| 3 | `POST /{phone_number_id}/verify_code` | OTP 6 dígitos |
| 4 | `POST /{phone_number_id}/register` | `messaging_product: whatsapp`, `pin` |
| 5 | `POST /{waba_id}/subscribed_apps` | Webhook Desk |

**Número ya en Meta (“Sin conexión”):** saltar paso 1; usar `phone_number_id` conocido y arrancar en paso 2.

## Paso 4 — PIN de verificación en dos pasos

Si el número usó WhatsApp Business en el móvil con 2FA, Meta exige **el mismo PIN** en `register`, no uno nuevo.

Si el dueño no lo recuerda: desactivar verificación en dos pasos en la app móvil **antes** del paso 4, o resetear según soporte Meta.

## Tokens en D1 (`org_whatsapp_accounts`)

| Campo | Uso |
|-------|-----|
| `token_type` | `temporary` (24h dev) o `system_user` (permanente) |
| `token_expires_at` | Obligatorio aviso ops si `temporary` y fecha próxima |
| `onboarding_step` | Máquina de estados compartida con `/v1/ops/orgs/:id/whatsapp/*` |

Ops debe renovar tokens temporales antes de `token_expires_at` o migrar a System User en el Business del cliente.

## Prueba interna

`+57 302 4137751`: si ya aparece en la WABA del cliente, flujo desde `request_code` con token **de esa WABA** (no System User de otra cuenta).

## API Ops (Worker)

| Método | Ruta |
|--------|------|
| GET | `/v1/ops/orgs/:orgId/whatsapp` |
| PUT | `/v1/ops/orgs/:orgId/whatsapp/credentials` |
| POST | `/v1/ops/orgs/:orgId/whatsapp/phone-numbers` |
| POST | `.../request-code` · `.../verify-code` · `.../register` · `.../subscribe-webhook` |
| GET | `/v1/ops/orgs/:orgId/whatsapp/delivery-log` |

Webhook Desk: `GET/POST /webhooks/meta/whatsapp` (verify token `META_WEBHOOK_VERIFY_TOKEN`).

UI: `desk.rekov.co/dashboard/ops` → detalle empresa → bloque **WhatsApp (WABA del cliente)**.

## Runtime (MVP)

Tras `status: connected` y `subscribe-webhook`:

1. Meta `POST /webhooks/meta/whatsapp` → dedup → `ConversationDO` → Workers AI
2. Respuesta texto vía `/{phone_number_id}/messages`
3. Contador saliente: `monthly_outbound_limit` en org (override) o plan
4. Logs: `GET /v1/ops/orgs/:id/whatsapp/delivery-log`

**No autoservicio:** Embedded Signup fuera de alcance; activación solo Rekov Ops / MCP.