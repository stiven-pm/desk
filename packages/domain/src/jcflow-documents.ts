/** Current JCFlow public package prices (COP), mirrored at 2× for Desk resale. */
export const JCFLOW_DOCUMENT_PACKS = {
  "50": { documents: 50, jcflowCop: 29_900, deskCop: 59_800 },
  "100": { documents: 100, jcflowCop: 48_900, deskCop: 97_800 },
  "200": { documents: 200, jcflowCop: 74_900, deskCop: 149_800 },
  "500": { documents: 500, jcflowCop: 109_900, deskCop: 219_800 },
  "1000": { documents: 1_000, jcflowCop: 149_900, deskCop: 299_800 },
} as const;

export type JcflowDocumentPackId = keyof typeof JCFLOW_DOCUMENT_PACKS;

export function jcflowDocumentPackFromId(value: string): JcflowDocumentPackId | null {
  return Object.hasOwn(JCFLOW_DOCUMENT_PACKS, value) ? value as JcflowDocumentPackId : null;
}
