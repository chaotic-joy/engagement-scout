import { normalizeSeniority, uniqueStrings, type Seniority } from "./domain";
import { defaultCompany } from "./simplii";

export interface ParsedPerson {
  name: string;
  linkedinUrl: string | null;
  title: string | null;
  company: string | null;
  seniority: Seniority;
  topics: string[];
  location: string | null;
}

export interface CsvRowError {
  row: number;
  message: string;
}

export interface CsvParseResult {
  people: ParsedPerson[];
  errors: CsvRowError[];
}

type Field = "name" | "linkedin" | "title" | "company" | "seniority" | "topics" | "skills" | "location";

const HEADER_MAP: Record<string, Field> = {
  name: "name",
  full_name: "name",
  linkedin: "linkedin",
  linkedin_url: "linkedin",
  linkedinurl: "linkedin",
  profile: "linkedin",
  profile_url: "linkedin",
  title: "title",
  job_title: "title",
  role: "title",
  company: "company",
  organization: "company",
  employer: "company",
  seniority: "seniority",
  level: "seniority",
  topics: "topics",
  interests: "topics",
  focus: "topics",
  skills: "skills",
  location: "location",
  city: "location",
};

export function parseCsv(input: string): CsvParseResult {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const rows = parseRows(text).filter((row) => row.some((cell) => cell.trim() !== ""));
  if (rows.length === 0) {
    return { people: [], errors: [{ row: 1, message: "CSV is empty" }] };
  }

  const header = rows[0].map(normalizeHeader);
  const columns = header.map((cell) => HEADER_MAP[cell] ?? null);
  if (!columns.includes("name")) {
    return { people: [], errors: [{ row: 1, message: "CSV needs a name column" }] };
  }

  const people: ParsedPerson[] = [];
  const errors: CsvRowError[] = [];

  rows.slice(1).forEach((row, index) => {
    const rowNumber = index + 2;
    const record: Partial<Record<Field, string>> = {};
    const topicParts: string[] = [];
    columns.forEach((field, cellIndex) => {
      if (!field) return;
      const value = (row[cellIndex] ?? "").trim();
      if (!value) return;
      if (field === "topics" || field === "skills") {
        topicParts.push(value);
        return;
      }
      if (record[field] === undefined) record[field] = value;
    });

    if (!record.name) {
      errors.push({ row: rowNumber, message: "Name is required" });
      return;
    }

    let linkedinUrl: string | null = null;
    if (record.linkedin) {
      linkedinUrl = normalizeLinkedIn(record.linkedin);
      if (!linkedinUrl) {
        errors.push({ row: rowNumber, message: "LinkedIn URL is not a LinkedIn profile link. The person was saved without it." });
      }
    }

    people.push({
      name: record.name,
      linkedinUrl,
      title: emptyToNull(record.title),
      company: defaultCompany(record.company),
      seniority: normalizeSeniority(record.seniority),
      topics: splitTopics(topicParts.join(";")),
      location: emptyToNull(record.location),
    });
  });

  return { people, errors };
}

export function splitTopics(value: string | string[] | null | undefined): string[] {
  if (Array.isArray(value)) return uniqueStrings(value, 12);
  if (!value) return [];
  const separator = value.includes(";") ? ";" : value.includes("|") ? "|" : ",";
  return uniqueStrings(value.split(separator), 12);
}

export function normalizeLinkedIn(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/\//, "")}`;
  try {
    const url = new URL(withProtocol);
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "linkedin.com") return null;
    const path = url.pathname.replace(/\/+$/, "");
    if (!/^\/in\/[^/]+$/i.test(path)) return null;
    return `https://www.linkedin.com${path}`;
  } catch {
    return null;
  }
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function emptyToNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function parseRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      row.push(cell);
      cell = "";
      continue;
    }
    if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      continue;
    }
    cell += char;
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
