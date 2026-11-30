import {
  deletePerson,
  finishRun,
  getPerson,
  insertPerson,
  listPeople,
  recomputeMatches,
  replaceSampleData,
  runningRefresh,
  startRun,
  updatePersonEnrichment,
  upsertDiscoveredOpportunity,
  type PersonInput,
  type PersonRecord,
} from "./db";
import { uniqueStrings, type Seniority } from "./domain";
import { enrichmentKey, resolveEnrichmentProvider, type EnrichedProfile } from "./enrichment";
import { interpretHit } from "./interpret";
import { errorMessage, log } from "./log";
import { buildQueries } from "./queries";
import { SAMPLE_OPPORTUNITIES, SAMPLE_PEOPLE } from "./sample";
import { resolveSearchProvider, searchKey } from "./search";
import { employerNeedsReview } from "./simplii";

export interface RefreshResult {
  skipped: boolean;
  newCount: number;
  updatedCount: number;
  queryCount: number;
  enriched: number;
  error: string | null;
}

export async function runRefresh(env: Env, trigger: "cron" | "manual"): Promise<RefreshResult> {
  const active = await runningRefresh(env.DB);
  if (active) {
    const age = Date.now() - Date.parse(active.startedAt);
    if (Number.isFinite(age) && age < 10 * 60 * 1000) {
      return { skipped: true, newCount: 0, updatedCount: 0, queryCount: 0, enriched: 0, error: "A refresh is already running" };
    }
  }

  const runId = await startRun(env.DB, trigger);
  let newCount = 0;
  let updatedCount = 0;
  let queryCount = 0;
  let enriched = 0;
  const problems: string[] = [];

  try {
    const people = await listPeople(env.DB);
    enriched = await enrichPending(env, people);
    const provider = resolveSearchProvider(env.SEARCH_PROVIDER);
    const key = searchKey(env.SEARCH_API_KEY);
    const queries = buildQueries(people);
    queryCount = key ? queries.length : 0;

    if (!key) {
      problems.push("Search is off because SEARCH_API_KEY is not set. Existing opportunities were kept.");
    } else {
      for (const query of queries) {
        try {
          const hits = await provider.search(query, key, 5);
          for (const hit of hits) {
            const draft = interpretHit(hit);
            if (!draft) continue;
            const outcome = await upsertDiscoveredOpportunity(env.DB, { ...draft, source: provider.id, isSample: false });
            if (outcome === "created") newCount += 1;
            else updatedCount += 1;
          }
        } catch (error) {
          problems.push(errorMessage(error));
          log("error", "search query failed", { provider: provider.id, error: errorMessage(error) });
        }
      }
    }

    await recomputeMatches(env.DB);
    const error = problems.length > 0 ? problems.slice(0, 5).join(" ") : null;
    await finishRun(env.DB, runId, {
      status: problems.some((problem) => !problem.startsWith("Search is off")) ? "error" : "ok",
      newCount,
      updatedCount,
      queryCount,
      error,
    });
    return { skipped: false, newCount, updatedCount, queryCount, enriched, error };
  } catch (error) {
    const message = errorMessage(error);
    await finishRun(env.DB, runId, { status: "error", newCount, updatedCount, queryCount, error: message });
    log("error", "refresh failed", { error: message });
    return { skipped: false, newCount, updatedCount, queryCount, enriched, error: message };
  }
}

export async function enrichPersonRecord(env: Env, person: PersonRecord): Promise<PersonRecord> {
  if (person.isSample) return person;
  const provider = resolveEnrichmentProvider(env.ENRICHMENT_PROVIDER);
  const key = enrichmentKey(env.ENRICHMENT_API_KEY);
  if (!person.linkedinUrl) {
    await updatePersonEnrichment(env.DB, person.id, {
      ...snapshot(person),
      enrichmentStatus: "skipped",
      enrichmentNote: "No LinkedIn URL to enrich. Showing the details you entered.",
      enrichedAt: null,
    });
  } else if (!key) {
    await updatePersonEnrichment(env.DB, person.id, {
      ...snapshot(person),
      enrichmentStatus: "off",
      enrichmentNote: "Enrichment is off because ENRICHMENT_API_KEY is not set. Showing the details you entered.",
      enrichedAt: person.enrichedAt,
    });
  } else {
    try {
      const enriched = await provider.enrich({ name: person.name, linkedinUrl: person.linkedinUrl }, key);
      if (!enriched) {
        await updatePersonEnrichment(env.DB, person.id, {
          ...snapshot(person),
          enrichmentStatus: "not_found",
          enrichmentNote: `${provider.name} had no public match for this LinkedIn URL. Showing the details you entered.`,
          enrichedAt: null,
        });
      } else {
        const review = employerNeedsReview(enriched.company);
        const employerNote = review
          ? ` Current employer is ${enriched.company}, not Simplii Financial. The person stays on the roster for review.`
          : "";
        await updatePersonEnrichment(env.DB, person.id, {
          ...mergeEnrichment(person, enriched),
          enrichmentStatus: "enriched",
          enrichmentNote: `Enriched with ${provider.name}.${employerNote}`,
          enrichedAt: new Date().toISOString(),
          employerReview: review,
        });
      }
    } catch (error) {
      await updatePersonEnrichment(env.DB, person.id, {
        ...snapshot(person),
        enrichmentStatus: "failed",
        enrichmentNote: errorMessage(error),
        enrichedAt: person.enrichedAt,
      });
    }
  }

  const updated = await getPerson(env.DB, person.id);
  if (!updated) throw new Error("Person disappeared during enrichment");
  return updated;
}

async function enrichPending(env: Env, people: PersonRecord[]): Promise<number> {
  if (!enrichmentKey(env.ENRICHMENT_API_KEY)) return 0;
  const pending = people
    .filter((person) => !person.isSample && person.linkedinUrl && person.enrichmentStatus !== "enriched")
    .slice(0, 8);
  for (const person of pending) {
    await enrichPersonRecord(env, person);
  }
  return pending.length;
}

function snapshot(person: PersonRecord) {
  return {
    title: person.title,
    company: person.company,
    seniority: person.seniority,
    topics: person.topics,
    skills: person.skills,
    location: person.location,
    employerReview: person.employerReview,
  };
}

function mergeEnrichment(person: PersonRecord, enriched: EnrichedProfile) {
  const seniority: Seniority =
    enriched.seniority && enriched.seniority !== "unknown" ? enriched.seniority : person.seniority;
  return {
    title: enriched.title || person.title,
    company: enriched.company || person.company,
    seniority,
    topics: uniqueStrings([...person.topics, ...enriched.topics], 16),
    skills: enriched.skills.length > 0 ? enriched.skills : person.skills,
    location: enriched.location || person.location,
  };
}

export async function loadSample(env: Env): Promise<void> {
  await replaceSampleData(
    env.DB,
    SAMPLE_PEOPLE.map(
      (person): PersonInput => ({
        id: person.id,
        name: person.name,
        linkedinUrl: person.linkedinUrl,
        title: person.title,
        company: person.company,
        seniority: person.seniority,
        topics: person.topics,
        location: person.location,
        enrichmentStatus: "sample",
        enrichmentNote: "Labelled sample. Enrichment was not called.",
        isSample: true,
      }),
    ),
    SAMPLE_OPPORTUNITIES.map((opportunity) => ({
      ...opportunity,
      source: "sample",
      isSample: true,
    })),
  );
  await recomputeMatches(env.DB);
}

export async function removePerson(env: Env, id: string): Promise<boolean> {
  return deletePerson(env.DB, id);
}
