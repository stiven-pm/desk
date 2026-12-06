# Desk — precios (referencia)

Producto **chat web + tienda hosted + bandeja**. Copy público: `packages/domain/src/marketing.ts`.

## Planes (USD/mes)

| Plan | Precio de referencia actual | Mensajes | IA |
|------|--------|--------------|----|
| Starter | **19** | Ilimitados | Cuenta del cliente |
| Growth | **49** | Ilimitados | Cuenta del cliente; JCFlow disponible |
| Business | **99** | Ilimitados | Cuenta del cliente; JCFlow disponible |

Incluye infraestructura Desk y límites de puestos/bots/RAG en `plans.ts`. El cliente conecta y paga directamente su proveedor de IA y WhatsApp. JCFlow se reserva para Growth y Business; cupos y paquetes de documentos aún no tienen precio aprobado.

Los importes $19/$49/$99 son los precios que figuran hoy en el código de marketing, no un cambio de checkout. Si se bajan, actualizar Creem antes de anunciarlo. No se ha fijado tarifa de documentos JCFlow.

## Economía y venta

| Doc | Contenido |
|-----|-----------|
| `UNIT_ECONOMICS.md` | Márgenes stress por plan, bandas Ops, error Business/1.10 |
| `COST_PER_MESSAGE.md` | Desglose Cloudflare por mensaje |
| `POSITIONING.md` | ICP, sí/no, brechas (catálogo panel, Creem wallet) |
| `CREEM_AND_PRICING.md` | SKUs Creem |

COGS y márgenes: solo `economics.ts` + Ops (`requireOps`) + docs internos — **nunca** en `/dashboard` ni APIs `/v1/admin/*` para tenants.
