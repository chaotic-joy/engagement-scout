import { describe, expect, it } from "vitest";
import { defaultCompany, employerNeedsReview, isSimpliiEmployer, SIMPLII_COMPANY } from "./simplii";

describe("Simplii employer check", () => {
  it("treats Simplii and CIBC as the same employer and flags anyone else", () => {
    expect(isSimpliiEmployer("Simplii Financial")).toBe(true);
    expect(isSimpliiEmployer("CIBC")).toBe(true);
    expect(isSimpliiEmployer("Simplii Financial, a division of CIBC")).toBe(true);
    expect(employerNeedsReview("Shopify")).toBe(true);
    expect(employerNeedsReview("Simplii Financial")).toBe(false);
    expect(employerNeedsReview(null)).toBe(false);
    expect(employerNeedsReview("")).toBe(false);
  });

  it("fills a blank company with Simplii Financial", () => {
    expect(defaultCompany(null)).toBe(SIMPLII_COMPANY);
    expect(defaultCompany("  ")).toBe(SIMPLII_COMPANY);
    expect(defaultCompany("Northwind")).toBe("Northwind");
  });
});
