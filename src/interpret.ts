import { uniqueStrings, type OpportunityType } from "./domain";

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
}

export interface OpportunityDraft {
  title: string;
  url: string;
  organizer: string;
  eventDate: string | null;
  deadline: string | null;
  location: string | null;
  isVirtual: boolean;
  type: OpportunityType;
  audience: "senior" | "junior";
  topics: string[];
  summary: string;
}

const BLOCKED_HOSTS = [
  "linkedin.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "youtube.com",
  "wikipedia.org",
  "google.com",
  "bing.com",
  "duckduckgo.com",
];

const OPPORTUNITY_SIGNAL =
  /(call for (speakers|proposals|papers|judges|mentors)|call for speaker|\bcfp\b|keynote|\bpanel\b|podcast|hackathon|case competition|\bjudges?\b|judging|\bmentors?\b|mentoring|career panel|speaking)/i;

const VIRTUAL = /\b(virtual|online|remote|hybrid)\b/i;

const CITIES: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\btoronto\b|\bgta\b/i, label: "Toronto" },
  { pattern: /\bottawa\b/i, label: "Ottawa" },
  { pattern: /\bmontr[eé]al\b/i, label: "Montreal" },
  { pattern: /\bvancouver\b/i, label: "Vancouver" },
  { pattern: /\bcalgary\b/i, label: "Calgary" },
  { pattern: /\bedmonton\b/i, label: "Edmonton" },
  { pattern: /\bwaterloo\b/i, label: "Waterloo" },
  { pattern: /\bwinnipeg\b/i, label: "Winnipeg" },
  { pattern: /\bhalifax\b/i, label: "Halifax" },
  { pattern: /\bvictoria\b/i, label: "Victoria" },
  { pattern: /\bmississauga\b/i, label: "Mississauga" },
  { pattern: /\bontario\b/i, label: "Ontario" },
  { pattern: /\bquebec\b/i, label: "Quebec" },
];

const CANADA =
  /(toronto|\bgta\b|ontario|vancouver|montr[eé]al|calgary|ottawa|canada|canadian|quebec|winnipeg|edmonton|halifax|victoria|waterloo|mississauga|\bubc\b|rotman|\bivey\b|schulich|desautels|jdc west|smith school)/i;

const TOPIC_DICTIONARY: Array<{ label: string; pattern: RegExp }> = [
  { label: "ai", pattern: /\b(ai|artificial intelligence|machine learning|genai)\b/i },
  { label: "data", pattern: /\bdata (engineer|engineering|science)\b/i },
  { label: "cloud", pattern: /\b(cloud|cloud-native|kubernetes)\b/i },
  { label: "devops", pattern: /\b(devops|platform engineering)\b/i },
  { label: "security", pattern: /\bsecurity\b/i },
  { label: "fintech", pattern: /\b(fintech|finance)\b/i },
  { label: "banking", pattern: /\b(banking|digital banking|financial services)\b/i },
  { label: "design", pattern: /\b(ux|product design|service design)\b/i },
  { label: "marketing", pattern: /\bmarketing\b/i },
  { label: "product", pattern: /\bproduct\b/i },
  { label: "climate", pattern: /\b(climate|sustainability)\b/i },
  { label: "open source", pattern: /\bopen source\b/i },
  { label: "software", pattern: /\b(software|hackathon)\b/i },
  { label: "consulting", pattern: /\b(consulting|case competition)\b/i },
];

const MONTHS: Record<string, string> = {
  january: "01",
  jan: "01",
  february: "02",
  feb: "02",
  march: "03",
  mar: "03",
  april: "04",
  apr: "04",
  may: "05",
  june: "06",
  jun: "06",
  july: "07",
  jul: "07",
  august: "08",
  aug: "08",
  september: "09",
  sep: "09",
  sept: "09",
  october: "10",
  oct: "10",
  november: "11",
  nov: "11",
  december: "12",
  dec: "12",
};

const MONTH = "(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)";

const DEADLINE_HINT = /(deadline|due|closes|closing|submit|submission|apply by|applications close|cfp close)/i;

export function interpretHit(hit: SearchHit): OpportunityDraft | null {
  const title = cleanText(hit.title);
  const snippet = cleanText(hit.snippet);
  const url = normalizeUrl(hit.url);
  if (!title || !url) return null;
  if (isBlocked(url)) return null;

  const text = `${title}\n${snippet}`;
  if (!OPPORTUNITY_SIGNAL.test(text)) return null;

  const isVirtual = VIRTUAL.test(text);
  const location = locationFrom(text, isVirtual);
  if (!location && !isVirtual) return null;
  if (!CANADA.test(text) && !isVirtual) return null;

  const classified = classify(text);
  const dates = extractDates(text);

  return {
    title: title.slice(0, 180),
    url,
    organizer: organizerFrom(title, snippet, url),
    eventDate: dates.eventDate,
    deadline: dates.deadline,
    location: location ?? "Virtual",
    isVirtual,
    type: classified.type,
    audience: classified.audience,
    topics: topicsFrom(text),
    summary: (snippet || title).slice(0, 500),
  };
}

export function normalizeUrl(raw: string): string | null {
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|mc_)/i.test(key)) url.searchParams.delete(key);
    }
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const query = url.searchParams.toString();
    return `${url.protocol}//${url.hostname}${path}${query ? `?${query}` : ""}`;
  } catch {
    return null;
  }
}

