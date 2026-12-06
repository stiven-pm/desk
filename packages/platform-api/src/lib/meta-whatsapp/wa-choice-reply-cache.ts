import type { Env } from "../../types";

const TTL_SEC = 7200;

function key(orgId: string, fromWaId: string, index: number): string {
  return `wa:btn:${orgId}:${fromWaId.replace(/\D/g, "")}:${index}`;
}

export function waChoiceReplyId(index: number): string {
  return `d${index}`;
}

export function parseWaChoiceReplyId(id: string | undefined): number | null {
  if (!id || !/^d\d+$/.test(id)) return null;
  const n = Number(id.slice(1));
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export async function storeWaChoiceMessages(
  env: Env,
  orgId: string,
  toWaId: string,
  messages: string[],
): Promise<void> {
  const to = toWaId.replace(/\D/g, "");
  if (!to) return;
  await Promise.all(
    messages.map((message, index) =>
      env.TENANT_CACHE.put(key(orgId, to, index), message, {
        expirationTtl: TTL_SEC,
      }),
    ),
  );
}

export async function resolveWaChoiceMessage(
  env: Env,
  orgId: string,
  fromWaId: string,
  replyId: string | undefined,
): Promise<string | null> {
  const idx = parseWaChoiceReplyId(replyId);
  if (idx == null) return null;
  const from = fromWaId.replace(/\D/g, "");
  if (!from) return null;
  return (await env.TENANT_CACHE.get(key(orgId, from, idx))) ?? null;
}