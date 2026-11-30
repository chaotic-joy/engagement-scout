import { seniorityFromLevels, uniqueStrings, type Seniority } from "./domain";

export interface EnrichmentInput {
  name: string;
  linkedinUrl: string;
}

export interface EnrichedProfile {
  title?: string;
  company?: string;
  seniority?: Seniority;
  skills: string[];
  topics: string[];
  location?: string;
}

export interface EnrichmentProvider {
  readonly id: "pdl" | "apollo";
  readonly name: string;
  enrich(input: EnrichmentInput, apiKey: string): Promise<EnrichedProfile | null>;
}

const pdlProvider: EnrichmentProvider = {
  id: "pdl",
  name: "People Data Labs",
  async enrich(input, apiKey) {
    const url = new URL("https://api.peopledatalabs.com/v5/person/enrich");
    url.searchParams.set("profile", input.linkedinUrl);
    url.searchParams.set("titlecase", "true");
    url.searchParams.set("min_likelihood", "6");
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "X-Api-Key": apiKey,
      },
    });
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(await providerError("People Data Labs", response, apiKey));
    }
    const body = (await response.json()) as { data?: PdlPerson } & PdlPerson;
    const person = body.data && typeof body.data === "object" ? body.data : body;
    return profileFromPdl(person);
  },
};

const apolloProvider: EnrichmentProvider = {
  id: "apollo",
  name: "Apollo",
  async enrich(input, apiKey) {
    const response = await fetch("https://api.apollo.io/api/v1/people/match", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        "x-api-key": apiKey,
      },
      body: JSON.stringify({
        linkedin_url: input.linkedinUrl,
        name: input.name,
        reveal_personal_emails: false,
      }),
    });
    if (response.status === 404) return null;
    if (!response.ok) {
      throw new Error(await providerError("Apollo", response, apiKey));
    }
    const body = (await response.json()) as { person?: ApolloPerson | null; match_confidence?: string | null };
    if (!body.person || body.match_confidence === "none") return null;
    return profileFromApollo(body.person);
  },
};

export function resolveEnrichmentProvider(value: string | undefined): EnrichmentProvider {
  return value?.trim().toLowerCase() === "apollo" ? apolloProvider : pdlProvider;
}

export function enrichmentKey(value: string | undefined): string | null {
  const key = value?.trim();
  return key ? key : null;
}

interface PdlPerson {
  job_title?: string | null;
  job_company_name?: string | null;
  job_title_levels?: string[] | null;
  job_company_industry?: string | null;
  industry?: string | null;
  skills?: unknown;
  interests?: unknown;
  location_name?: string | null;
  location_locality?: string | null;
  location_region?: string | null;
  location_country?: string | null;
}

function profileFromPdl(person: PdlPerson): EnrichedProfile {
  const skills = stringList(person.skills, 12);
  const topics = uniqueStrings(
    [person.industry, person.job_company_industry, ...stringList(person.interests, 8)],
    8,
  );
  const location =
    clean(person.location_name) ||
    [person.location_locality, person.location_region, person.location_country].map(clean).filter(Boolean).join(", ");
  const levels = Array.isArray(person.job_title_levels) ? person.job_title_levels.filter((level) => typeof level === "string") : [];
  return {
    title: clean(person.job_title),
    company: clean(person.job_company_name),
    seniority: levels.length || person.job_title ? seniorityFromLevels(levels, person.job_title) : undefined,
    skills,
    topics,
    location: location || undefined,
  };
}

interface ApolloPerson {
  title?: string | null;
  seniority?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
  organization?: { name?: string | null; industry?: string | null } | null;
  departments?: unknown;
  functions?: unknown;
}

function profileFromApollo(person: ApolloPerson): EnrichedProfile {
  const location = [person.city, person.state, person.country].map(clean).filter(Boolean).join(", ");
  const topics = uniqueStrings(
    [person.organization?.industry, ...stringList(person.departments, 6), ...stringList(person.functions, 6)],
    8,
  );
  return {
    title: clean(person.title),
    company: clean(person.organization?.name),
    seniority: person.seniority || person.title ? seniorityFromLevels([person.seniority ?? ""], person.title) : undefined,
    skills: [],
    topics,
    location: location || undefined,
  };
}

function stringList(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const names = value.map((item) => {
    if (typeof item === "string") return item;
    if (item && typeof item === "object" && "name" in item && typeof item.name === "string") return item.name;
    return "";
  });
  return uniqueStrings(names, limit);
}

function clean(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

async function providerError(name: string, response: Response, secret: string): Promise<string> {
  const body = (await response.text()).replaceAll(secret, "[redacted]").slice(0, 180);
  return body ? `${name} returned ${response.status}: ${body}` : `${name} returned ${response.status}`;
}