function isBlocked(url: string): boolean {
  const host = new URL(url).hostname;
  return BLOCKED_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

function classify(text: string): { type: OpportunityType; audience: "senior" | "junior" } {
  const value = text.toLowerCase();
  if (/case competition|jdc west|caselab|casehack/.test(value)) return { type: "case_competition", audience: "junior" };
  if (/hackathon/.test(value)) return { type: "hackathon", audience: "junior" };
  if (/\bjudges?\b|judging/.test(value)) return { type: "judging", audience: "junior" };
  if (/mentorship|mentoring|\bmentors?\b/.test(value)) return { type: "mentoring", audience: "junior" };
  if (/career panel|alumni panel|panelists needed|panelist/.test(value)) return { type: "career_panel", audience: "junior" };
  if (/podcast/.test(value)) return { type: "podcast", audience: "senior" };
  if (/keynote/.test(value)) return { type: "keynote", audience: "senior" };
  if (/call for proposals|\bcfp\b|call for papers|call for speakers/.test(value)) return { type: "cfp", audience: "senior" };
  if (/\bpanel\b/.test(value)) return { type: "panel", audience: "senior" };
  return { type: "speaking", audience: "senior" };
}

function locationFrom(text: string, isVirtual: boolean): string | null {
  for (const city of CITIES) {
    if (city.pattern.test(text)) return city.label;
  }
  if (/\bcanada\b|\bcanadian\b/i.test(text)) return "Canada";
  if (isVirtual) return "Virtual";
  return null;
}

function organizerFrom(title: string, snippet: string, url: string): string {
  const call = title.match(/^(.{3,80}?):\s*call for (speakers|proposals|papers|judges|mentors)/i);
  if (call?.[1]) return cleanOrg(call[1]);
  const hosted = snippet.match(/\b(?:hosted|organized|presented)\s+by\s+([A-Z][^.,\n]{2,70})/);
  if (hosted?.[1]) return cleanOrg(hosted[1]);
  const host = new URL(url).hostname.replace(/^www\./, "");
  const known: Record<string, string> = {
    "sessionize.com": "Sessionize",
    "papercall.io": "PaperCall",
    "sauder.ubc.ca": "UBC Sauder",
  };
  return known[host] ?? host;
}

function cleanOrg(value: string): string {
  return value.replace(/\s+/g, " ").replace(/\s+\d{4}$/, "").trim();
}

function topicsFrom(text: string): string[] {
  return uniqueStrings(
    TOPIC_DICTIONARY.filter((topic) => topic.pattern.test(text)).map((topic) => topic.label),
    8,
  );
}

interface FoundDate {
  iso: string;
  index: number;
  end: number;
}

function extractDates(text: string): { eventDate: string | null; deadline: string | null } {
  const found: FoundDate[] = [];
  const patterns = [
    new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:\\s*[–-]\\s*\\d{1,2})?,?\\s+(20\\d{2})\\b`, "gi"),
    new RegExp(`\\b(\\d{1,2})(?:\\s*[–-]\\s*\\d{1,2})?\\s+${MONTH}\\s+(20\\d{2})\\b`, "gi"),
    new RegExp(`\\b(20\\d{2})-(\\d{2})-(\\d{2})\\b`, "g"),
    new RegExp(`\\b${MONTH}\\s+(20\\d{2})\\b`, "gi"),
  ];

  for (const pattern of patterns) {
    for (const match of text.matchAll(pattern)) {
      const index = match.index ?? 0;
      if (found.some((item) => index >= item.index && index < item.end)) continue;
      const iso = isoFromMatch(match);
      if (!iso) continue;
      found.push({ iso, index, end: index + match[0].length });
    }
  }

  found.sort((a, b) => a.index - b.index);
  let eventDate: string | null = null;
  let deadline: string | null = null;
  for (const item of found) {
    const before = text.slice(Math.max(0, item.index - 70), item.index);
    if (!deadline && DEADLINE_HINT.test(before)) {
      deadline = item.iso;
      continue;
    }
    if (!eventDate) eventDate = item.iso;
  }
  return { eventDate, deadline };
}

function isoFromMatch(match: RegExpMatchArray): string | null {
  const raw = match[0];
  if (/^20\d{2}-\d{2}-\d{2}$/.test(raw)) {
    return validIso(raw) ? raw : null;
  }
  const monthFirst = match[1] && MONTHS[match[1].toLowerCase()];
  if (monthFirst && match[2] && match[3]) {
    return composeIso(match[3], monthFirst, match[2]);
  }
  const dayFirstMonth = match[2] && MONTHS[match[2].toLowerCase()];
  if (dayFirstMonth && match[1] && match[3] && match[3].length === 4) {
    return composeIso(match[3], dayFirstMonth, match[1]);
  }
  const monthOnly = match[1] && MONTHS[match[1].toLowerCase()];
  if (monthOnly && match[2] && match[2].length === 4 && match[0].split(/\s+/).length === 2) {
    return `${match[2]}-${monthOnly}`;
  }
  return null;
}

function composeIso(year: string, month: string, day: string): string | null {
  const iso = `${year}-${month}-${day.padStart(2, "0")}`;
  return validIso(iso) ? iso : null;
}

function validIso(iso: string): boolean {
  const [year, month, day] = iso.split("-").map(Number);
  if (!year || !month || !day) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function cleanText(value: string | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}
