# MCP / IA Ops — activación WhatsApp (no autoservicio)

Rekov activa cada negocio **manualmente** desde Ops (o con IA que llame la misma API). **No** Embedded Signup.

## Contrato

Mismos pasos que [`whatsapp-onboarding.md`](./whatsapp-onboarding.md) y rutas `/v1/ops/orgs/:orgId/whatsapp/*`.

Entrada típica:

- `orgId` (ya creado en Ops con límites)
- `wabaId` + `accessToken` del **cliente** (`tokenType`, `tokenExpiresAt` si es temporal)
- `existingPhoneNumberId` **o** `cc` + `phoneNumber` + `verifiedName`
- OTP y PIN que dicta el dueño

## Modelo de token

| Tipo | Uso |
|------|-----|
| `temporary` | Token de 24h del panel de desarrolladores del cliente — **obligatorio** `tokenExpiresAt`; Ops debe alertar antes de vencer |
| `system_user` | Token permanente del System User de la WABA del cliente — preferido en producción |

Renovación: volver a `PUT .../credentials` con token nuevo. No hay refresh automático.

## IA Ops

La IA **no** sustituye al runtime: ejecuta Graph **con credenciales del cliente**, actualiza D1, y confirma `status: connected` + `webhook_subscribed`.

## Piloto

1. `PUT /credentials`
2. `POST /phone-numbers` (existente o nuevo)
3. `request-code` → `verify-code` → `register` (PIN 2FA) → `subscribe-webhook`
4. Mensaje de prueba al número → verificar `whatsapp_delivery_log` y respuesta IA