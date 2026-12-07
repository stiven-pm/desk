const encoder = new TextEncoder();

/** Verify Meta's X-Hub-Signature-256 before queueing webhook payloads. */
export async function verifyMetaWhatsAppWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  appSecret: string | undefined,
): Promise<boolean> {
  const secret = appSecret?.trim();
  const signature = signatureHeader?.trim().match(/^sha256=([0-9a-f]{64})$/i)?.[1];
  if (!secret || !signature) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const bytes = new Uint8Array(signature.match(/.{2}/g)!.map((byte) => Number.parseInt(byte, 16)));
  return crypto.subtle.verify("HMAC", key, bytes, encoder.encode(rawBody));
}
