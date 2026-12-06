# PRD — WhatsApp Embedded Signup (solo test)

Piloto: org **Snack Bar Norte** en `test-desk.rekov.co`, app Meta **Desk - Test1** (`1850291052645778`).

Objetivo: el **admin del tenant** conecta su WABA desde Desk con el popup de Meta (Tech Provider), sin pegar tokens en Ops. Ops sigue existiendo para rescate y onboarding legacy.

Referencias: [whatsapp-onboarding.md](../runbooks/whatsapp-onboarding.md), [Meta Embedded Signup](https://developers.facebook.com/docs/whatsapp/embedded-signup).

---

## Fuera de alcance (v1)

- Producción (`desk.rekov.co` / app prod) hasta validar piloto.
- Sustituir por completo el panel Ops (se mantiene en paralelo).
- Línea de crédito / facturación Meta del cliente (asumir que el cliente completa billing en el flujo Meta).
- Números preverificados del partner.
- Multi-WABA por org (1 fila `org_whatsapp_accounts` por org, como hoy).

---

## Estado actual (baseline)

| Capa | Listo |
|------|--------|
| Webhook app verificado | Sí (`GET/POST /webhooks/meta/whatsapp`) |
| `WHATSAPP_EMBEDDED_CONFIG_ID` en Worker | Sí |
| `META_APP_ID` test en Worker | Sí |
| `META_APP_SECRET` en Worker (secreto) | **No** en `sync-secrets.sh` — obligatorio para exchange |
| Onboarding Graph post-token | Sí (`upsertWhatsAppCredentials`, `metaSubscribeWebhook`, store D1) |
| UI cliente | **Implementado** (tab WhatsApp cuando flags = 1) |
| `POST /v1/admin/whatsapp/embedded-signup/complete` | **Sí** |

---

## Meta — checklist antes de implementar

App **Desk - Test1**:

1. **Webhook** — hecho (`https://api-test-desk.rekov.co/webhooks/meta/whatsapp`).
2. **Facebook Login for Business**
   - Dominio app: `test-desk.rekov.co` (+ `api-test-desk.rekov.co` si Meta lo pide en “dominios”).
   - **Inicio de sesión OAuth de navegador integrado**: Sí (Embedded Signup).
   - Redirect OAuth válido: por ejemplo `https://test-desk.rekov.co/dashboard/configuracion` (misma URL donde vive el botón; sin fragment raro).
3. **Config de login** `1133549316240281` — ya elegida en panel partner.
4. **System user token** (partner) — recomendado para ops automatizados; el piloto puede usar el token que devuelve el exchange del `code` del cliente.

Validación manual: lanzar signup desde el [simulador del panel Meta](https://developers.facebook.com/) con la misma `config_id` y `test-desk.rekov.co` autorizado.

---

## Flujo de usuario (v1)

**Dónde:** Dashboard → Configuración → pestaña **Canales / Web** (o tab dedicado `whatsapp` cuando `WHATSAPP_CONNECT_ENABLED=1`).

**Actor:** miembro con permiso de cuenta (`canOpenAccountSettings`), org `active`.

1. Usuario ve estado: sin conectar / conectando / conectado / error (desde `GET /v1/admin/whatsapp`).
2. Pulsa **Conectar WhatsApp** → carga SDK JS de Meta → `FB.login` con:
   - `config_id`: `WHATSAPP_EMBEDDED_CONFIG_ID`
   - `response_type`: `code`
   - `override_default_response_type`: `true`
3. Completa popup Meta (WABA, número, permisos). Lanzamiento con `featureType: whatsapp_business_app_onboarding` (coexistencia con app Business). Número solo en WhatsApp consumer (`#3441070`): usar línea nueva sin WhatsApp o migración vía Ops/Meta.
4. Página escucha `window.message` (`origin === https://www.facebook.com`, `type === 'WA_EMBEDDED_SIGNUP'`) → obtiene `waba_id`, `phone_number_id` (y metadata que envíe v4).
5. Callback de `FB.login` recibe `authResponse.code` → frontend `POST /v1/admin/whatsapp/embedded-signup/complete` con `{ code, wabaId, phoneNumberId }`.
6. Backend canjea `code` → guarda token cifrado → asocia `phone_number_id` → `metaSubscribeWebhook` → `status: connected`.
7. UI muestra número conectado y enlace a prueba (opcional: enviar plantilla de prueba en v1.1).

**Errores:** mostrar `last_error` del store; Ops puede seguir con el panel manual.

---

## Secuencia técnica

```mermaid
sequenceDiagram
  participant U as Admin tenant
  participant D as test-desk dashboard
  participant M as Meta popup
  participant API as platform-api
  participant G as Graph API

  U->>D: Conectar WhatsApp
  D->>M: FB.login(config_id, code)
  M-->>D: postMessage(WA_EMBEDDED_SIGNUP)
  M-->>D: authResponse.code
  D->>API: POST embedded-signup/complete
  API->>G: OAuth token exchange (app id + secret)
  G-->>API: access_token
  API->>API: upsertWhatsAppCredentials + patch phone_number_id
  API->>G: POST /{waba_id}/subscribed_apps
  API-->>D: whatsapp status connected
```

### Post-signup vs Ops manual

| Paso Ops manual | Tras Embedded Signup v1 |
|-----------------|-------------------------|
| Pegar WABA + token | Token desde exchange |
| `phone-numbers` / OTP / `register` | Omitir si Meta dejó número **registrado** en el flujo; si no, exponer mini-paso PIN/OTP en admin (v1.1) |
| `subscribe-webhook` | **Automático** en `complete` |

Piloto: tras `complete`, comprobar en Graph que el número está en estado `CONNECTED`; si no, reutilizar rutas admin existentes (copiadas de ops) en una fase 1.1.

---

## API (nuevo)

Todas con sesión admin JWT, scope org del token.

| Método | Ruta | Descripción |
|--------|------|-------------|
| GET | `/v1/admin/whatsapp` | `{ configured, whatsapp: publicWhatsAppStatus }` — mismo shape que ops, sin token |
| POST | `/v1/admin/whatsapp/embedded-signup/complete` | Body: `{ code: string, wabaId: string, phoneNumberId: string }` |
| POST | `/v1/admin/whatsapp/disconnect` | v1.1 — borrar o marcar desconectado |

### `embedded-signup/complete` (servidor)

1. Validar org `active` (y `402 subscription_required` si aplica plan WasapFlow).
2. `POST https://graph.facebook.com/{version}/oauth/access_token` con `client_id`, `client_secret`, `code` (documentación Embedded Signup / Login for Business).
3. `upsertWhatsAppCredentials` → `tokenType: system_user`, `tokenExpiresAt: null` (o calcular si Meta devuelve `expires_in`).
4. `patchWhatsAppAccount`: `phone_number_id`, `onboarding_step`, opcional fetch `/{phone_number_id}?fields=display_phone_number,verified_name`.
5. `metaSubscribeWebhook(orgId)`.
6. Idempotencia: si ya `connected` con mismo `waba_id`, devolver 200 sin re-exchange si el `code` es nuevo (evitar doble click).

Implementación sugerida: módulo `packages/platform-api/src/lib/meta-whatsapp/embedded-signup.ts` + `routes/admin-whatsapp.ts`; reutilizar `phone-onboarding.metaSubscribeWebhook`.

### Público (build)

Extender `GET /v1/public/meta` o nuevo `GET /v1/public/whatsapp-connect-config`:

```json
{
  "enabled": true,
  "metaAppId": "1850291052645778",
  "embeddedConfigId": "1133549316240281",
  "graphVersion": "v26.0"
}
```

Solo cuando `WHATSAPP_CONNECT_ENABLED` (var Worker) o flag dedicado; en test activar explícitamente.

---

## Frontend (dashboard)

| Pieza | Detalle |
|-------|---------|
| Flag build | `NEXT_PUBLIC_WHATSAPP_CONNECT_ENABLED=1` en `infra/cloudflare/desk-urls.test.env` |
| Env build | Opcional `NEXT_PUBLIC_META_APP_ID` desde `.env.test` vía `export_dashboard_build_env` (o solo public API) |
| Componente | `WhatsAppConnectPanel.tsx` — SDK loader, listener `message`, botón, estados |
| Ubicación | `configuracion/page.tsx` tab `web` o restaurar `?tab=whatsapp` sin redirect a `web` |
| Sin copy tutorial | Solo título corto + botón + estado/error (regla UI del repo) |

SDK: script `https://connect.facebook.net/en_US/sdk.js`, `FB.init({ appId, version: META_GRAPH_VERSION, cookie: true })`.

---

## Variables y secretos

| Variable | Dónde | Test piloto |
|----------|--------|-------------|
| `META_APP_ID` | Worker var | Ya |
| `META_APP_SECRET` | Worker **secret** | Añadir a `.env.test` + `sync-secrets.sh` |
| `WHATSAPP_EMBEDDED_CONFIG_ID` | Worker var | Ya |
| `META_GRAPH_VERSION` | Worker var | v26.0 |
| `WHATSAPP_CONNECT_ENABLED` | Worker var (gate API) | `1` solo test |
| `NEXT_PUBLIC_WHATSAPP_CONNECT_ENABLED` | Build dashboard | `1` solo test |

No exponer `META_APP_SECRET` al cliente.

---

## Criterios de aceptación (piloto Snack Bar Norte)

1. Admin en `test-desk.rekov.co` conecta WhatsApp sin visitar Ops.
2. `GET /v1/admin/whatsapp` → `status: connected`, `webhookSubscribed: true`.
3. Mensaje entrante al número → evento en `whatsapp_delivery_log` y respuesta IA (smoke existente).
4. Ops sigue pudiendo ver/editar la misma org si hace falta rescate.
5. Con flag `0`, la UI no muestra el botón (prod sin cambios hasta release).

---

## Plan de implementación (tareas)

| # | Tarea | Est. |
|---|--------|------|
| 1 | `META_APP_SECRET` en secrets + deploy test | 0.5 h |
| 2 | Meta OAuth dominios / redirect test app | 0.5 h (config) |
| 3 | `embedded-signup.ts` + token exchange | 2 h |
| 4 | `admin-whatsapp.ts` routes + registrar en app | 1 h |
| 5 | `WhatsAppConnectPanel` + configuracion tab | 3 h |
| 6 | Public config endpoint + flags test | 0.5 h |
| 7 | Prueba E2E Snack Bar Norte + nota en runbook | 1 h |

**Total ~1 día** foco; fase 1.1 OTP/PIN residual si Meta no deja número listo (+0.5–1 d).

---

## Despliegue piloto

```bash
# Tras implementar código
npm run desk:secrets:test   # incluye META_APP_SECRET
npm run desk:deploy:test    # API + dashboard (+ ops)
```

Smoke: `curl` webhook verify (ya); nuevo script opcional `scripts/smoke-whatsapp-admin.sh` con JWT de prueba.

---

## Riesgos

| Riesgo | Mitigación |
|--------|------------|
| Exchange falla (redirect/domains) | Probar en Meta debugger; alinear redirect exacto |
| Token corto / permisos insuficientes | Documentar scopes en config de login; fallback Ops |
| Número no registrado post-popup | v1.1 reusa `register`/`verify-code` en admin |
| Cliente sin billing Meta | Mensaje de error Graph claro; no bloquear Desk |

---

## Después del piloto

- Activar prod: app **Desk** prod, mismas piezas, `WHATSAPP_CONNECT_ENABLED=1` en production urls.
- Documentar en `whatsapp-onboarding.md` sección “Autoservicio Embedded Signup”.
- Valorar quitar pegado de token en Ops para tenants con signup (solo lectura en Ops).