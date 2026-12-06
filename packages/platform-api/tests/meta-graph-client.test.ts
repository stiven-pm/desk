import { describe, expect, it } from "vitest";
import { metaGraphBaseUrl, metaGraphVersion } from "../src/lib/meta-whatsapp/graph-client";

describe("metaGraphVersion", () => {
  it("defaults to v26.0", () => {
    expect(metaGraphVersion({} as never)).toBe("v26.0");
    expect(metaGraphBaseUrl({} as never)).toBe(
      "https://graph.facebook.com/v26.0",
    );
  });

  it("respects env override", () => {
    expect(
      metaGraphVersion({ META_GRAPH_VERSION: "v21.0" } as never),
    ).toBe("v21.0");
  });
});