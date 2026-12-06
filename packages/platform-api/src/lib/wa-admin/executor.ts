import { truncateToolOutput } from "@chatbot/runtime/harness/setup-output";
import type { Env } from "../../types";
import { randomId } from "../http";
import { invalidateBotCache } from "../tenant-cache";
import {
  createMetaMessageTemplate,
  deleteMetaMessageTemplate,
  listLocalWhatsAppTemplates,
  syncMetaTemplatesFromGraph,
} from "../meta-whatsapp/meta-templates";
import { issueMagicCatalogLink } from "../magic-catalog-token";
import {
  waAdminAfterProductMutation,
  waAdminCreateProduct,
  waAdminDeleteProduct,
  waAdminFindProductByName,
  waAdminUpdateProduct,
} from "./wa-admin-products";
import {
  getLinkedMetaCatalogs,
  linkMetaCatalogToWaba,
} from "../meta-whatsapp/meta-catalog";
import type { OrgWhatsAppAccountRow } from "../meta-whatsapp/org-whatsapp-store";
import { metaSendWhatsAppTemplate } from "../meta-whatsapp/send-template";
import {
  addOperatorPhone,
  listOperatorPhones,
  removeOperatorPhone,
} from "../meta-whatsapp/wa-operator-store";
import {
  listDeskProductsForWaAdmin,
  pushDeskProductToMetaCatalog,
  syncPendingDeskProductsToMeta,
} from "../meta-whatsapp/meta-product-sync";
import { getOrgWhatsAppAccount } from "../meta-whatsapp/org-whatsapp-store";

export type WaAdminExecutorContext = {
  env: Env;
  orgId: string;
  botId: string;
  account: OrgWhatsAppAccountRow;
  operatorWaId: string;
};

