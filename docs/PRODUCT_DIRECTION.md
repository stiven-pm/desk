# Desk — dirección de producto propuesta

## Decisión

Desk deja de vender una IA incluida y administrada por Rekov. Cada organización conecta su propio proveedor y su propia API key desde **Configuración → IA**. Desk brinda la aplicación, agentes y herramientas, memoria y contexto del negocio, integraciones, canales y automatizaciones. El consumo del modelo se factura al cliente directamente por su proveedor.

Proveedores objetivo: Google Gemini, Anthropic Claude, OpenAI y APIs compatibles con OpenAI. La clave se guarda cifrada por organización, nunca vuelve a mostrarse y solo se permite a roles autorizados editarla. El usuario selecciona proveedor, modelo y parámetros disponibles. El setup de Desk no debe exponer secretos al navegador después de guardarlos.

## Facturación electrónica opcional

En **Configuración → Facturación electrónica**, el negocio puede activar JCFlow y guardar credenciales distintas para pruebas y producción. Para cada venta, Desk construye el documento desde la venta y envía automáticamente:

- ID de factura de origen.
- Ambiente JCFlow elegido en la configuración del negocio.
- Tipo de documento: factura electrónica (único tipo soportado por Desk).

No se emitirán notas débito ni crédito desde Desk. La activación es optativa. Las credenciales pertenecen al tenant y deben cifrarse y limitarse a roles autorizados. El flujo debe registrar el identificador de emisión de JCFlow y ser idempotente para evitar facturas duplicadas ante reintentos; producción debe tener confirmación/controles operativos antes de habilitar automatización sin revisión.

Referencia de flujo existente: `../infra/support/itflow/jcflow.php` y módulo interno JCFlow. Desk debe integrar el contrato API de JCFlow, no depender de la sesión o interfaz web de ITFlow.

## Cobro de Desk

Desk cobra por la infraestructura y capacidades que opera: puestos del equipo, canales y capacidades conectadas. Los mensajes son ilimitados; no se venden créditos de IA ni se cobra por modelo. El tenant conecta su propio proveedor de IA y WhatsApp. Facturación JCFlow solo se ofrece en Growth y Business; esos planes deben incluir un cupo de documentos y admitir paquetes adicionales. El volumen y precio de dichos paquetes siguen pendientes de confirmar con la tarifa contractual de JCFlow.

La tarjeta y suscripción de Desk siguen pasando por el checkout de Desk. Los pagos de ventas del negocio continúan conectados al proveedor de pagos que configure el propio negocio; son flujos distintos.

### Propuesta inicial de precios (USD/mes)

Importes de lanzamiento propuestos, sujetos a validar costos de infraestructura y precios de WhatsApp antes de publicarlos. La tarifa busca cubrir infraestructura con margen pequeño; el costo de modelos recae en la cuenta del cliente.

| Plan | Precio propuesto | Mensajes incluidos | Puestos incluidos | Enfoque |
|---|---:|---:|---:|---|
| Starter | $19 | Ilimitados | 3 | Un negocio pequeño; sin facturación JCFlow |
| Growth | $49 | Ilimitados | 10 | Equipo y facturación JCFlow |
| Business | $99 | Ilimitados | 35 | Operación avanzada y facturación JCFlow |

Los límites de fuentes, bots, integraciones, retención y WhatsApp se expresan como capacidades concretas por plan. No publicar un precio menor hasta que Creem y el catálogo comercial estén actualizados. Precio de documento incluido y de paquetes JCFlow queda pendiente de validar con Rekov/JCFlow.

## Cambios necesarios en el producto

1. Sustituir Workers AI como proveedor implícito por una capa multi-proveedor con adaptadores Gemini, Anthropic, OpenAI y OpenAI-compatible; embeddings también deben tener proveedor configurable o un servicio de indexación definido explícitamente.
2. Añadir gestión segura de proveedores y credenciales en Configuración → IA, con validación de conexión y selector de modelo.
3. Retirar créditos IA, wallet y recargas de la experiencia comercial y de los límites de tenant; no presentar tokens o costes del proveedor como unidad facturable.
4. Mantener mensajes ilimitados; cobrar puestos y capacidades adicionales con reglas visibles.
5. Integrar JCFlow solo en Growth/Business, validar la API key, mostrar requisitos del emisor y guardar de la respuesta el ID, prefijo, consecutivo, CUFE y QR de factura electrónica.
6. Mantener la integración de WhatsApp conectable por tenant y definir claramente qué costos de Meta paga directamente el cliente y cuáles se incluyen o revenden en Desk.
7. Retirar Cloudflare como decisión de arquitectura/IA. Elegir y documentar el runtime e infraestructura de aplicación antes de migrar despliegues; este cambio de dirección no implica borrar datos o recursos existentes.

## Estado de migración

- Precios y copy objetivo actualizados en el código del producto; los importes reales de checkout Creem todavía necesitan cambio en el catálogo de Creem.
- Los mensajes no tienen tope comercial; la recarga de créditos de IA se retiró del panel cliente. Los límites de planes son puestos y capacidades.
- Configuración cifrada por organización para OpenAI, Anthropic, Gemini y OpenAI compatible añadida a Configuración → IA y conectada al chat principal.
- El chat ya no debe usar un fallback de modelo de plataforma cuando el tenant no conecta una API key. El índice RAG/embeddings y el runtime aún requieren migración fuera de Cloudflare y reindexación antes de considerar retirada completa.
- La app y almacenamiento siguen desplegados sobre Cloudflare. Falta diseñar y ejecutar la migración de runtime, datos, archivos, vectores, colas, WhatsApp y despliegues.
- Desk guarda API keys separadas de pruebas y producción para JCFlow y, al conectarlas, consulta el contexto de la clave, empresa, resolución electrónica activa, próximo consecutivo y disponibilidad de documentos con `/api-keys/test`, `/empresas/`, `/resolucionesfacturacions/`, `/facturacion/consecutivo/1` y `/facturacion/suscripcion`. El snapshot de cada ambiente se muestra en Configuración y puede actualizarse manualmente; el consecutivo consultado es informativo, y JCFlow reserva el real atómicamente al emitir. Al pagarse una venta, Desk envía una factura electrónica con referencia idempotente y conserva ID, prefijo, consecutivo, CUFE y QR que devuelve JCFlow. El precio del producto ya incluye IVA del 19 %: se extrae la base del valor cobrado para que la factura no vuelva a sumar IVA. La validación de la API key y sincronización de metadata no emiten documentos.

Esta rama contiene el primer tramo de migración de planes, chat y facturación. Aún faltan cupos/paquetes facturables de documentos, integración de descarga/entrega PDF/XML desde Desk (JCFlow envía el XML por correo según su API), proveedor de embeddings sin Cloudflare y migración de infraestructura. El estado de DIAN se sincroniza por hora cuando JCFlow devuelve ID de empresa y de documento. Los precios de Creem no se cambiaron en esta rama.
