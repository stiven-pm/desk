import { describe, expect, it } from "vitest";
import {
  classifyVisitorTurn,
  shouldAttachCommerceTools,
  shouldInjectNativeCatalogContext,
} from "./intent-router";

describe("classifyVisitorTurn", () => {
  it("empty is small_talk for metering only", () => {
    expect(classifyVisitorTurn("")).toBe("small_talk");
    expect(classifyVisitorTurn("   ")).toBe("small_talk");
  });

  it("greetings are small_talk; requests remain general", () => {
    expect(classifyVisitorTurn("Hola")).toBe("small_talk");
    expect(classifyVisitorTurn("gracias!")).toBe("small_talk");
    expect(classifyVisitorTurn("qué productos tienen?")).toBe("general");
  });
});

describe("shouldAttachCommerceTools", () => {
  it("activates with native catalog", () => {
    expect(
      shouldAttachCommerceTools({
        cartLineCount: 0,
        hasNativeCatalog: true,
      }),
    ).toBe(true);
  });

  it("activates with org commerce or cart", () => {
    expect(
      shouldAttachCommerceTools({ cartLineCount: 0, orgHasCommerce: true }),
    ).toBe(true);
    expect(shouldAttachCommerceTools({ cartLineCount: 1 })).toBe(true);
    expect(shouldAttachCommerceTools({ cartLineCount: 0 })).toBe(false);
  });

  it("does not load catalog tools for a greeting with an empty cart", () => {
    expect(
      shouldAttachCommerceTools({
        cartLineCount: 0,
        hasNativeCatalog: true,
        visitorIntent: "small_talk",
      }),
    ).toBe(false);
  });
});

describe("shouldInjectNativeCatalogContext", () => {
  it("catálogo en contexto cuando commerce activo", () => {
    expect(shouldInjectNativeCatalogContext({ attachCommerce: true })).toBe(
      true,
    );
    expect(shouldInjectNativeCatalogContext({ attachCommerce: false })).toBe(
      false,
    );
  });
});
