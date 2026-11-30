import type { Seniority } from "./domain";

const BASE_QUERIES = [
  'fintech OR "digital banking" OR "financial services" call for speakers Toronto OR Canada 2026 OR 2027',
  '"product management" OR "product design" OR UX conference CFP Toronto OR Canada',
  "site:sessionize.com (fintech OR banking OR design OR engineering) (Toronto OR Canada)",
  '"women in finance" OR "women in banking" OR DEI panel Toronto OR Canada',
  "engineering OR data OR marketing conference call for speakers Toronto OR Canada banking OR fintech",
  'leadership keynote OR panel (banking OR fintech OR "financial services") Canada',
  'case competition judge (Rotman OR Ivey OR Schulich OR "Smith School" OR Desautels OR "JDC West") (finance OR business)',
  'hackathon judge Toronto (fintech OR banking OR design OR "University of Toronto")',
  "career panel OR alumni panel university Toronto (finance OR design OR technology) (Rotman OR Ivey OR Sauder)",
  'mentor Toronto (fintech OR "product design" OR engineering OR marketing)',
  'podcast guest (fintech OR banking OR "digital banking") Canada',
  '"service design" OR UX meetup Toronto call for speakers',
];

export function buildQueries(people: Array<{ seniority: Seniority; topics: string[] }>): string[] {
  const counts = new Map<string, number>();
  for (const person of people) {
    for (const topic of person.topics) {
      const clean = topic.trim();
      if (clean.length < 2 || clean.length > 40) continue;
      const key = clean.toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }

  const extras = [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 2)
    .map(([topic]) => `"${topic}" (CFP OR mentor OR judge OR speaker) (Toronto OR Canada) (fintech OR banking OR design OR technology)`);

  return [...BASE_QUERIES, ...extras].slice(0, 14);
}
