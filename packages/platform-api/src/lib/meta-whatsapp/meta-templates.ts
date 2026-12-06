import type { Env } from "../../types";
import { randomId } from "../http";
import { metaGraphFetch } from "./graph-client";
import {
  decryptAccountToken,
  type OrgWhatsAppAccountRow,
} from "./org-whatsapp-store";

export type MetaTemplateComponent = Record<string, unknown>;

export type MetaTemplateRow = {
  id: string;
  org_id: string;
  waba_id: string;
  template_name: string;
  language: string;
  status: string;
  category: string | null;
  components_json: string | null;
  synced_at: string;
};

type GraphTemplate = {
  id?: string;
  name?: string;
  status?: string;
  language?: string;
  category?: string;
  components?: MetaTemplateComponent[];
};

function templateNameOk(name: string): boolean {
  return /^[a-z0-9_]{1,512}$/.test(name);
}

async function accessTokenFor(
  env: Env,
  account: OrgWhatsAppAccountRow,
): Promise<string | null> {
  return decryptAccountToken(env, account);
}

export async function syncMetaTemplatesFromGraph(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
): Promise<
  | { ok: true; templates: Array<Record<string, unknown>>; synced: number }
  | { ok: false; error: string }
> {
  const token = await accessTokenFor(env, account);
  if (!token) return { ok: false, error: "token_decrypt_failed" };

  const res = await metaGraphFetch<{ data?: GraphTemplate[] }>(env, {
    accessToken: token,
    path: `${account.waba_id}/message_templates?fields=name,status,language,category,components,id&limit=100`,
    method: "GET",
  });
  if (!res.ok) return { ok: false, error: res.error };

  const items = res.data.data ?? [];
  let synced = 0;
  const now = new Date().toISOString();
  const summaries: Array<Record<string, unknown>> = [];

  for (const t of items) {
    const name = t.name?.trim();
    const language = t.language?.trim();
    if (!name || !language) continue;
    const status = (t.status ?? "UNKNOWN").trim();
    const category = t.category?.trim() ?? null;
    const componentsJson = t.components?.length
      ? JSON.stringify(t.components)
      : null;
    const graphId = t.id?.trim() ?? randomId();

    await env.DB.prepare(
      `INSERT INTO org_whatsapp_templates (
        id, org_id, waba_id, template_name, language, status, category, components_json, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(org_id, template_name, language) DO UPDATE SET
        status = excluded.status,
        category = excluded.category,
        components_json = excluded.components_json,
        synced_at = excluded.synced_at`,
    )
      .bind(
        graphId,
        orgId,
        account.waba_id,
        name,
        language,
        status,
        category,
        componentsJson,
        now,
      )
      .run()
      .catch(() => undefined);

    summaries.push({ name, language, status, category });
    synced += 1;
  }

  return { ok: true, templates: summaries, synced };
}

export async function listLocalWhatsAppTemplates(
  env: Env,
  orgId: string,
): Promise<MetaTemplateRow[]> {
  const rows = await env.DB.prepare(
    `SELECT * FROM org_whatsapp_templates WHERE org_id = ? ORDER BY synced_at DESC LIMIT 50`,
  )
    .bind(orgId)
    .all<MetaTemplateRow>();
  return rows.results ?? [];
}

export async function createMetaMessageTemplate(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
  args: {
    name: string;
    language: string;
    category: "UTILITY" | "MARKETING" | "AUTHENTICATION";
    components: MetaTemplateComponent[];
    allowCategoryChange?: boolean;
  },
): Promise<
  | { ok: true; id?: string; status?: string; category?: string }
  | { ok: false; error: string }
> {
  const name = args.name.trim().toLowerCase();
  const language = args.language.trim();
  if (!templateNameOk(name)) {
    return { ok: false, error: "invalid_template_name" };
  }
  if (!language) return { ok: false, error: "language_required" };
  if (!Array.isArray(args.components) || args.components.length === 0) {
    return { ok: false, error: "components_required" };
  }

  const token = await accessTokenFor(env, account);
  if (!token) return { ok: false, error: "token_decrypt_failed" };

  const body: Record<string, unknown> = {
    name,
    language,
    category: args.category,
    components: args.components,
  };
  if (args.allowCategoryChange) body.allow_category_change = true;

  const res = await metaGraphFetch<{
    id?: string;
    status?: string;
    category?: string;
  }>(env, {
    accessToken: token,
    method: "POST",
    path: `${account.waba_id}/message_templates`,
    body,
  });
  if (!res.ok) return { ok: false, error: res.error };

  const now = new Date().toISOString();
  const graphId = res.data.id?.trim() ?? randomId();
  const status = (res.data.status ?? "PENDING").trim();

  await env.DB.prepare(
    `INSERT INTO org_whatsapp_templates (
      id, org_id, waba_id, template_name, language, status, category, components_json, synced_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(org_id, template_name, language) DO UPDATE SET
      status = excluded.status,
      category = excluded.category,
      components_json = excluded.components_json,
      synced_at = excluded.synced_at`,
  )
    .bind(
      graphId,
      orgId,
      account.waba_id,
      name,
      language,
      status,
      args.category,
      JSON.stringify(args.components),
      now,
    )
    .run()
    .catch(() => undefined);

  return {
    ok: true,
    id: graphId,
    status,
    category: res.data.category ?? args.category,
  };
}

