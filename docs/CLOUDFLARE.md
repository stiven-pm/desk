# Desk — infraestructura actual en transición

Este documento describe el despliegue que aún está activo. La decisión de producto es migrar Desk fuera de Cloudflare; no borrar recursos existentes hasta mover y verificar datos, archivos, vectores, colas, secretos, canales y dominios.

## Hostnames

| | Production | Test |
|--|------------|------|
| Desk y control Rekov | `https://desk.rekov.co` | `https://test.desk.rekov.co` |
| Empresa (ejemplo) | `https://acme.desk.rekov.co` | `https://acme.test.desk.rekov.co` |
| Control de plataforma (Rekov) | `https://control.desk.rekov.co` | `https://control.test.desk.rekov.co` |
| API | `https://api-desk.rekov.co` | `https://api-test-desk.rekov.co` |
| D1 | `desk-control` | `desk-control-test` |
| Creem webhook | `…/webhooks/creem` | `…/webhooks/creem` |

The deploy provisioner creates and proxies the wildcard DNS records for Worker
routes: `*.desk.rekov.co` and `*.test.desk.rekov.co`. If there is no origin
server, it uses Cloudflare's reserved `AAAA 100::` placeholder. It needs a token
with `Zone / DNS / Edit`; set `CF_DNS_API_TOKEN` in `.env.production` and
`.env.test`. `CF_API_TOKEN` is used as a fallback. Run `npm run desk:dns:provision`
to provision both environments; normal deploys also run the matching step.

## Migraciones D1

`infra/cloudflare/d1-schema/SCHEMA_BASELINE.sql` contiene la captura de esquema
consolidada para una base nueva. Las bases existentes siguen aplicando las
migraciones numeradas en `infra/cloudflare/d1/`, porque Wrangler necesita su
historial para evitar repetir DDL sobre los datos actuales.

## IA (Rekov opera el proveedor)

Ver **[AI.md](./AI.md)** (Workers AI, DO + Vectorize, WebSocket, timeouts). Resumen: binding `[ai]` en el Worker; modelos en vars (`WORKERS_AI_*`); sin API keys externas; clientes no ven credenciales de IA.

## Vectorize

Dimensiones del índice = las del modelo de embeddings (`EMBEDDING_DIMENSIONS`, por defecto **1024** con BGE-M3). Si migras de OpenAI (1536), crea un índice nuevo y re-ingesta documentos.

## Email

- `[[send_email]]` (binding `EMAIL`) + `DESK_FROM_EMAIL` con dominio verificado en Cloudflare Email Sending.

Sin email configurado, las invitaciones siguen mostrando el link en Ops/UI.

## Deploy (como Flatbase: un comando)

`prepare-deploy` corre **antes** de cada deploy (provision D1/KV/DNS si faltan,
IDs en `.env`, `wrangler.toml` generado y migraciones D1). El panel de control
se construye como `desk-ops-dashboard`, separado de la vista para clientes.

**Primera vez** (secretos desde Flatbase):

```bash
npm run env:sync-flatbase
npm run cf:secrets:sync:test
npm run cf:test:deploy
```

**Siguientes veces:**

```bash
npm run cf:test:deploy
```

Flatbase guarda los UUID de D1/KV en su `wrangler.toml` (`flatbase-control-test`). Desk usa recursos distintos (`desk-control-test`, etc.); el deploy los crea en la cuenta si no existen.

Scripts opcionales (debug): `wrangler:render`, `cf:bindings:resolve`, `cf:provision:test`, `d1:migrate:test`.

## Ops login

1. En `.env.test` / `.env.production`: `OPS_BOOTSTRAP_ADMIN_EMAILS` (emails permitidos) y `OPS_BOOTSTRAP_PASSWORD`.
2. `npm run desk:secrets:test` (o `prod`) sube `OPS_BOOTSTRAP_PASSWORD` al Worker.
3. Entra en el login ops del mismo host del panel:
   - **Test:** `https://test-desk.rekov.co/dashboard/ops/login` (o legacy `https://ops-test-desk.rekov.co`).
   - **Prod:** `https://desk.rekov.co/dashboard/ops/login`.
   Email debe estar en `OPS_BOOTSTRAP_ADMIN_EMAILS` (p. ej. `ops@rekov.co`); contraseña = secreto `OPS_BOOTSTRAP_PASSWORD` del Worker (`npm run desk:secrets:prod`).
4. Comprueba desde tu máquina: `npm run desk:smoke:test` (debe terminar en `smoke ok`).
5. Si el navegador muestra **HTTP 403 Access denied** (página genérica de Chrome, sin formulario “Desk · ops”):
   - Prueba ventana de incógnito o otro navegador.
   - Revisa **Zero Trust → Access** por una app que cubra `ops-test-desk.rekov.co` o `*.rekov.co`.
   - El panel ops no usa Access por defecto; solo login email/contraseña del Worker.
6. Crear org → invitación al owner → aceptar en el link.
