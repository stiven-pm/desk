import type { Env } from "../../types";

const DEFAULT_DEBOUNCE_MS = 8000;

export type DebouncedVisitorInput =
  | { text: string; messageId?: string }
  | { media: { type: string; message: unknown }; messageId?: string };

export type DebouncedVisitorState = {
  orgId: string;
  botId: string;
  phoneNumberId: string;
  from: string;
};

type DebouncedRow = {
  id: number;
  input_json: string;
  message_id: string;
};

function debounceMs(env: Env): number {
  const raw = (env.WHATSAPP_DEBOUNCE_MS ?? "").trim();
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0) return Math.min(10000, Math.max(0, n));
  return DEFAULT_DEBOUNCE_MS;
}

export function whatsAppDebounceEnabled(env: Env): boolean {
  return debounceMs(env) > 0;
}

export function whatsAppDebounceDelayMs(env: Env): number {
  return debounceMs(env);
}

/** Store a webhook's messages quickly; the queue consumer can then ack it. */
export async function stageDebouncedVisitorMessage(
  env: Env,
  state: DebouncedVisitorState & { inputs: DebouncedVisitorInput[] },
): Promise<void> {
  const receivedAt = Date.now();
  const from = state.from.replace(/\D/g, "");
  for (const input of state.inputs) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO wa_visitor_debounce_inputs
        (org_id, sender, message_id, received_at, input_json)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(
        state.orgId,
        from,
        input.messageId ?? crypto.randomUUID(),
        receivedAt,
        JSON.stringify(input),
      )
      .run();
  }
}

/** Atomically claim a quiet sender's staged messages. */
export async function flushDebouncedVisitorMessage(
  env: Env,
  state: DebouncedVisitorState,
): Promise<DebouncedVisitorInput[]> {
  const from = state.from.replace(/\D/g, "");
  const cutoff = Date.now() - debounceMs(env);
  const result = await env.DB.prepare(
    `DELETE FROM wa_visitor_debounce_inputs
     WHERE org_id = ? AND sender = ?
       AND NOT EXISTS (
         SELECT 1 FROM wa_visitor_debounce_inputs AS newer
         WHERE newer.org_id = ? AND newer.sender = ?
           AND newer.received_at > ?
       )
     RETURNING id, input_json, message_id`,
  )
    .bind(state.orgId, from, state.orgId, from, cutoff)
    .all<DebouncedRow>();

  return (result.results ?? [])
    .sort((a, b) => a.id - b.id)
    .flatMap((row) => {
      try {
        return [JSON.parse(row.input_json) as DebouncedVisitorInput];
      } catch {
        return [];
      }
    });
}

/** D1 serializes inserts and the conditional DELETE, so concurrent Meta webhooks
 * cannot replace one another's pending messages as they could in KV. */
export async function enqueueDebouncedVisitorMessage(
  env: Env,
  state: {
    orgId: string;
    botId: string;
    phoneNumberId: string;
    from: string;
    inputs: DebouncedVisitorInput[];
    messageId?: string;
  },
  onFlush: (combined: {
    inputs: DebouncedVisitorInput[];
    orgId: string;
    botId: string;
    phoneNumberId: string;
    from: string;
  }) => Promise<void>,
): Promise<void> {
  const receivedAt = Date.now();
  const from = state.from.replace(/\D/g, "");
  for (const input of state.inputs) {
    await env.DB.prepare(
      `INSERT OR IGNORE INTO wa_visitor_debounce_inputs
        (org_id, sender, message_id, received_at, input_json)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(
        state.orgId,
        from,
        input.messageId ?? crypto.randomUUID(),
        receivedAt,
        JSON.stringify(input),
      )
      .run();
  }

  const delayMs = debounceMs(env);
  if (delayMs > 0) await delay(delayMs);

  const cutoff = Date.now() - delayMs;
  const result = await env.DB.prepare(
    `DELETE FROM wa_visitor_debounce_inputs
     WHERE org_id = ? AND sender = ?
       AND NOT EXISTS (
         SELECT 1 FROM wa_visitor_debounce_inputs AS newer
         WHERE newer.org_id = ? AND newer.sender = ?
           AND newer.received_at > ?
       )
     RETURNING id, input_json, message_id`,
  )
    .bind(state.orgId, from, state.orgId, from, cutoff)
    .all<DebouncedRow>();

  const rows = (result.results ?? []).sort((a, b) => a.id - b.id);
  if (!rows.length) return;

  const inputs = rows.flatMap((row) => {
    try {
      return [JSON.parse(row.input_json) as DebouncedVisitorInput];
    } catch {
      return [];
    }
  });
  if (!inputs.length) return;

  await onFlush({
    inputs,
    orgId: state.orgId,
    botId: state.botId,
    phoneNumberId: state.phoneNumberId,
    from: state.from,
  });
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
