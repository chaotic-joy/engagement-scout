import { describe, expect, it } from "vitest";
import type { OpportunityProfile, PersonProfile } from "./domain";
import { rankOpportunities, scoreMatch } from "./matching";

function person(overrides: Partial<PersonProfile> = {}): PersonProfile {
  return {
    seniority: "senior",
    topics: [],
    skills: [],
    location: "Toronto",
    ...overrides,
  };
}

function opportunity(overrides: Partial<OpportunityProfile> = {}): OpportunityProfile {
  return {
    id: overrides.title ?? "opportunity",
    type: "cfp",
    title: "Call for speakers",
    summary: "A public call for speakers.",
    topics: [],
    location: "Toronto",
    isVirtual: false,
    deadline: null,
    ...overrides,
  };
}

describe("scoreMatch", () => {
  it("ranks an expert toward a keynote ahead of case-competition judging", () => {
    const expert = person({ seniority: "expert", topics: ["ai"], location: "Toronto" });
    const keynote = scoreMatch(expert, opportunity({ type: "keynote", title: "AI keynote", summary: "Keynote on AI systems." }));
    const judging = scoreMatch(
      expert,
      opportunity({ type: "case_competition", title: "Case judging", summary: "Judge a student case competition." }),
    );

    expect(keynote.score).toBeGreaterThan(judging.score);
    expect(keynote.reason.toLowerCase()).toContain("keynote");
  });

  it("ranks a junior person toward case judging ahead of a CFP", () => {
    const junior = person({
      seniority: "junior",
      topics: ["consulting"],
      location: "Toronto",
    });
    const cases = scoreMatch(
      junior,
      opportunity({
        type: "case_competition",
        title: "JDC West judges",
        summary: "Judge a case competition.",
      }),
    );
    const cfp = scoreMatch(junior, opportunity({ type: "cfp", title: "Conference CFP", summary: "Call for speakers." }));

    expect(cases.score).toBeGreaterThan(cfp.score);
    expect(cases.reason.toLowerCase()).toContain("case competition");
  });

  it("mentions overlapping topics and prefers a Toronto event for a Toronto person", () => {
    const profile = person({ seniority: "senior", topics: ["cloud", "security"], location: "Toronto" });
    const toronto = opportunity({
      id: "toronto",
      title: "Cloud security CFP",
      summary: "Call for speakers on cloud and security.",
      location: "Toronto",
      deadline: "2026-12-31",
    });
    const vancouver = opportunity({
      id: "vancouver",
      title: "Cloud security CFP",
      summary: "Call for speakers on cloud and security.",
      location: "Vancouver",
      deadline: "2026-12-01",
    });

    const ranked = rankOpportunities(profile, [vancouver, toronto]);

    expect(ranked.map((item) => item.id)).toEqual(["toronto", "vancouver"]);
    expect(ranked[0].reason.toLowerCase()).toContain("cloud");
    expect(ranked[0].reason.toLowerCase()).toContain("toronto");
  });

  it("explains a virtual event and hides a seniority mismatch with no shared topic", () => {
    const junior = person({ seniority: "junior", topics: ["climate"], location: "Toronto" });
    const virtual = opportunity({
      type: "podcast",
      title: "Climate founders podcast",
      summary: "Online podcast looking for climate guests.",
      location: "Virtual",
      isVirtual: true,
    });
    const unrelated = opportunity({
      type: "keynote",
      title: "Banking keynote",
      summary: "Keynote for banking executives.",
      location: "Calgary",
    });

    const ranked = rankOpportunities(junior, [virtual, unrelated]);

    expect(ranked.map((item) => item.title)).toEqual(["Climate founders podcast"]);
    expect(ranked[0].reason.toLowerCase()).toMatch(/online|virtual/);
  });

  it("breaks score ties toward the earlier deadline", () => {
    const profile = person({ seniority: "intermediate", topics: [], location: "Canada" });
    const later = opportunity({
      id: "later",
      type: "mentoring",
      title: "Later mentoring",
      summary: "Mentoring program.",
      location: "Canada",
      deadline: "2027-03-01",
    });
    const sooner = opportunity({
      id: "sooner",
      type: "mentoring",
      title: "Sooner mentoring",
      summary: "Mentoring program.",
      location: "Canada",
      deadline: "2026-12-15",
    });

    expect(rankOpportunities(profile, [later, sooner]).map((item) => item.id)).toEqual(["sooner", "later"]);
  });

  it("prefers banking and design topics and names a Simplii role", () => {
    const director = person({
      seniority: "senior",
      title: "Director, Product",
      company: "Simplii Financial",
      topics: ["product management"],
      location: "Toronto",
    });
    const fintech = opportunity({
      id: "fintech",
      title: "Digital banking product CFP",
      summary: "Call for speakers on digital banking and product management.",
      location: "Toronto",
    });
    const generic = opportunity({
      id: "generic",
      title: "Call for speakers",
      summary: "A public call for speakers.",
      location: "Toronto",
    });

    const ranked = rankOpportunities(director, [generic, fintech]);

    expect(ranked.map((item) => item.id)).toEqual(["fintech", "generic"]);
    expect(ranked[0].reason).toContain("Director, Product at Simplii Financial");
    expect(ranked[0].reason.toLowerCase()).toContain("product management");
  });
});
