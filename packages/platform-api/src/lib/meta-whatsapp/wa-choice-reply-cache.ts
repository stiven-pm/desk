import type { Env } from "../../types";

const TTL_SEC = 7200;

function key(orgId: string, fromWaId: string, index: number, nonce?: string): string {
  const suffix = nonce ? `${nonce}:${index}` : `${index}`;
  return `wa:btn:${orgId}:${fromWaId.replace(/\D/g, "")}:${suffix}`;
}

export function waChoiceReplyId(index: number, nonce?: string): string {
  return nonce ? `d${nonce}_${index}` : `d${index}`;
}

export function parseWaChoiceReplyId(
  id: string | undefined,
): { index: number; nonce?: string } | null {
  if (!id) return null;
  const unique = id.match(/^d([a-f0-9]{8})_(\d+)$/i);
  const legacy = id.match(/^d(\d+)$/);
  const match = unique ?? legacy;
  if (!match) return null;
  const index = Number(unique ? unique[2] : legacy?.[1]);
  return Number.isSafeInteger(index) && index >= 0
    ? { index, ...(unique?.[1] ? { nonce: unique[1].toLowerCase() } : {}) }
    : null;
}

export async function storeWaChoiceMessages(
  env: Env,
  orgId: string,
  toWaId: string,
  messages: string[],
  nonce?: string,
): Promise<void> {
  const to = toWaId.replace(/\D/g, "");
  if (!to) return;
  await Promise.all(
    messages.map((message, index) =>
      env.TENANT_CACHE.put(key(orgId, to, index, nonce), message, {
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
  const parsed = parseWaChoiceReplyId(replyId);
  if (!parsed) return null;
  const from = fromWaId.replace(/\D/g, "");
  if (!from || !parsed.nonce) return null;
  return (await env.TENANT_CACHE.get(key(orgId, from, parsed.index, parsed.nonce))) ?? null;
}
