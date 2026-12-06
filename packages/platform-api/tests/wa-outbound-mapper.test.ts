import { describe, expect, it } from "vitest";
import { planWhatsAppOutbound } from "../src/lib/meta-whatsapp/wa-outbound-mapper";

describe("planWhatsAppOutbound", () => {
  it("maps choices to interactive step", () => {
    const raw = `Elige\n\`\`\`desk-ui\n{"blocks":[{"type":"choices","items":[{"label":"A","message":"a"},{"label":"B","message":"b"}]}]}\n\`\`\``;
    const steps = planWhatsAppOutbound(raw);
    expect(steps.some((s) => s.kind === "interactive")).toBe(true);
  });

  it("falls back to prose text", () => {
    const steps = planWhatsAppOutbound("Hola cliente");
    expect(steps[0]).toEqual({ kind: "text", body: "Hola cliente" });
  });
});