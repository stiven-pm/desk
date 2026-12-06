import type { Env } from "../../types";

const DEFAULT_DEBOUNCE_MS = 8000;

type DebounceState = {
  v: string;
  inputs: DebouncedVisitorInput[];
  orgId: string;
  botId: string;
  phoneNumberId: string;
  from: string;
  messageIds: string[];
};

export type DebouncedVisitorInput =
  | { text: string; messageId?: string }
  | { media: { type: string; message: unknown }; messageId?: string };

function debounceMs(env: Env): number {
  const raw = (env.WHATSAPP_DEBOUNCE_MS ?? "").trim();
  const n = Number(raw);
  if (Number.isFinite(n) && n >= 0) return Math.min(10000, Math.max(0, n));
  return DEFAULT_DEBOUNCE_MS;
}

function debounceKey(orgId: string, from: string): string {
  return `wa:debounce:${orgId}:${from.replace(/\D/g, "")}`;
}

function turnLockKey(orgId: string, from: string): string {
  return `wa:turn:${orgId}:${from.replace(/\D/g, "")}`;
}

export function whatsAppDebounceEnabled(env: Env): boolean {
  return debounceMs(env) > 0;
}

async function mergeDebouncedState(
  env: Env,
  k: string,
  state: Omit<DebounceState, "v" | "inputs" | "messageIds"> & {
    inputs: DebouncedVisitorInput[];
    messageId?: string;
  },
): Promise<string | null> {
  for (let attempt = 0; attempt < 12; attempt++) {
    const prev = (await env.TENANT_CACHE.get(k, "json")) as DebounceState | null;
    const myV = crypto.randomUUID();
    const next: DebounceState = {
      v: myV,
      inputs: [...(prev?.inputs ?? []), ...state.inputs],
      messageIds: [...(prev?.messageIds ?? []), state.messageId ?? ""].filter(
        Boolean,
      ),
      orgId: state.orgId,
      botId: state.botId,
      phoneNumberId: state.phoneNumberId,
      from: state.from,
    };
    await env.TENANT_CACHE.put(k, JSON.stringify(next), { expirationTtl: 90 });
    const verify = (await env.TENANT_CACHE.get(k, "json")) as DebounceState | null;
    if (verify?.v === myV && verify.inputs.length === next.inputs.length) {
      // A second webhook can read the same prior value while its peer writes.
      // Briefly let competing appends settle, then retry if ours was replaced.
      await delay(40);
      const settled = (await env.TENANT_CACHE.get(k, "json")) as DebounceState | null;
      if (settled?.v === myV && settled.inputs.length === next.inputs.length) {
        return myV;
      }
    }
    await delay(25 + attempt * 10);
  }
  return null;
}

export async function enqueueDebouncedVisitorMessage(
  env: Env,
  state: Omit<DebounceState, "v" | "inputs" | "messageIds"> & {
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
  const ms = debounceMs(env);
  if (ms === 0) {
    await flushOneVisitorTurn(env, state, onFlush);
    return;
  }

  const k = debounceKey(state.orgId, state.from);
  const myV = await mergeDebouncedState(env, k, state);
  if (!myV) return;

  await delay(ms);

  let cur = (await env.TENANT_CACHE.get(k, "json")) as DebounceState | null;
  if (!cur || cur.v !== myV) return;

  let waitedForLock = 0;
  const lockKey = turnLockKey(cur.orgId, cur.from);
  while ((await env.TENANT_CACHE.get(lockKey)) && waitedForLock < 90_000) {
    await delay(400);
    waitedForLock += 400;
  }

  cur = (await env.TENANT_CACHE.get(k, "json")) as DebounceState | null;
  if (!cur || cur.v !== myV) return;

  if (!cur.inputs.length) return;

  if (await env.TENANT_CACHE.get(lockKey)) {
    return;
  }

  await env.TENANT_CACHE.delete(k);
  await env.TENANT_CACHE.put(lockKey, String(Date.now()), {
    expirationTtl: 120,
  });

  try {
    await onFlush({
      inputs: cur.inputs,
      orgId: cur.orgId,
      botId: cur.botId,
      phoneNumberId: cur.phoneNumberId,
      from: cur.from,
    });
  } finally {
    await env.TENANT_CACHE.delete(lockKey);
  }
}

async function flushOneVisitorTurn(
  env: Env,
  state: {
    inputs: DebouncedVisitorInput[];
    orgId: string;
    botId: string;
    phoneNumberId: string;
    from: string;
  },
  onFlush: (combined: {
    inputs: DebouncedVisitorInput[];
    orgId: string;
    botId: string;
    phoneNumberId: string;
    from: string;
  }) => Promise<void>,
): Promise<void> {
  const lockKey = turnLockKey(state.orgId, state.from);
  if (await env.TENANT_CACHE.get(lockKey)) return;
  await env.TENANT_CACHE.put(lockKey, String(Date.now()), {
    expirationTtl: 120,
  });
  try {
    await onFlush({
      inputs: state.inputs,
      orgId: state.orgId,
      botId: state.botId,
      phoneNumberId: state.phoneNumberId,
      from: state.from,
    });
  } finally {
    await env.TENANT_CACHE.delete(lockKey);
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
