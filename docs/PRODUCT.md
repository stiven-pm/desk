# Desk — qué es y estado del producto

## Qué es este repositorio

Plataforma **Desk** de **Rekov Systems**: SaaS multi-tenant de **atención al cliente por chat con IA**. No es contact center omnicanal ni BaaS.

| Capa | Qué hace |
|------|----------|
| **Marketing** | `desk.rekov.co` — landing, `/plataforma`, precios, legal |
| **App tenant** | Registro, panel, bots, documentos, integraciones, billing |
| **Chat alojado** | `/chat/{orgSlug}` — usuario final |
| **Runtime actual (en migración)** | Workers + Durable Objects — conversaciones, RAG, tools HTTP/OpenAPI/MCP |
| **Ops** | `ops-desk.rekov.co` — operación interna Rekov |

**Mensaje:** asistente con **tus documentos y datos conectados**, **cupos y precio mensual claros**, **handoff a humanos** con contexto.

**Desk ≠ Flatbase:** Flatbase es BaaS (SQLite edge, auth, storage). Desk es **soporte conversacional**; puede consumir APIs, no vende “capa de datos unificada”.

**Competencia aproximada:** chat + conocimiento + escalado (Tidio, Intercom Fin, Crisp…), no suites de voz/WhatsApp masivo.

Identidad visual: [BRANDING.md](./BRANDING.md). Posicionamiento extendido: [POSITIONING.md](./POSITIONING.md).

## Superficies

| Superficie | URL | Quién |
|------------|-----|--------|
| Marketing | `desk.rekov.co` | Público |
| App | `/dashboard` | Admin tenant |
| Chat | `/chat/{orgSlug}` | Usuario final |
| Ops | `ops-desk.rekov.co` | Rekov |

## Planes

**Starter**, **Growth**, **Business** — `packages/domain/src/plans.ts`. Precios objetivo USD en `packages/domain/src/marketing.ts`.

| Plan | Precio | IA | Mensajes / mes | Bots | Docs RAG | Asientos | Retención |
|------|--------|----------------|----------------|------|----------|----------|-----------|
| **Starter** | $19 | Cuenta del cliente | 2 500 | 1 | 20 | 3 | 30 días |
| **Growth** | $49 | Cuenta del cliente | 12 000 | 5 | 40 | 10 | 60 días |
| **Business** | $99 | Cuenta del cliente | 50 000 | 25 | 120 | 35 | 90 días |

La IA debe usar las credenciales del proveedor que configure cada organización. Los precios de arriba son objetivos de migración; actualizar los productos y precios del checkout Creem es una tarea operativa separada.

Integraciones HTTP/MCP/conectores: **todos los planes** (límites numéricos en `plans.ts`). Business añade shell enterprise y retención larga.

Purga: cron `0 3 * * *` — D1 + estado DO (`/purge`) según `logRetentionDays`.

## Paridad test ↔ producción

Mismo código y mismos scripts; solo cambian URLs, productos Creem y flags en `.env`:

| Aspecto | Test | Producción |
|---------|------|------------|
| Deploy | `npm run desk:deploy:test` | `npm run desk:deploy:prod` |
| Secretos | `desk:secrets:test` | `desk:secrets:prod` |
| Smoke | `npm run desk:smoke:test` | `npm run desk:smoke:prod` |
| Registro | `SIGNUPS_OPEN=false` (default render) | `SIGNUPS_OPEN=true` (default render) |
| Creem API | `test-api.creem.io` | `api.creem.io` |

Si `desk:smoke:test` pasa, el binario desplegado en prod es el mismo; falta solo `desk:deploy:prod` (+ secretos OAuth/Creem en cada entorno).

OAuth Google (mismo app o dos clientes): redirect URI

- Test: `https://api-test-desk.rekov.co/v1/admin/oauth/google/callback`
- Prod: `https://api-desk.rekov.co/v1/admin/oauth/google/callback`

Vars en `.env.*`: `GOOGLE_OAUTH_CLIENT_ID`, …; secretos vía `desk:secrets:*` (`*_CLIENT_SECRET`).

## Capacidades (resumen)

| Capacidad | Estado |
|-----------|--------|
| Chat público + RAG + Workers AI | ✓ |
| Inbox / handoff humano | ✓ |
| Billing Creem | ✓ |
| Integraciones Growth+ (OpenAPI, HTTP, MCP, conectores, webhooks) | ✓ |
| Widget CDN `/cdn/desk-widget.js` | ✓ |
| Analytics tenant (`/dashboard/analytics`) | ✓ |
| Purga logs + DO | ✓ |

## Panel vs chat público

| Quién | Cómo entra | Para qué |
|-------|------------|----------|
| **Cliente / usuario final** | Enlace `/chat/{orgSlug}` o widget en la web de la empresa | Preguntar, pedir soporte, sin cuenta Desk |
| **Equipo de la empresa** | Login en Desk (`/login`) | Conocimiento, fuentes, bandeja, métricas, invitar colegas |

Roles del panel (`owner`, `admin`, `developer`, `agent`, `viewer`) controlan **el backoffice**, no el chat público.

## Gaps conocidos (no bloquean MVP)

1. **Catálogo nativo en panel** — venta vía tienda Desk + integraciones; falta UX “mis productos” (P0 en `SALES_AND_CHAT_ROADMAP.md`).
2. Chat por `botId` en URL (hoy: org slug, primer bot).
3. Widget / theme: paridad visual con web del cliente.
4. Productos Creem one-time para wallet en prod (`CREEM_PRODUCT_CREDITS_*`).
5. Métricas tenant resolución vs handoff.

## Comandos

[DEPLOY.md](./DEPLOY.md)
