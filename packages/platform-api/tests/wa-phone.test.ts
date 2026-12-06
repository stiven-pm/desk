import { describe, expect, it } from "vitest";
import {
  normalizeWaDigits,
  phonesMatch,
  toStoredE164,
} from "../src/lib/meta-whatsapp/wa-phone";

describe("wa-phone", () => {
  it("normalizes digits", () => {
    expect(normalizeWaDigits("+57 302 413 7751")).toBe("573024137751");
  });

  it("stores e164", () => {
    expect(toStoredE164("573024137751")).toBe("+573024137751");
    expect(toStoredE164("123")).toBeNull();
  });

  it("matches phones", () => {
    expect(phonesMatch("+573024137751", "573024137751")).toBe(true);
    expect(phonesMatch("+573024137751", "+573024137752")).toBe(false);
  });
});