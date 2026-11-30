import type { Seniority } from "./domain";

const BASE_QUERIES = [
  "call for speakers conference Toronto 2026 OR 2027",
  "call for proposals CFP Canada technology conference 2026 OR 2027",
  "site:sessionize.com Toronto call for speakers",
  "site:papercall.io Canada call for proposals",
  "podcast guest Toronto OR Canada technology OR business",
  "keynote OR panel call for speakers Canada conference",
  'case competition judge volunteer Rotman OR Ivey OR Schulich OR "Smith School" OR Desautels OR "JDC West"',
  'hackathon judge Toronto OR "University of Toronto" OR Waterloo',
  "mentor volunteer Toronto technology OR business",
  "career panel OR alumni panel volunteer Toronto OR Rotman OR Ivey OR Sauder",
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
    .slice(0, 4)
    .map(([topic]) => `"${topic}" (CFP OR mentor OR judge OR speaker) (Toronto OR Canada)`);

  return [...BASE_QUERIES, ...extras].slice(0, 14);
}
