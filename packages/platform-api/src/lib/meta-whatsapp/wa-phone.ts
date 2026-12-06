/** Digits-only WhatsApp user id (Meta `from` field). */
export function normalizeWaDigits(input: string): string {
  return input.replace(/\D/g, "");
}

export function toStoredE164(digitsOrE164: string): string | null {
  const d = normalizeWaDigits(digitsOrE164);
  if (d.length < 10 || d.length > 15) return null;
  return `+${d}`;
}

export function phonesMatch(a: string, b: string): boolean {
  const da = normalizeWaDigits(a);
  const db = normalizeWaDigits(b);
  return da.length > 0 && da === db;
}