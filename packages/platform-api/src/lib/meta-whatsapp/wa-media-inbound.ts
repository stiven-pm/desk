import type { Env } from "../../types";
import { decryptSecret } from "../crypto";
import { metaGraphFetch } from "./graph-client";
import type { OrgWhatsAppAccountRow } from "./org-whatsapp-store";
import { decryptAccountToken, logWhatsAppDelivery } from "./org-whatsapp-store";

const DEFAULT_MAX_FETCH_BYTES = 2_500_000;
const MAX_MEDIA_FOR_MODEL_BYTES = 1_500_000;
const MEDIA_FETCH_MS = 12_000;
const MODEL_TIMEOUT_MS = 45_000;
const VISION_PROMPT = "Describe en español lo que aparece en la imagen enviada por el cliente. Identifica productos, texto o precios visibles si se distinguen. No inventes información; si no hay una pregunta explícita, descríbela brevemente.";
const AUDIO_PROMPT = "Transcribe fielmente en español el audio del cliente. Devuelve solo la transcripción, sin comentarios.";

type MediaMsg = {
  id?: string;
  image?: { id?: string; caption?: string };
  audio?: { id?: string };
  voice?: { id?: string };
  video?: { id?: string };
  document?: { id?: string; filename?: string };
};
type MediaLogCtx = { orgId: string; phoneNumberId?: string; waMessageId?: string };
type AiSettings = { provider: "openai" | "anthropic" | "gemini" | "openai_compatible"; model: string; base_url: string | null; api_key_enc: string };

export async function enrichInboundMediaText(env: Env, account: OrgWhatsAppAccountRow, type: string, msg: MediaMsg, logCtx: MediaLogCtx): Promise<string | null> {
  try {
    return await enrichInboundMediaTextInner(env, account, type, msg, logCtx);
  } catch (e) {
    await logMedia(env, logCtx, "error", "media_pipeline_exception", e instanceof Error ? e.message : "media processing failed", { type });
    return unavailableMediaText(type);
  }
}

async function enrichInboundMediaTextInner(env: Env, account: OrgWhatsAppAccountRow, type: string, msg: MediaMsg, logCtx: MediaLogCtx): Promise<string | null> {
  const mediaId = msg.image?.id ?? msg.audio?.id ?? msg.voice?.id ?? msg.video?.id ?? msg.document?.id;
  if (!mediaId) return null;
  const caption = msg.image?.caption?.trim();
  const token = await decryptAccountToken(env, account);
  if (!token) return unavailableMediaText(type, caption);

  const meta = await metaGraphFetch<{ url?: string; mime_type?: string }>(env, { accessToken: token, path: mediaId, method: "GET" });
  if (!meta.ok || !meta.data.url) {
    await logMedia(env, logCtx, "warning", "media_meta_failed", "Meta no devolvió URL de media", { type });
    return unavailableMediaText(type, caption);
  }
  let file: ArrayBuffer;
  try {
    const response = await fetch(meta.data.url, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(MEDIA_FETCH_MS) });
    if (!response.ok) return unavailableMediaText(type, caption);
    file = await response.arrayBuffer();
  } catch (e) {
    await logMedia(env, logCtx, "warning", "media_download_failed", e instanceof Error ? e.message : "media download failed", { type });
    return unavailableMediaText(type, caption);
  }
  const maxBytes = parsePositiveInt(env.WA_MEDIA_MAX_FETCH_BYTES, DEFAULT_MAX_FETCH_BYTES);
  if (file.byteLength > maxBytes) {
    await logMedia(env, logCtx, "warning", "media_too_large", "Media excede el límite de descarga", { type, bytes: file.byteLength, limit: maxBytes });
    return unavailableMediaText(type, caption);
  }

  if (type !== "image" && type !== "audio" && type !== "voice") return fallbackLabel(type, "neutral");
  if (file.byteLength > MAX_MEDIA_FOR_MODEL_BYTES) {
    await logMedia(env, logCtx, "warning", "media_model_size_limit", "Media excede el límite del proveedor de IA", { type, bytes: file.byteLength });
    return unavailableMediaText(type, caption);
  }
  const settings = await loadAiSettings(env, logCtx.orgId);
  if (!settings) {
    await logMedia(env, logCtx, "warning", "media_ai_not_configured", "La empresa no tiene proveedor de IA configurado", { type });
    return unavailableMediaText(type, caption);
  }
  const apiKey = await decryptSecret(settings.api_key_enc, env.ENCRYPTION_KEY ?? "");
  if (!apiKey) return unavailableMediaText(type, caption);
  const mime = meta.data.mime_type || (type === "image" ? "image/jpeg" : "audio/ogg");
  try {
    const text = type === "image"
      ? await describeWithTenantProvider(settings, apiKey, file, mime)
      : await transcribeWithTenantProvider(settings, apiKey, file, mime);
    if (text.trim()) {
      await logMedia(env, logCtx, "info", type === "image" ? "media_image_provider_ok" : "media_audio_provider_ok", "Media procesado por el proveedor configurado por la empresa", { provider: settings.provider, chars: text.length });
      return type === "image"
        ? caption ? `${caption}\n[Imagen]: ${text.slice(0, 2000)}` : `[Imagen]: ${text.slice(0, 2000)}`
        : caption ? `${caption}\n[Audio]: ${text.slice(0, 4000)}` : `[Audio]: ${text.slice(0, 4000)}`;
    }
    await logMedia(env, logCtx, "warning", "media_provider_empty", "El proveedor configurado no devolvió contenido para el media", { type, provider: settings.provider });
  } catch (e) {
    await logMedia(env, logCtx, "warning", "media_provider_error", e instanceof Error ? e.message : "tenant provider media request failed", { type, provider: settings.provider });
  }
  return unavailableMediaText(type, caption);
}

