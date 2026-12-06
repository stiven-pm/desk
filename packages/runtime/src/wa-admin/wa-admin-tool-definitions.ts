import type { LlmToolSchema } from "../integrations/types";

export const WA_ADMIN_TOOL_DEFINITIONS: LlmToolSchema[] = [
  {
    type: "function",
    function: {
      name: "wa_admin_list_operators",
      description: "Lista teléfonos operador que pueden usar este chat admin.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_add_operator",
      description:
        "Añade un operador por E.164 (puede ser otro admin del equipo).",
      parameters: {
        type: "object",
        properties: {
          phone: { type: "string" },
          confirm: { type: "boolean" },
        },
        required: ["phone", "confirm"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_remove_operator",
      description: "Quita un operador del acceso admin por WhatsApp.",
      parameters: {
        type: "object",
        properties: {
          phone: { type: "string" },
          confirm: { type: "boolean" },
        },
        required: ["phone", "confirm"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_workspace_status",
      description:
        "Estado WhatsApp del negocio: WABA, catálogo Meta ligado, plantillas en cache, operadores.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_list_templates",
      description:
        "Sincroniza y lista plantillas HSM desde Meta (estado PENDING/APPROVED/REJECTED).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_delete_template",
      description:
        "Borra una plantilla en Meta por nombre (irreversible). Pide confirmación antes.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          language: {
            type: "string",
            description: "Opcional si solo hay una variante por idioma.",
          },
          confirm: { type: "boolean" },
        },
        required: ["name", "confirm"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_create_template",
      description:
        "Crea una plantilla en Meta (queda en revisión). Nombre en minúsculas y guiones bajos.",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          language: {
            type: "string",
            description: "Código idioma, ej. es o es_CO",
          },
          category: {
            type: "string",
            enum: ["UTILITY", "MARKETING", "AUTHENTICATION"],
          },
          components: {
            type: "array",
            items: { type: "object" },
            description: "Componentes HEADER/BODY/FOOTER/BUTTONS según API Meta.",
          },
          allowCategoryChange: { type: "boolean" },
        },
        required: ["name", "language", "category", "components"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_send_template_test",
      description:
        "Envía una plantilla aprobada al teléfono del operador actual (prueba).",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string" },
          language: { type: "string" },
          bodyParameters: {
            type: "array",
            items: { type: "string" },
            description: "Valores para {{1}}, {{2}}, etc. en el cuerpo.",
          },
        },
        required: ["name", "language"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_link_catalog",
      description:
        "Vincula un catálogo de Commerce Manager al WABA (catalog_id numérico).",
      parameters: {
        type: "object",
        properties: {
          catalogId: { type: "string" },
        },
        required: ["catalogId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_get_catalog",
      description: "Lista catálogos Meta ligados al WABA y el id guardado en Desk.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_desk_find_products",
      description:
        "Busca productos por nombre parcial o id para editar o borrar.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_desk_upsert_product",
      description:
        "Crea o actualiza un producto en Desk. Precio en centavos (1500000 = $15.000 COP). status published dispara sync Meta si hay catálogo.",
      parameters: {
        type: "object",
        properties: {
          productId: {
            type: "string",
            description: "Si viene, actualiza; si no, crea.",
          },
          name: { type: "string" },
          description: { type: "string" },
          priceCents: { type: "number" },
          currency: { type: "string" },
          status: { type: "string", enum: ["draft", "published"] },
          category: { type: "string" },
          stockQty: { type: "number" },
          imageUrl: { type: "string" },
          syncMeta: {
            type: "boolean",
            description: "Default true: empuja a Meta si está published.",
          },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_desk_delete_product",
      description: "Elimina un producto de Desk por id (confirm: true).",
      parameters: {
        type: "object",
        properties: {
          productId: { type: "string" },
          confirm: { type: "boolean" },
        },
        required: ["productId", "confirm"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_send_products_panel_link",
      description:
        "Genera enlace temporal (1 h) al catálogo en el panel Desk para edición visual.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_desk_list_products",
      description:
        "Lista productos publicados en Desk con estado de sync Meta (meta_sync_status).",
      parameters: {
        type: "object",
        properties: {
          limit: { type: "number", description: "Máximo 25." },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_sync_product",
      description:
        "Empuja un producto publicado de Desk al catálogo Meta (requiere meta_catalog_id).",
      parameters: {
        type: "object",
        properties: {
          productId: { type: "string" },
        },
        required: ["productId"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_meta_sync_catalog",
      description:
        "Reintenta sync de productos publicados pendientes o con error hacia Meta (hasta 50).",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "wa_admin_set_instructions",
      description: "Actualiza las instrucciones del asistente público (system prompt).",
      parameters: {
        type: "object",
        properties: {
          instructions: { type: "string" },
        },
        required: ["instructions"],
      },
    },
  },
];