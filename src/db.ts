import type { MatchStatus, OpportunityType, Seniority } from "./domain";
import { rankOpportunities } from "./matching";

export interface PersonRecord {
  id: string;
  name: string;
  linkedinUrl: string | null;
  title: string | null;
  company: string | null;
  seniority: Seniority;
  topics: string[];
  skills: string[];
  location: string | null;
  enrichmentStatus: string;
  enrichmentNote: string | null;
  enrichedAt: string | null;
  employerReview: boolean;
  isSample: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OpportunityRecord {
  id: string;
  title: string;
  url: string;
  organizer: string;
  eventDate: string | null;
  deadline: string | null;
  location: string | null;
  isVirtual: boolean;
  type: OpportunityType;
  audience: "senior" | "junior" | "any";
  topics: string[];
  summary: string;
  source: string;
  isSample: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
}

export interface MatchRecord {
  personId: string;
  opportunityId: string;
  score: number;
  reason: string;
  status: MatchStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PersonInput {
  id?: string;
  name: string;
  linkedinUrl: string | null;
  title: string | null;
  company: string | null;
  seniority: Seniority;
  topics: string[];
  skills?: string[];
  location: string | null;
  enrichmentStatus: string;
  enrichmentNote: string | null;
  enrichedAt?: string | null;
  employerReview?: boolean;
  isSample?: boolean;
}

interface PersonRow {
  id: string;
  name: string;
  linkedin_url: string | null;
  title: string | null;
  company: string | null;
  seniority: Seniority;
  topics: string;
  skills: string;
  location: string | null;
  enrichment_status: string;
  enrichment_note: string | null;
  enriched_at: string | null;
  employer_review: number;
  is_sample: number;
  created_at: string;
  updated_at: string;
}

interface OpportunityRow {
  id: string;
  title: string;
  url: string;
  organizer: string;
  event_date: string | null;
  deadline: string | null;
  location: string | null;
  is_virtual: number;
  type: OpportunityType;
  audience: "senior" | "junior" | "any";
  topics: string;
  summary: string;
  source: string;
  is_sample: number;
  first_seen_at: string;
  last_seen_at: string;
}

export async function listPeople(db: D1Database): Promise<PersonRecord[]> {
  const { results } = await db.prepare("SELECT * FROM people ORDER BY name COLLATE NOCASE").all<PersonRow>();
  return results.map(mapPerson);
}

export async function getPerson(db: D1Database, id: string): Promise<PersonRecord | null> {
  const row = await db.prepare("SELECT * FROM people WHERE id = ?").bind(id).first<PersonRow>();
  return row ? mapPerson(row) : null;
}

export async function insertPerson(db: D1Database, input: PersonInput): Promise<PersonRecord> {
  const now = new Date().toISOString();
  const id = input.id ?? crypto.randomUUID();
  await db
    .prepare(
      `INSERT INTO people (
        id, name, linkedin_url, title, company, seniority, topics, skills, location,
        enrichment_status, enrichment_note, enriched_at, employer_review, is_sample, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id,
      input.name,
      input.linkedinUrl,
      input.title,
      input.company,
      input.seniority,
      JSON.stringify(input.topics),
      JSON.stringify(input.skills ?? []),
      input.location,
      input.enrichmentStatus,
      input.enrichmentNote,
      input.enrichedAt ?? null,
      input.employerReview ? 1 : 0,
      input.isSample ? 1 : 0,
      now,
      now,
    )
    .run();
  const person = await getPerson(db, id);
  if (!person) throw new Error("Could not read the person that was just saved");
  return person;
}

export async function updatePersonEnrichment(
  db: D1Database,
  id: string,
  fields: {
    title: string | null;
    company: string | null;
    seniority: Seniority;
    topics: string[];
    skills: string[];
    location: string | null;
    enrichmentStatus: string;
    enrichmentNote: string | null;
    enrichedAt: string | null;
    employerReview: boolean;
  },
): Promise<void> {
  await db
    .prepare(
      `UPDATE people SET
        title = ?, company = ?, seniority = ?, topics = ?, skills = ?, location = ?,
        enrichment_status = ?, enrichment_note = ?, enriched_at = ?, employer_review = ?, updated_at = ?
      WHERE id = ?`,
    )
    .bind(
      fields.title,
      fields.company,
      fields.seniority,
      JSON.stringify(fields.topics),
      JSON.stringify(fields.skills),
      fields.location,
      fields.enrichmentStatus,
      fields.enrichmentNote,
      fields.enrichedAt,
      fields.employerReview ? 1 : 0,
      new Date().toISOString(),
      id,
    )
    .run();
}

export async function deletePerson(db: D1Database, id: string): Promise<boolean> {
  await db.prepare("DELETE FROM matches WHERE person_id = ?").bind(id).run();
  const result = await db.prepare("DELETE FROM people WHERE id = ?").bind(id).run();
  return (result.meta.changes ?? 0) > 0;
}

export async function listOpportunities(db: D1Database): Promise<OpportunityRecord[]> {
  const { results } = await db
    .prepare("SELECT * FROM opportunities ORDER BY deadline IS NULL, deadline, title COLLATE NOCASE")
    .all<OpportunityRow>();
  return results.map(mapOpportunity);
}

export interface OpportunityWrite {
  id?: string;
  title: string;
  url: string;
  organizer: string;
  eventDate: string | null;
  deadline: string | null;
  location: string | null;
  isVirtual: boolean;
  type: OpportunityType;
  audience: "senior" | "junior" | "any";
  topics: string[];
  summary: string;
  source: string;
  isSample: boolean;
}

export async function upsertDiscoveredOpportunity(
  db: D1Database,
  draft: OpportunityWrite,
): Promise<"created" | "updated"> {
  const existing = await db
    .prepare("SELECT id, first_seen_at FROM opportunities WHERE url = ?")
    .bind(draft.url)
    .first<{ id: string; first_seen_at: string }>();
  const now = new Date().toISOString();
  if (!existing) {
    await db
      .prepare(
        `INSERT INTO opportunities (
          id, title, url, organizer, event_date, deadline, location, is_virtual, type, audience,
          topics, summary, source, is_sample, first_seen_at, last_seen_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .bind(
        crypto.randomUUID(),
        draft.title,
        draft.url,
        draft.organizer,
        draft.eventDate,
        draft.deadline,
        draft.location,
        draft.isVirtual ? 1 : 0,
        draft.type,
        draft.audience,
        JSON.stringify(draft.topics),
        draft.summary,
        draft.source,
        now,
        now,
      )
      .run();
    return "created";
  }

  await db
    .prepare(
      `UPDATE opportunities SET
        title = ?, organizer = ?, event_date = ?, deadline = ?, location = ?, is_virtual = ?,
        type = ?, audience = ?, topics = ?, summary = ?, source = ?, is_sample = 0, last_seen_at = ?
      WHERE id = ?`,
    )
    .bind(
      draft.title,
      draft.organizer,
      draft.eventDate,
      draft.deadline,
      draft.location,
      draft.isVirtual ? 1 : 0,
      draft.type,
      draft.audience,
      JSON.stringify(draft.topics),
      draft.summary,
      draft.source,
      now,
      existing.id,
    )
    .run();
  return "updated";
}

export async function replaceSampleData(db: D1Database, people: PersonInput[], opportunities: OpportunityWrite[]): Promise<void> {
  const samplePeople = await db.prepare("SELECT id FROM people WHERE is_sample = 1").all<{ id: string }>();
  const sampleOpps = await db.prepare("SELECT id FROM opportunities WHERE is_sample = 1").all<{ id: string }>();
  const deletes: D1PreparedStatement[] = [];
  for (const person of samplePeople.results) {
    deletes.push(db.prepare("DELETE FROM matches WHERE person_id = ?").bind(person.id));
  }
  for (const opportunity of sampleOpps.results) {
    deletes.push(db.prepare("DELETE FROM matches WHERE opportunity_id = ?").bind(opportunity.id));
  }
  for (const opportunity of opportunities) {
    deletes.push(db.prepare("DELETE FROM matches WHERE opportunity_id IN (SELECT id FROM opportunities WHERE url = ?)").bind(opportunity.url));
    deletes.push(db.prepare("DELETE FROM opportunities WHERE url = ?").bind(opportunity.url));
  }
  deletes.push(db.prepare("DELETE FROM people WHERE is_sample = 1"));
  deletes.push(db.prepare("DELETE FROM opportunities WHERE is_sample = 1"));
  if (deletes.length > 0) await db.batch(deletes);

  for (const person of people) {
    await insertPerson(db, { ...person, isSample: true, enrichmentStatus: "sample", enrichmentNote: "Labelled sample. Enrichment was not called." });
  }
  const now = new Date().toISOString();
  if (opportunities.length > 0) {
    await db.batch(
      opportunities.map((opportunity) =>
        db
          .prepare(
            `INSERT INTO opportunities (
              id, title, url, organizer, event_date, deadline, location, is_virtual, type, audience,
              topics, summary, source, is_sample, first_seen_at, last_seen_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sample', 1, ?, ?)`,
          )
          .bind(
            opportunity.id ?? crypto.randomUUID(),
            opportunity.title,
            opportunity.url,
            opportunity.organizer,
            opportunity.eventDate,
            opportunity.deadline,
            opportunity.location,
            opportunity.isVirtual ? 1 : 0,
            opportunity.type,
            opportunity.audience,
            JSON.stringify(opportunity.topics),
            opportunity.summary,
            now,
            now,
          ),
      ),
    );
  }
}

export interface MatchView extends MatchRecord {
  personName: string;
  personSeniority: Seniority;
  opportunity: OpportunityRecord;
}

export async function listMatches(db: D1Database): Promise<MatchView[]> {
  const { results } = await db
    .prepare(
      `SELECT m.person_id, m.opportunity_id, m.score, m.reason, m.status, m.created_at, m.updated_at,
              p.name AS person_name, p.seniority AS person_seniority,
              o.id, o.title, o.url, o.organizer, o.event_date, o.deadline, o.location, o.is_virtual,
              o.type, o.audience, o.topics, o.summary, o.source, o.is_sample, o.first_seen_at, o.last_seen_at
       FROM matches m
       JOIN people p ON p.id = m.person_id
       JOIN opportunities o ON o.id = m.opportunity_id
       ORDER BY m.score DESC, o.deadline IS NULL, o.deadline`,
    )
    .all<MatchJoinRow>();
  return results.map(mapMatch);
}

export async function setMatchStatus(
  db: D1Database,
  personId: string,
  opportunityId: string,
  status: MatchStatus,
): Promise<boolean> {
  const result = await db
    .prepare("UPDATE matches SET status = ?, updated_at = ? WHERE person_id = ? AND opportunity_id = ?")
    .bind(status, new Date().toISOString(), personId, opportunityId)
    .run();
  return (result.meta.changes ?? 0) > 0;
}

export async function recomputeMatches(db: D1Database): Promise<number> {
  const people = await listPeople(db);
  const opportunities = await listOpportunities(db);
  const now = new Date().toISOString();
  let count = 0;
  for (const person of people) {
    await db.prepare("DELETE FROM matches WHERE person_id = ? AND status = 'new'").bind(person.id).run();
    const ranked = rankOpportunities(person, opportunities);
    if (ranked.length === 0) continue;
    await db.batch(
      ranked.map((item) =>
        db
          .prepare(
            `INSERT INTO matches (person_id, opportunity_id, score, reason, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, 'new', ?, ?)
             ON CONFLICT(person_id, opportunity_id) DO UPDATE SET
               score = excluded.score,
               reason = excluded.reason,
               updated_at = excluded.updated_at`,
          )
          .bind(person.id, item.id, item.score, item.reason, now, now),
      ),
    );
    count += ranked.length;
  }
  return count;
}

export interface DigestMatch {
  person: Pick<PersonRecord, "id" | "name" | "title" | "seniority" | "location">;
  matches: Array<{
    score: number;
    reason: string;
    status: MatchStatus;
    matchedAt: string;
    opportunity: OpportunityRecord;
  }>;
}

export async function digestSince(db: D1Database, since: string): Promise<DigestMatch[]> {
  const { results } = await db
    .prepare(
      `SELECT m.person_id, m.opportunity_id, m.score, m.reason, m.status, m.created_at, m.updated_at,
              p.name AS person_name, p.title AS person_title, p.seniority AS person_seniority, p.location AS person_location,
              o.id, o.title, o.url, o.organizer, o.event_date, o.deadline, o.location, o.is_virtual,
              o.type, o.audience, o.topics, o.summary, o.source, o.is_sample, o.first_seen_at, o.last_seen_at
       FROM matches m
       JOIN people p ON p.id = m.person_id
       JOIN opportunities o ON o.id = m.opportunity_id
       WHERE m.status != 'not_relevant' AND (o.first_seen_at >= ? OR m.created_at >= ?)
       ORDER BY p.name COLLATE NOCASE, m.score DESC`,
    )
    .bind(since, since)
    .all<DigestRow>();

  const grouped = new Map<string, DigestMatch>();
  for (const row of results) {
    const current = grouped.get(row.person_id) ?? {
      person: {
        id: row.person_id,
        name: row.person_name,
        title: row.person_title,
        seniority: row.person_seniority,
        location: row.person_location,
      },
      matches: [],
    };
    current.matches.push({
      score: row.score,
      reason: row.reason,
      status: row.status,
      matchedAt: row.created_at,
      opportunity: mapOpportunity(row),
    });
    grouped.set(row.person_id, current);
  }
  return [...grouped.values()];
}

export interface RefreshRun {
  id: string;
  trigger: string;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  newCount: number;
  updatedCount: number;
  queryCount: number;
  error: string | null;
}

export async function latestRun(db: D1Database): Promise<RefreshRun | null> {
  const row = await db
    .prepare("SELECT * FROM refresh_runs ORDER BY started_at DESC LIMIT 1")
    .first<RunRow>();
  return row ? mapRun(row) : null;
}

export async function listRuns(db: D1Database): Promise<RefreshRun[]> {
  const { results } = await db.prepare("SELECT * FROM refresh_runs ORDER BY started_at DESC LIMIT 20").all<RunRow>();
  return results.map(mapRun);
}

export async function runningRefresh(db: D1Database): Promise<RefreshRun | null> {
  const row = await db
    .prepare("SELECT * FROM refresh_runs WHERE status = 'running' ORDER BY started_at DESC LIMIT 1")
    .first<RunRow>();
  return row ? mapRun(row) : null;
}

export async function startRun(db: D1Database, trigger: string): Promise<string> {
  const id = crypto.randomUUID();
  await db
    .prepare("INSERT INTO refresh_runs (id, trigger, started_at, status) VALUES (?, ?, ?, 'running')")
    .bind(id, trigger, new Date().toISOString())
    .run();
  return id;
}

export async function finishRun(
  db: D1Database,
  id: string,
  fields: { status: "ok" | "error"; newCount: number; updatedCount: number; queryCount: number; error: string | null },
): Promise<void> {
  await db
    .prepare(
      `UPDATE refresh_runs SET finished_at = ?, status = ?, new_count = ?, updated_count = ?, query_count = ?, error = ? WHERE id = ?`,
    )
    .bind(new Date().toISOString(), fields.status, fields.newCount, fields.updatedCount, fields.queryCount, fields.error, id)
    .run();
}

function mapPerson(row: PersonRow): PersonRecord {
  return {
    id: row.id,
    name: row.name,
    linkedinUrl: row.linkedin_url,
    title: row.title,
    company: row.company,
    seniority: row.seniority,
    topics: parseJsonArray(row.topics),
    skills: parseJsonArray(row.skills),
    location: row.location,
    enrichmentStatus: row.enrichment_status,
    enrichmentNote: row.enrichment_note,
    enrichedAt: row.enriched_at,
    employerReview: row.employer_review === 1,
    isSample: row.is_sample === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapOpportunity(row: OpportunityRow): OpportunityRecord {
  return {
    id: row.id,
    title: row.title,
    url: row.url,
    organizer: row.organizer,
    eventDate: row.event_date,
    deadline: row.deadline,
    location: row.location,
    isVirtual: row.is_virtual === 1,
    type: row.type,
    audience: row.audience,
    topics: parseJsonArray(row.topics),
    summary: row.summary,
    source: row.source,
    isSample: row.is_sample === 1,
    firstSeenAt: row.first_seen_at,
    lastSeenAt: row.last_seen_at,
  };
}

interface MatchJoinRow extends OpportunityRow {
  person_id: string;
  opportunity_id: string;
  score: number;
  reason: string;
  status: MatchStatus;
  created_at: string;
  updated_at: string;
  person_name: string;
  person_seniority: Seniority;
}

function mapMatch(row: MatchJoinRow): MatchView {
  return {
    personId: row.person_id,
    opportunityId: row.opportunity_id,
    score: row.score,
    reason: row.reason,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    personName: row.person_name,
    personSeniority: row.person_seniority,
    opportunity: mapOpportunity(row),
  };
}

interface DigestRow extends MatchJoinRow {
  person_title: string | null;
  person_location: string | null;
}

interface RunRow {
  id: string;
  trigger: string;
  started_at: string;
  finished_at: string | null;
  status: string;
  new_count: number;
  updated_count: number;
  query_count: number;
  error: string | null;
}

function mapRun(row: RunRow): RefreshRun {
  return {
    id: row.id,
    trigger: row.trigger,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    status: row.status,
    newCount: row.new_count,
    updatedCount: row.updated_count,
    queryCount: row.query_count,
    error: row.error,
  };
}

function parseJsonArray(value: string): string[] {
  try {
    const parsed = JSON.parse(value) as unknown;
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}