async function loadAiSettings(env: Env, orgId: string): Promise<AiSettings | null> {
  if (!env.ENCRYPTION_KEY) return null;
  return await env.DB.prepare("SELECT provider, model, base_url, api_key_enc FROM org_ai_provider_settings WHERE org_id = ?")
    .bind(orgId).first<AiSettings>();
}

async function describeWithTenantProvider(settings: AiSettings, apiKey: string, file: ArrayBuffer, mime: string): Promise<string> {
  const base64 = bytesToBase64(new Uint8Array(file));
  let body: Record<string, unknown>;
  let url: string;
  let headers: Record<string, string>;
  if (settings.provider === "anthropic") {
    url = "https://api.anthropic.com/v1/messages";
    headers = { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" };
    body = { model: settings.model, max_tokens: 400, system: VISION_PROMPT, messages: [{ role: "user", content: [{ type: "image", source: { type: "base64", media_type: mime, data: base64 } }, { type: "text", text: "Describe esta imagen." }] }] };
  } else {
    url = chatCompletionsUrl(settings);
    headers = { "content-type": "application/json", authorization: `Bearer ${apiKey}` };
    body = { model: settings.model, max_tokens: 400, messages: [{ role: "user", content: [{ type: "text", text: VISION_PROMPT }, { type: "image_url", image_url: { url: `data:${mime};base64,${base64}` } }] }] };
  }
  const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(MODEL_TIMEOUT_MS) });
  const data = await checkedJson(response);
  if (settings.provider === "anthropic") return anthropicText(data);
  return openAiText(data);
}

