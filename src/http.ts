import { bearerMatches, digestConfigured } from "./auth";
import { normalizeLinkedIn, parseCsv, splitTopics } from "./csv";
import {
  digestSince,
  getPerson,
  insertPerson,
  listMatches,
  listOpportunities,
  listPeople,
  listRuns,
  latestRun,
  recomputeMatches,
  setMatchStatus,
  type OpportunityRecord,
  type PersonRecord,
} from "./db";
import { isMatchStatus, isSeniority, normalizeSeniority, type Seniority } from "./domain";
import { enrichmentKey, resolveEnrichmentProvider } from "./enrichment";
import { errorMessage } from "./log";
import { enrichPersonRecord, loadSample, removePerson, runRefresh } from "./refresh";
import { resolveSearchProvider, searchKey } from "./search";
import { defaultCompany } from "./simplii";

const MAX_BODY = 1_000_000;

export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (path === "/api/digest" && method === "GET") return digest(request, env, url);
  if (path === "/api/status" && method === "GET") return status(env);
  if (path === "/api/people" && method === "GET") return json({ people: await listPeople(env.DB) });
  if (path === "/api/people" && method === "POST") return createPerson(request, env);
  if (path === "/api/people/import" && method === "POST") return importPeople(request, env);
  if (path === "/api/enrich" && method === "POST") return enrichNext(env);
  if (path === "/api/opportunities" && method === "GET") return opportunities(env, url);
  if (path === "/api/matches" && method === "PATCH") return updateMatch(request, env);
  if (path === "/api/refresh" && method === "POST") return json(await runRefresh(env, "manual"));
  if (path === "/api/runs" && method === "GET") return json({ runs: await listRuns(env.DB) });
  if (path === "/api/sample" && method === "POST") {
    await loadSample(env);
    return json({ people: await listPeople(env.DB), opportunities: await listOpportunities(env.DB) });
  }

  const enrichMatch = path.match(/^\/api\/people\/([^/]+)\/enrich$/);
  if (enrichMatch && method === "POST") return enrichOne(env, decodeURIComponent(enrichMatch[1]));

  const personMatch = path.match(/^\/api\/people\/([^/]+)$/);
  if (personMatch && method === "GET") return personDetail(env, decodeURIComponent(personMatch[1]));
  if (personMatch && method === "DELETE") {
    const removed = await removePerson(env, decodeURIComponent(personMatch[1]));
    return removed ? json({ ok: true }) : json({ error: "Person not found" }, 404);
  }

  return json({ error: "Not found" }, 404);
}

async function status(env: Env): Promise<Response> {
  const enrichment = resolveEnrichmentProvider(env.ENRICHMENT_PROVIDER);
  const search = resolveSearchProvider(env.SEARCH_PROVIDER);
  const enrichmentEnabled = Boolean(enrichmentKey(env.ENRICHMENT_API_KEY));
  const searchEnabled = Boolean(searchKey(env.SEARCH_API_KEY));
  return json({
    enrichment: {
      enabled: enrichmentEnabled,
      provider: enrichment.id,
      providerName: enrichment.name,
      message: enrichmentEnabled
        ? `LinkedIn enrichment is on through ${enrichment.name}.`
        : "Enrichment is off. People keep the title, seniority, topics, and location from the CSV or the form.",
    },
    search: {
      enabled: searchEnabled,
      provider: search.id,
      providerName: search.name,
      message: searchEnabled
        ? `Opportunity search is on through ${search.name}.`
        : "Opportunity search is off. Refresh still ranks the opportunities already saved.",
    },
    digest: { configured: digestConfigured(env.DIGEST_TOKEN) },
    lastRefresh: await latestRun(env.DB),
  });
}

async function digest(request: Request, env: Env, url: URL): Promise<Response> {
  if (!digestConfigured(env.DIGEST_TOKEN)) {
    return json({ error: "Digest is not configured. Set the DIGEST_TOKEN Worker secret." }, 503);
  }
  if (!(await bearerMatches(request, env.DIGEST_TOKEN))) {
    return json({ error: "Unauthorized" }, 401);
  }
  const sinceParam = url.searchParams.get("since");
  const since = sinceParam ? parseSince(sinceParam) : new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  if (!since) return json({ error: "since must be an ISO timestamp" }, 400);
  const people = await digestSince(env.DB, since);
  const totalNew = people.reduce((sum, person) => sum + person.matches.length, 0);
  return json({ since, generatedAt: new Date().toISOString(), totalNew, people });
}

