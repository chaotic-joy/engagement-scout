import { describe, expect, it } from "vitest";
import { buildQueries } from "./queries";

describe("buildQueries", () => {
  it("searches Canadian finance, design, and technology communities", () => {
    const queries = buildQueries([{ seniority: "senior", topics: ["service design"] }]);
    const text = queries.join("\n").toLowerCase();

    expect(queries.length).toBeLessThanOrEqual(14);
    expect(text).toContain("fintech");
    expect(text).toContain("digital banking");
    expect(text).toContain("women in finance");
    expect(text).toContain("rotman");
    expect(text).toContain("product design");
    expect(text).toContain("service design");
  });
});