async function transcribeWithTenantProvider(settings: AiSettings, apiKey: string, file: ArrayBuffer, mime: string): Promise<string> {
  if (settings.provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.model)}:generateContent`;
    const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": apiKey }, body: JSON.stringify({ contents: [{ parts: [{ text: AUDIO_PROMPT }, { inlineData: { mimeType: mime, data: bytesToBase64(new Uint8Array(file)) } }] }], generationConfig: { maxOutputTokens: 512 } }), signal: AbortSignal.timeout(MODEL_TIMEOUT_MS) });
    const data = await checkedJson(response) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return data.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("").trim() ?? "";
  }
  if (settings.provider === "openai" || settings.provider === "openai_compatible") {
    const url = `${providerRoot(settings)}/audio/transcriptions`;
    const extension = audioExtension(mime);
    const form = new FormData();
    form.set("file", new Blob([file], { type: mime }), `incoming.${extension}`);
    form.set("model", settings.provider === "openai" ? "gpt-4o-mini-transcribe" : settings.model);
    form.set("prompt", AUDIO_PROMPT);
    const response = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${apiKey}` }, body: form, signal: AbortSignal.timeout(MODEL_TIMEOUT_MS) });
    const data = await checkedJson(response) as { text?: string };
    return data.text?.trim() ?? "";
  }
  throw new Error("El proveedor configurado no admite transcripción de audio en Desk");
}

function chatCompletionsUrl(settings: AiSettings): string {
  if (settings.provider === "gemini") return "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions";
  return `${providerRoot(settings)}/chat/completions`;
}
function providerRoot(settings: AiSettings): string {
  const root = settings.provider === "openai" ? "https://api.openai.com/v1" : settings.base_url?.trim().replace(/\/+$/, "");
  if (!root) throw new Error("Falta la URL del proveedor compatible");
  const url = new URL(root);
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("URL de proveedor no válida");
  return url.toString().replace(/\/+$/, "");
}
async function checkedJson(response: Response): Promise<Record<string, unknown>> {
  const data = await response.json().catch(() => ({})) as Record<string, unknown>;
  if (!response.ok) throw new Error(`Proveedor de IA respondió HTTP ${response.status}`);
  return data;
}
function openAiText(data: Record<string, unknown>): string {
  const choices = data.choices as Array<{ message?: { content?: unknown } }> | undefined;
  const content = choices?.[0]?.message?.content;
  return typeof content === "string" ? content.trim() : "";
}
function anthropicText(data: Record<string, unknown>): string {
  const content = data.content as Array<{ type?: string; text?: string }> | undefined;
  return content?.filter((part) => part.type === "text").map((part) => part.text ?? "").join("").trim() ?? "";
}
function audioExtension(mime: string): string {
  if (mime.includes("mp4") || mime.includes("m4a")) return "m4a";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("webm")) return "webm";
  return "ogg";
}
function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
async function logMedia(env: Env, ctx: MediaLogCtx, severity: "info" | "warning" | "error", code: string, summary: string, payload?: unknown): Promise<void> {
  try { await logWhatsAppDelivery(env, { orgId: ctx.orgId, direction: "inbound", phoneNumberId: ctx.phoneNumberId, waMessageId: ctx.waMessageId, severity, code, summary, payload }); } catch { /* Observability must not break inbound messages. */ }
}
function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw?.trim()) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
function fallbackLabel(type: string, mode: "neutral" | "degraded"): string {
  if (type === "image") return mode === "degraded" ? "El cliente envió una imagen que no pudimos analizar con el proveedor configurado. Pídele que la describa o que vuelva a intentarlo." : "El cliente envió una imagen en WhatsApp.";
  if (type === "audio" || type === "voice") return mode === "degraded" ? "[Audio recibido; el proveedor configurado no pudo transcribirlo. Pide al cliente que escriba el mensaje.]" : "[Audio recibido]";
  if (type === "document") return "[Documento recibido]";
  if (type === "video") return "[Video recibido]";
  return `[Mensaje tipo ${type}]`;
}

function unavailableMediaText(type: string, caption?: string): string {
  const audio = type === "audio" || type === "voice";
  if (type !== "image" && !audio) return fallbackLabel(type, "degraded");
  const tag = audio ? "[Audio]" : "[Imagen]";
  const explanation = audio
    ? "No pude transcribir el audio; pide que escriba su mensaje."
    : "No pude analizar la imagen; pide que describa qué necesita.";
  return [caption?.trim(), `${tag}: ${explanation}`].filter(Boolean).join("\n");
}
