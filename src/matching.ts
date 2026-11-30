import {
  JUNIOR_TYPES,
  SENIOR_TYPES,
  seniorityLabel,
  typeLabel,
  type OpportunityProfile,
  type PersonProfile,
  type Seniority,
} from "./domain";

export const MINIMUM_SCORE = 32;

const TOPIC_NEEDLES: Record<string, string[]> = {
  ai: ["ai", "artificial intelligence", "machine learning", "genai", "ml"],
  "machine learning": ["machine learning", "ml", "ai", "genai"],
  "data engineering": ["data engineer", "data engineering", "data"],
  data: ["data", "data engineer", "analytics"],
  cloud: ["cloud", "cloud-native", "kubernetes"],
  kubernetes: ["kubernetes", "cloud-native", "k8s"],
  devops: ["devops", "platform engineering", "ci/cd"],
  security: ["security"],
  fintech: ["fintech", "finance"],
  finance: ["finance", "fintech", "trading"],
  product: ["product"],
  consulting: ["consulting", "case competition"],
  "case competitions": ["case competition", "case competitions", "jdc"],
  "case competition": ["case competition", "jdc"],
  software: ["software", "hackathon", "engineering"],
  hackathons: ["hackathon", "hackathons"],
  hackathon: ["hackathon", "hackathons"],
  climate: ["climate", "sustainability"],
  "open source": ["open source"],
};

export interface ScoredMatch {
  score: number;
  reason: string;
}

export function scoreMatch(person: PersonProfile, opportunity: OpportunityProfile): ScoredMatch {
  const reasons: string[] = [];
  let score = 0;
  const seniorish = person.seniority === "senior" || person.seniority === "expert";
  const juniorish = person.seniority === "junior" || person.seniority === "intermediate";
  const seniorType = SENIOR_TYPES.has(opportunity.type);
  const juniorType = JUNIOR_TYPES.has(opportunity.type);

  if (seniorish && seniorType) {
    score += person.seniority === "expert" && (opportunity.type === "keynote" || opportunity.type === "panel") ? 46 : 36;
    reasons.push(`${seniorityLabel(person.seniority)} profile fits a ${typeLabel(opportunity.type)}`);
  } else if (juniorish && juniorType) {
    score += 36;
    reasons.push(`${seniorityLabel(person.seniority)} profile fits ${typeLabel(opportunity.type)}`);
  } else if (person.seniority === "unknown") {
    score += 18;
    reasons.push("Seniority was not set, so this is only a general fit");
  } else {
    score += 6;
    reasons.push(`${seniorityLabel(person.seniority)} is a weak fit for ${typeLabel(opportunity.type)}`);
  }

  const overlap = topicOverlap(person, opportunity);
  if (overlap.length > 0) {
    score += Math.min(30, overlap.length * 15);
    reasons.push(`Shared focus on ${formatList(overlap.slice(0, 3))}`);
  }

  const place = placeFit(person.location, opportunity.location, opportunity.isVirtual);
  score += place.score;
  if (place.reason) reasons.push(place.reason);

  const ordered = [reasons[0]];
  const topicReason = reasons.find((reason) => reason.startsWith("Shared focus"));
  const placeReason = place.reason ? reasons.find((reason) => reason === place.reason) : undefined;
  if (topicReason) ordered.push(topicReason);
  if (placeReason && ordered.length < 3) ordered.push(placeReason);

  return {
    score: clamp(score),
    reason: `${ordered.filter(Boolean).slice(0, 3).join(". ")}.`,
  };
}

export function rankOpportunities<T extends OpportunityProfile>(
  person: PersonProfile,
  opportunities: T[],
): Array<T & ScoredMatch> {
  return opportunities
    .map((opportunity) => ({ ...opportunity, ...scoreMatch(person, opportunity) }))
    .filter((opportunity) => opportunity.score >= MINIMUM_SCORE)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (a.deadline || "9999-99-99").localeCompare(b.deadline || "9999-99-99");
    });
}

function topicOverlap(person: PersonProfile, opportunity: OpportunityProfile): string[] {
  const haystack = [opportunity.title, opportunity.summary, ...opportunity.topics].join(" ").toLowerCase();
  const found: string[] = [];
  for (const topic of [...person.topics, ...person.skills]) {
    const label = topic.trim();
    if (!label) continue;
    const needles = TOPIC_NEEDLES[label.toLowerCase()] ?? [label.toLowerCase()];
    if (needles.some((needle) => haystack.includes(needle)) && !found.some((item) => item.toLowerCase() === label.toLowerCase())) {
      found.push(label);
    }
  }
  return found;
}

function placeFit(
  personLocation: string | null,
  opportunityLocation: string | null,
  isVirtual: boolean,
): { score: number; reason: string | null } {
  const person = (personLocation ?? "").toLowerCase();
  const opportunity = (opportunityLocation ?? "").toLowerCase();
  const personToronto = /toronto|\bgta\b/.test(person);
  const opportunityToronto = /toronto|\bgta\b/.test(opportunity);
  const personCanada = personToronto || /canada|ontario|vancouver|montr[eé]al|calgary|ottawa|quebec|waterloo/.test(person);
  const opportunityCanada =
    opportunityToronto || /canada|ontario|vancouver|montr[eé]al|calgary|ottawa|quebec|waterloo/.test(opportunity);

  let score = 0;
  let reason: string | null = null;

  if (isVirtual) {
    score += 12;
    reason = "It is online, so location is flexible";
  }
  if (personToronto && opportunityToronto) {
    score += 20;
    reason = "It is in Toronto";
  } else if (personCanada && opportunityCanada) {
    score += 12;
    reason = reason ?? "It is in Canada";
  } else if (!isVirtual && person && opportunity && !(personCanada && opportunityCanada)) {
    score -= 10;
  }

  return { score, reason };
}

function formatList(values: string[]): string {
  if (values.length === 1) return values[0];
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, -1).join(", ")}, and ${values[values.length - 1]}`;
}

function clamp(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score)));
}

export function audienceFor(seniority: Seniority): "senior" | "junior" | "any" {
  if (seniority === "senior" || seniority === "expert") return "senior";
  if (seniority === "junior" || seniority === "intermediate") return "junior";
  return "any";
}
