import { describe, expect, it } from "vitest";
import { templateNameOk } from "../src/lib/meta-whatsapp/meta-templates";

describe("templateNameOk", () => {
  it("accepts valid names", () => {
    expect(templateNameOk("desk_bienvenida")).toBe(true);
    expect(templateNameOk("hola123")).toBe(true);
  });

  it("rejects invalid names", () => {
    expect(templateNameOk("Desk-Bienvenida")).toBe(false);
    expect(templateNameOk("")).toBe(false);
  });
});