export async function executeWaAdminMetaTool(
  ctx: WaAdminExecutorContext,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  const { env, orgId, botId, account, operatorWaId } = ctx;

  const audit = async () => {
    await env.DB.prepare(
      `INSERT INTO setup_agent_audit (id, org_id, bot_id, user_id, tool_name)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(randomId(), orgId, botId, `wa:${operatorWaId}`, name)
      .run()
      .catch(() => undefined);
  };

  let raw: string;

  switch (name) {
    case "wa_admin_list_operators": {
      const phones = await listOperatorPhones(env, orgId);
      raw = JSON.stringify({ ok: true, phones, count: phones.length });
      break;
    }

    case "wa_admin_add_operator": {
      if (args.confirm !== true) {
        raw = JSON.stringify({ error: "confirm_required" });
        break;
      }
      await audit();
      const phoneArg = String(args.phone ?? "").trim();
      const target =
        !phoneArg || phoneArg === "self" || phoneArg === "yo"
          ? operatorWaId
          : phoneArg;
      const added = await addOperatorPhone(env, orgId, target);
      raw = JSON.stringify(added);
      break;
    }

    case "wa_admin_remove_operator": {
      if (args.confirm !== true) {
        raw = JSON.stringify({ error: "confirm_required" });
        break;
      }
      await audit();
      const removed = await removeOperatorPhone(
        env,
        orgId,
        String(args.phone ?? ""),
      );
      raw = JSON.stringify(removed);
      break;
    }

    case "wa_admin_workspace_status": {
      const templates = await listLocalWhatsAppTemplates(env, orgId).catch(
        () => [],
      );
      const operators = await listOperatorPhones(env, orgId);
      const catalogId = account.meta_catalog_id?.trim() || null;
      raw = JSON.stringify({
        ok: true,
        wabaId: account.waba_id,
        phoneNumberId: account.phone_number_id,
        displayPhoneNumber: account.display_phone_number,
        status: account.status,
        metaCatalogId: catalogId,
        templateCount: templates.length,
        operatorCount: operators.length,
        botId,
      });
      break;
    }

    case "wa_admin_meta_list_templates": {
      await audit();
      const synced = await syncMetaTemplatesFromGraph(env, orgId, account);
      if (!synced.ok) {
        raw = JSON.stringify({ error: synced.error });
        break;
      }
      const local = await listLocalWhatsAppTemplates(env, orgId);
      raw = JSON.stringify({
        ok: true,
        synced: synced.synced,
        templates: synced.templates.slice(0, 30),
        cached: local.map((t) => ({
          name: t.template_name,
          language: t.language,
          status: t.status,
          category: t.category,
        })),
      });
      break;
    }

    case "wa_admin_meta_delete_template": {
      if (args.confirm !== true) {
        raw = JSON.stringify({ error: "confirm_required" });
        break;
      }
      await audit();
      const deleted = await deleteMetaMessageTemplate(env, orgId, account, {
        name: String(args.name ?? ""),
        language: args.language != null ? String(args.language) : null,
      });
      raw = JSON.stringify(deleted);
      break;
    }

    case "wa_admin_meta_create_template": {
      await audit();
      const category = String(args.category ?? "").toUpperCase();
      if (
        category !== "UTILITY" &&
        category !== "MARKETING" &&
        category !== "AUTHENTICATION"
      ) {
        raw = JSON.stringify({ error: "invalid_category" });
        break;
      }
      const components = args.components;
      if (!Array.isArray(components)) {
        raw = JSON.stringify({ error: "components_must_be_array" });
        break;
      }
      const created = await createMetaMessageTemplate(env, orgId, account, {
        name: String(args.name ?? ""),
        language: String(args.language ?? ""),
        category,
        components: components as Record<string, unknown>[],
        allowCategoryChange: args.allowCategoryChange === true,
      });
      raw = JSON.stringify(created);
      break;
    }

    case "wa_admin_meta_send_template_test": {
      await audit();
      const sent = await metaSendWhatsAppTemplate(env, account, operatorWaId, {
        name: String(args.name ?? ""),
        language: String(args.language ?? ""),
        bodyParameters: Array.isArray(args.bodyParameters)
          ? args.bodyParameters.map((p) => String(p))
          : undefined,
      });
      raw = JSON.stringify(sent);
      break;
    }

    case "wa_admin_meta_link_catalog": {
      await audit();
      const linked = await linkMetaCatalogToWaba(
        env,
        orgId,
        account,
        String(args.catalogId ?? ""),
      );
      raw = JSON.stringify(linked);
      break;
    }

    case "wa_admin_meta_get_catalog": {
      const info = await getLinkedMetaCatalogs(env, account);
      raw = JSON.stringify(info);
      break;
    }

    case "wa_admin_desk_find_products": {
      const query = String(args.query ?? args.name ?? "").trim();
      if (!query) {
        raw = JSON.stringify({ error: "query_required" });
        break;
      }
      const found = await waAdminFindProductByName(env, orgId, query);
      raw = JSON.stringify({ ok: true, products: found });
      break;
    }

    case "wa_admin_desk_upsert_product": {
      await audit();
      const productId = String(args.productId ?? "").trim();
      const syncMeta = args.syncMeta !== false;
      const status =
        args.status === "published" || args.status === "draft"
          ? args.status
          : undefined;

      if (productId) {
        const patch: Parameters<typeof waAdminUpdateProduct>[3] = {};
        if (args.name != null) patch.name = String(args.name);
        if (args.description !== undefined) {
          patch.description =
            args.description == null ? null : String(args.description);
        }
        if (args.priceCents != null) patch.priceCents = Number(args.priceCents);
        if (args.currency != null) patch.currency = String(args.currency);
        if (status) patch.status = status;
        if (args.category !== undefined) {
          patch.category =
            args.category == null ? null : String(args.category);
        }
        if (args.stockQty !== undefined) {
          patch.stockQty =
            args.stockQty == null ? null : Number(args.stockQty);
        }
        if (args.imageUrl !== undefined) {
          patch.imageUrl =
            args.imageUrl == null ? null : String(args.imageUrl);
        }
        const updated = await waAdminUpdateProduct(env, orgId, productId, patch);
        if (!updated.ok) {
          raw = JSON.stringify(updated);
          break;
        }
        const fresh = (await getOrgWhatsAppAccount(env, orgId)) ?? account;
        const meta = await waAdminAfterProductMutation(
          env,
          orgId,
          fresh,
          productId,
          syncMeta,
        );
        raw = JSON.stringify({ ok: true, productId, ...meta });
        break;
      }

      const priceCents = Number(args.priceCents);
      if (!String(args.name ?? "").trim()) {
        raw = JSON.stringify({ error: "name_required" });
        break;
      }
      if (!Number.isFinite(priceCents) || priceCents < 0) {
        raw = JSON.stringify({ error: "priceCents_required" });
        break;
      }
      const created = await waAdminCreateProduct(env, orgId, {
        name: String(args.name),
        priceCents,
        description:
          args.description == null ? null : String(args.description),
        currency: args.currency != null ? String(args.currency) : "COP",
        status: status ?? "draft",
        category: args.category != null ? String(args.category) : null,
        stockQty: args.stockQty != null ? Number(args.stockQty) : null,
        imageUrl: args.imageUrl != null ? String(args.imageUrl) : null,
      });
      if (!created.ok) {
        raw = JSON.stringify(created);
        break;
      }
      const fresh = (await getOrgWhatsAppAccount(env, orgId)) ?? account;
      const meta = await waAdminAfterProductMutation(
        env,
        orgId,
        fresh,
        created.id,
        syncMeta && (status ?? "draft") === "published",
      );
      raw = JSON.stringify({ ok: true, productId: created.id, ...meta });
      break;
    }

    case "wa_admin_desk_delete_product": {
      if (args.confirm !== true) {
        raw = JSON.stringify({ error: "confirm_required" });
        break;
      }
      await audit();
      const productId = String(args.productId ?? "").trim();
      if (!productId) {
        raw = JSON.stringify({ error: "productId_required" });
        break;
      }
      const deleted = await waAdminDeleteProduct(env, orgId, productId);
      raw = JSON.stringify(deleted);
      break;
    }

    case "wa_admin_send_products_panel_link": {
      await audit();
      const link = await issueMagicCatalogLink(env, orgId, operatorWaId);
      raw = JSON.stringify(link);
      break;
    }

    case "wa_admin_desk_list_products": {
      const limit = Math.min(
        25,
        Math.max(1, Number(args.limit) || 15),
      );
      const products = await listDeskProductsForWaAdmin(env, orgId, limit);
      raw = JSON.stringify({
        ok: true,
        products: products.map((p) => ({
          id: p.id,
          name: p.name,
          priceCents: p.price_cents,
          currency: p.currency,
          metaSyncStatus: p.meta_sync_status,
          metaRetailerId: p.meta_retailer_id,
        })),
      });
      break;
    }

    case "wa_admin_meta_sync_product": {
      await audit();
      const fresh = (await getOrgWhatsAppAccount(env, orgId)) ?? account;
      const pushed = await pushDeskProductToMetaCatalog(
        env,
        orgId,
        fresh,
        String(args.productId ?? ""),
      );
      raw = JSON.stringify(pushed);
      break;
    }

    case "wa_admin_meta_sync_catalog": {
      await audit();
      const fresh = (await getOrgWhatsAppAccount(env, orgId)) ?? account;
      const batch = await syncPendingDeskProductsToMeta(env, orgId, fresh, 50);
      raw = JSON.stringify(batch);
      break;
    }

    case "wa_admin_set_instructions": {
      await audit();
      const instructions = String(args.instructions ?? "").slice(0, 24_000);
      if (!instructions.trim()) {
        raw = JSON.stringify({ error: "instructions_required" });
        break;
      }
      await env.DB.prepare(
        `UPDATE bots SET system_prompt = ? WHERE id = ? AND org_id = ?`,
      )
        .bind(instructions, botId, orgId)
        .run();
      await invalidateBotCache(env, botId);
      raw = JSON.stringify({ ok: true, chars: instructions.length });
      break;
    }

    default:
      raw = JSON.stringify({ error: "unknown_tool" });
  }

  return truncateToolOutput(raw);
}