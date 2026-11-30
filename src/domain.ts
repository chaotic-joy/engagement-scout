export const SENIORITIES = ["junior", "intermediate", "senior", "expert", "unknown"] as const;
export type Seniority = (typeof SENIORITIES)[number];

export const OPPORTUNITY_TYPES = [
  "speaking",
  "cfp",
  "panel",
  "podcast",
  "keynote",
  "judging",
  "hackathon",
  "mentoring",
  "career_panel",
  "case_competition",
] as const;
export type OpportunityType = (typeof OPPORTUNITY_TYPES)[number];

export const MATCH_STATUSES = ["new", "saved", "applied", "not_relevant"] as const;
export type MatchStatus = (typeof MATCH_STATUSES)[number];

export const SENIOR_TYPES = new Set<OpportunityType>(["speaking", "cfp", "panel", "podcast", "keynote"]);
export const JUNIOR_TYPES = new Set<OpportunityType>([
  "judging",
  "hackathon",
  "mentoring",
  "career_panel",
  "case_competition",
]);

export interface PersonProfile {
  seniority: Seniority;
  topics: string[];
  skills: string[];
  location: string | null;
  title?: string | null;
  company?: string | null;
}

export interface OpportunityProfile {
  id?: string;
  type: OpportunityType;
  title: string;
  summary: string;
  topics: string[];
  location: string | null;
  isVirtual: boolean;
  deadline?: string | null;
}

export function isSeniority(value: string): value is Seniority {
  return (SENIORITIES as readonly string[]).includes(value);
}

export function isOpportunityType(value: string): value is OpportunityType {
  return (OPPORTUNITY_TYPES as readonly string[]).includes(value);
}

export function isMatchStatus(value: string): value is MatchStatus {
  return (MATCH_STATUSES as readonly string[]).includes(value);
}

export function normalizeSeniority(input: string | null | undefined): Seniority {
  if (!input) return "unknown";
  const value = input.trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!value) return "unknown";
  if (isSeniority(value)) return value;
  if (/(expert|principal|distinguished|fellow|\bchief\b|\bcxo\b|founder|cofounder|co founder|\bowner\b|c suite|c level)/.test(value)) {
    return "expert";
  }
  if (/(senior|\bsr\b|director|\bvp\b|vice president|\bpartner\b|head of)/.test(value)) {
    return "senior";
  }
  if (/(intern|junior|\bjr\b|entry|analyst|coordinator|student|associate)/.test(value)) {
    return "junior";
  }
  if (/(intermediate|\bmid\b|manager|\blead\b|specialist|consultant)/.test(value)) {
    return "intermediate";
  }
  return "unknown";
}

export function seniorityFromLevels(levels: string[], title?: string | null): Seniority {
  const set = new Set(levels.map((level) => level.toLowerCase().replace(/[\s-]+/g, "_")));
  if (set.has("cxo") || set.has("c_suite") || set.has("owner") || set.has("founder")) return "expert";
  if (set.has("vp") || set.has("director") || set.has("partner") || set.has("head") || set.has("senior")) return "senior";
  if (set.has("manager")) return "intermediate";
  if (set.has("entry") || set.has("intern") || set.has("training") || set.has("unpaid")) return "junior";
  return normalizeSeniority(title);
}

export function uniqueStrings(values: Array<string | null | undefined>, limit = 12): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const clean = value?.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
    if (result.length >= limit) break;
  }
  return result;
}

export function typeLabel(type: OpportunityType): string {
  switch (type) {
    case "speaking":
      return "speaking slot";
    case "cfp":
      return "call for speakers";
    case "panel":
      return "panel";
    case "podcast":
      return "podcast";
    case "keynote":
      return "keynote";
    case "judging":
      return "judging role";
    case "hackathon":
      return "hackathon judging";
    case "mentoring":
      return "mentoring role";
    case "career_panel":
      return "career panel";
    case "case_competition":
      return "case competition judging";
  }
}

export function seniorityLabel(seniority: Seniority): string {
  switch (seniority) {
    case "junior":
      return "Junior";
    case "intermediate":
      return "Intermediate";
    case "senior":
      return "Senior";
    case "expert":
      return "Expert";
    case "unknown":
      return "Seniority not set";
  }
}
