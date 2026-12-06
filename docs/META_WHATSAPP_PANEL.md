# Meta / WhatsApp — qué está listo

Cada negocio conecta su propio WABA desde Desk. Los mensajes de comprador usan
el agente comercial con catálogo, carrito, checkout, documentos RAG y escalado
a humano; los teléfonos registrados como operadores usan el agente de gestión
con una sesión separada. Los productos de Desk son la fuente de verdad y la
sincronización a Meta mantiene el catálogo de WhatsApp alineado.

Requiere `NEXT_PUBLIC_WHATSAPP_CONNECT_ENABLED=1` y WABA conectado.

## Panel web

- **Configuración → WhatsApp:** conectar / desconectar la línea (Embedded Signup).
- **Operadores:** `GET/PATCH /v1/admin/whatsapp/operators` (lista de teléfonos modo admin por WA; sin formulario dedicado en panel aún).
- **Catálogo Desk:** `/dashboard/products` (independiente de Meta Commerce).
- **Saludos / despedida:** Configuración → IA (chat web; no son plantillas de Meta).

## API (operador por WhatsApp o integraciones futuras)

| Acción | REST |
|--------|------|
| Plantillas Meta (cache / crear / sync) | `/v1/admin/whatsapp/templates*` |
| Catálogo Commerce Meta | `/v1/admin/whatsapp/meta-catalog*` |
| Operadores admin | `/v1/admin/whatsapp/operators` |

## Por chat WhatsApp (modo operador)

Con `WHATSAPP_OPERATOR_MODE=1`, un teléfono en la lista de operadores que escribe al número Business dispara el agente **wa-admin** (`packages/runtime/src/wa-admin/`) y herramientas en `packages/platform-api/src/lib/wa-admin/executor.ts`.

## Visitante en WhatsApp

Mismo Conversation DO que el chat web. Salida vía `planWhatsAppOutbound` + cache de respuestas interactivas (`wa-choice-reply-cache`). Ver flujo en código: `whatsapp-visitor-inbound.ts`.

## Lo que Meta no deja hacer por API

- Editar texto de una plantilla aprobada (borrar + crear).
- Algunos cambios de catálogo sin Commerce Manager.

Documentación Meta: [Message Templates](https://developers.facebook.com/docs/whatsapp/business-management-api/message-templates/), [Product Catalog](https://developers.facebook.com/docs/whatsapp/cloud-api/guides/sell-products-and-services).