export async function deleteMetaMessageTemplate(
  env: Env,
  orgId: string,
  account: OrgWhatsAppAccountRow,
  args: { name: string; language?: string | null },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const name = args.name.trim().toLowerCase();
  if (!templateNameOk(name)) {
    return { ok: false, error: "invalid_template_name" };
  }

  const token = await accessTokenFor(env, account);
  if (!token) return { ok: false, error: "token_decrypt_failed" };

  const language = args.language?.trim();
  const qs = new URLSearchParams({ name });
  if (language) qs.set("language", language);

  const res = await metaGraphFetch<{ success?: boolean }>(env, {
    accessToken: token,
    method: "DELETE",
    path: `${account.waba_id}/message_templates?${qs.toString()}`,
  });
  if (!res.ok) return { ok: false, error: res.error };

  if (language) {
    await env.DB.prepare(
      `DELETE FROM org_whatsapp_templates
       WHERE org_id = ? AND template_name = ? AND language = ?`,
    )
      .bind(orgId, name, language)
      .run();
  } else {
    await env.DB.prepare(
      `DELETE FROM org_whatsapp_templates WHERE org_id = ? AND template_name = ?`,
    )
      .bind(orgId, name)
      .run();
  }

  return { ok: true };
}

export type TemplateDisplayParts = {
  headerText: string | null;
  bodyText: string | null;
  footerText: string | null;
  quickReplyLabels: string[];
};

function parseStoredComponents(
  componentsJson: string | null,
): MetaTemplateComponent[] {
  if (!componentsJson?.trim()) return [];
  try {
    const parsed = JSON.parse(componentsJson);
    return Array.isArray(parsed) ? (parsed as MetaTemplateComponent[]) : [];
  } catch {
    return [];
  }
}

export function templateBodyPreviewFromJson(componentsJson: string | null): string | null {
  const parts = parseStoredComponents(componentsJson);
  const body = parts.find(
    (c) => String(c.type ?? "").toUpperCase() === "BODY" && typeof c.text === "string",
  );
  return typeof body?.text === "string" ? body.text : null;
}

export function parseTemplateDisplayParts(
  componentsJson: string | null,
): TemplateDisplayParts {
  const parts = parseStoredComponents(componentsJson);
  let headerText: string | null = null;
  let bodyText: string | null = null;
  let footerText: string | null = null;
  const quickReplyLabels: string[] = [];

  for (const c of parts) {
    const type = String(c.type ?? "").toUpperCase();
    if (type === "HEADER" && typeof c.text === "string") {
      headerText = c.text;
    } else if (type === "BODY" && typeof c.text === "string") {
      bodyText = c.text;
    } else if (type === "FOOTER" && typeof c.text === "string") {
      footerText = c.text;
    } else if (type === "BUTTONS" && Array.isArray(c.buttons)) {
      for (const btn of c.buttons as Array<{ type?: string; text?: string }>) {
        if (btn.type === "QUICK_REPLY" && typeof btn.text === "string") {
          quickReplyLabels.push(btn.text);
        }
      }
    }
  }

  return { headerText, bodyText, footerText, quickReplyLabels };
}

export function buildMetaTemplateComponentsFromForm(args: {
  bodyText: string;
  headerText?: string | null;
  footerText?: string | null;
  quickReplyLabel?: string | null;
}): MetaTemplateComponent[] {
  const components: MetaTemplateComponent[] = [];
  const header = args.headerText?.trim();
  const body = args.bodyText.trim();
  const footer = args.footerText?.trim();
  const quick = args.quickReplyLabel?.trim();

  if (header) {
    components.push({ type: "HEADER", format: "TEXT", text: header.slice(0, 60) });
  }
  components.push({ type: "BODY", text: body.slice(0, 1024) });
  if (footer) {
    components.push({ type: "FOOTER", text: footer.slice(0, 60) });
  }
  if (quick) {
    components.push({
      type: "BUTTONS",
      buttons: [{ type: "QUICK_REPLY", text: quick.slice(0, 25) }],
    });
  }
  return components;
}

export { templateNameOk };