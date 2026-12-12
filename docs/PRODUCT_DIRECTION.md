# Desk — dirección de producto

## Producto

Desk brinda chat web y WhatsApp, tienda hosted, bandeja humana, documentos de conocimiento, memoria, integraciones y automatizaciones. Cada organización conecta su propio proveedor de IA desde **Configuración → IA**. Desk opera la aplicación y la infraestructura; el consumo del modelo se cobra a la cuenta del proveedor conectada.

Proveedores disponibles: Google Gemini, Anthropic Claude, OpenAI y APIs compatibles con OpenAI. Las claves se cifran por organización y solo se muestran como configuradas después de guardarlas.

## Documentos y ventas

Los documentos que se cargan en Desk sirven como conocimiento para la IA. Catálogo, carrito, pedidos, checkout, pagos del negocio e integraciones siguen funcionando.

Desk no ofrece emisión de documentos fiscales ni venta de paquetes de documentos. Los pedidos del negocio no solicitan datos tributarios para generar facturas y no disparan emisión fiscal automática.

## Cobro de Desk

Desk cobra por la infraestructura y capacidades que opera: puestos del equipo, canales y capacidades conectadas. Los mensajes son ilimitados; no se venden créditos de IA ni se cobra por modelo. El tenant conecta su proveedor de IA y WhatsApp. La suscripción del plan de Desk y los pagos de ventas del negocio son flujos separados.

### Precios de referencia (USD/mes)

| Plan | Precio | Mensajes | Puestos | Enfoque |
|---|---:|---:|---:|---|
| Starter | $19 | Ilimitados | 3 | Un negocio pequeño |
| Growth | $49 | Ilimitados | 10 | Equipo y sistemas conectados |
| Business | $99 | Ilimitados | 35 | Operación avanzada |

Los límites de fuentes, bots, integraciones, retención y WhatsApp se expresan como capacidades concretas por plan. Los precios en Creem deben mantenerse alineados antes de anunciar cambios.

## Estado de la migración

- Los límites de planes son puestos y capacidades, no créditos de IA.
- Configuración cifrada por organización para OpenAI, Anthropic, Gemini y OpenAI compatible está conectada al chat.
- El índice RAG/embeddings y el runtime aún requieren migración fuera de Cloudflare y reindexación antes de considerar retirada completa.
- La app y almacenamiento siguen desplegados sobre Cloudflare. Falta diseñar y ejecutar la migración de runtime, datos, archivos, vectores, colas, WhatsApp y despliegues.
- Historiales fiscales creados anteriormente se conservan. La integración está retirada y las claves externas guardadas se eliminan durante el despliegue.
