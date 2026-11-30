export const SIMPLII_COMPANY = "Simplii Financial";

export function defaultCompany(value: string | null | undefined): string {
  const trimmed = value?.trim();
  return trimmed || SIMPLII_COMPANY;
}

export function isSimpliiEmployer(company: string | null | undefined): boolean {
  const value = company?.trim().toLowerCase() ?? "";
  if (!value) return false;
  return value.includes("simplii") || /\bcibc\b/.test(value);
}

export function employerNeedsReview(company: string | null | undefined): boolean {
  const trimmed = company?.trim();
  if (!trimmed) return false;
  return !isSimpliiEmployer(trimmed);
}