async function createPerson(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (body instanceof Response) return body;
  const input = personFromBody(body);
  if (input instanceof Response) return input;
  const person = await insertPerson(env.DB, {
    ...input,
    enrichmentStatus: enrichmentKey(env.ENRICHMENT_API_KEY) && input.linkedinUrl ? "pending" : input.linkedinUrl ? "off" : "skipped",
    enrichmentNote: enrichmentKey(env.ENRICHMENT_API_KEY)
      ? null
      : "Enrichment is off because ENRICHMENT_API_KEY is not set. Showing the details you entered.",
  });
  const enriched = enrichmentKey(env.ENRICHMENT_API_KEY) ? await enrichPersonRecord(env, person) : person;
  await recomputeMatches(env.DB);
  return json({ person: enriched }, 201);
}

async function importPeople(request: Request, env: Env): Promise<Response> {
  const csv = await readCsv(request);
  if (csv instanceof Response) return csv;
  const parsed = parseCsv(csv);
  if (parsed.people.length === 0) return json({ people: [], errors: parsed.errors }, 422);

  const enabled = Boolean(enrichmentKey(env.ENRICHMENT_API_KEY));
  const saved: PersonRecord[] = [];
  for (const [index, row] of parsed.people.entries()) {
    const person = await insertPerson(env.DB, {
      name: row.name,
      linkedinUrl: row.linkedinUrl,
      title: row.title,
      company: row.company,
      seniority: row.seniority,
      topics: row.topics,
      location: row.location,
      enrichmentStatus: !row.linkedinUrl ? "skipped" : enabled ? "pending" : "off",
      enrichmentNote: !row.linkedinUrl
        ? "No LinkedIn URL to enrich. Showing the details you entered."
        : enabled
          ? null
          : "Enrichment is off because ENRICHMENT_API_KEY is not set. Showing the details you entered.",
    });
    if (enabled && index < 15) saved.push(await enrichPersonRecord(env, person));
    else saved.push(person);
  }
  await recomputeMatches(env.DB);
  return json({ people: saved, errors: parsed.errors });
}

async function enrichOne(env: Env, id: string): Promise<Response> {
  const person = await getPerson(env.DB, id);
  if (!person) return json({ error: "Person not found" }, 404);
  if (person.isSample) return json({ error: "Sample profiles are labelled examples and are not sent to the enrichment provider." }, 400);
  const updated = await enrichPersonRecord(env, person);
  await recomputeMatches(env.DB);
  return json({ person: updated });
}

async function enrichNext(env: Env): Promise<Response> {
  const people = await listPeople(env.DB);
  const pending = people.filter((person) => !person.isSample && person.linkedinUrl && person.enrichmentStatus !== "enriched").slice(0, 15);
  const updated: PersonRecord[] = [];
  for (const person of pending) updated.push(await enrichPersonRecord(env, person));
  if (updated.length > 0) await recomputeMatches(env.DB);
  return json({ people: updated });
}

async function personDetail(env: Env, id: string): Promise<Response> {
  const person = await getPerson(env.DB, id);
  if (!person) return json({ error: "Person not found" }, 404);
  const matches = (await listMatches(env.DB))
    .filter((match) => match.personId === id)
    .sort((a, b) => b.score - a.score || (a.opportunity.deadline || "9999").localeCompare(b.opportunity.deadline || "9999"));
  return json({ person, matches });
}

async function opportunities(env: Env, url: URL): Promise<Response> {
  const matches = await listMatches(env.DB);
  const opportunities = filterOpportunities(await listOpportunities(env.DB), url).map((opportunity) => ({
    ...opportunity,
    matches: matches
      .filter((match) => match.opportunityId === opportunity.id)
      .map((match) => ({
        personId: match.personId,
        personName: match.personName,
        personSeniority: match.personSeniority,
        score: match.score,
        reason: match.reason,
        status: match.status,
      })),
  }));
  return json({ opportunities });
}

async function updateMatch(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  if (body instanceof Response) return body;
  const personId = stringField(body, "personId");
  const opportunityId = stringField(body, "opportunityId");
  const status = stringField(body, "status");
  if (!personId || !opportunityId || !status || !isMatchStatus(status)) {
    return json({ error: "personId, opportunityId, and a status of saved, applied, not_relevant, or new are required" }, 400);
  }
  const updated = await setMatchStatus(env.DB, personId, opportunityId, status);
  return updated ? json({ ok: true }) : json({ error: "Match not found" }, 404);
}

function filterOpportunities(opportunities: OpportunityRecord[], url: URL): OpportunityRecord[] {
  const type = url.searchParams.get("type") ?? "";
  const audience = url.searchParams.get("audience") ?? "";
  const virtual = url.searchParams.get("virtual") === "1";
  const place = (url.searchParams.get("place") ?? "").toLowerCase();
  const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
  return opportunities.filter((opportunity) => {
    if (type && opportunity.type !== type) return false;
    if (audience && opportunity.audience !== audience && opportunity.audience !== "any") return false;
    if (virtual && !opportunity.isVirtual) return false;
    if (place === "virtual" && !opportunity.isVirtual) return false;
    if (place === "toronto" && !/toronto/i.test(opportunity.location ?? "")) return false;
    if (place === "canada" && !/canada|toronto|ontario|vancouver|montreal|calgary|ottawa|quebec|waterloo/i.test(`${opportunity.location ?? ""} ${opportunity.summary}`)) {
      return false;
    }
    if (q) {
      const haystack = `${opportunity.title} ${opportunity.organizer} ${opportunity.summary} ${opportunity.topics.join(" ")}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

function personFromBody(body: unknown):
  | {
      name: string;
      linkedinUrl: string | null;
      title: string | null;
      company: string | null;
      seniority: Seniority;
      topics: string[];
      location: string | null;
    }
  | Response {
  if (!body || typeof body !== "object") return json({ error: "Expected a JSON person" }, 400);
  const name = stringField(body, "name");
  if (!name) return json({ error: "Name is required" }, 400);
  const linkedinRaw = stringField(body, "linkedinUrl");
  const linkedinUrl = linkedinRaw ? normalizeLinkedIn(linkedinRaw) : null;
  if (linkedinRaw && !linkedinUrl) return json({ error: "LinkedIn URL must be a linkedin.com/in/ profile" }, 400);
  const seniorityRaw = stringField(body, "seniority");
  const seniority = seniorityRaw && isSeniority(seniorityRaw) ? seniorityRaw : normalizeSeniority(seniorityRaw);
  const topicsValue = (body as { topics?: unknown }).topics;
  return {
    name: name.slice(0, 200),
    linkedinUrl,
    title: optionalText(body, "title"),
    company: defaultCompany(optionalText(body, "company")),
    seniority,
    topics: splitTopics(Array.isArray(topicsValue) ? topicsValue.filter((item): item is string => typeof item === "string") : stringField(body, "topics")),
    location: optionalText(body, "location"),
  };
}

function stringField(body: unknown, key: string): string | null {
  if (!body || typeof body !== "object" || !(key in body)) return null;
  const value = (body as Record<string, unknown>)[key];
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

function optionalText(body: unknown, key: string): string | null {
  const value = stringField(body, key);
  return value ? value.slice(0, 200) : null;
}

async function readCsv(request: Request): Promise<string | Response> {
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = await readJson(request);
    if (body instanceof Response) return body;
    const csv = stringField(body, "csv");
    if (!csv) return json({ error: "JSON body needs a csv string" }, 400);
    return csv;
  }
  return readText(request);
}

async function readJson(request: Request): Promise<unknown | Response> {
  const text = await readText(request);
  if (text instanceof Response) return text;
  if (!text.trim()) return json({ error: "Expected a JSON body" }, 400);
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    return json({ error: `Invalid JSON: ${errorMessage(error)}` }, 400);
  }
}

async function readText(request: Request): Promise<string | Response> {
  const declared = Number(request.headers.get("content-length") || "0");
  if (Number.isFinite(declared) && declared > MAX_BODY) return json({ error: "Upload is too large" }, 413);
  const text = await request.text();
  if (text.length > MAX_BODY) return json({ error: "Upload is too large" }, 413);
  return text;
}

function parseSince(value: string): string | null {
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return null;
  return new Date(time).toISOString();
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "cache-control": "no-store" } });
}
