import { describe, expect, it } from "vitest";
import { interpretHit } from "./interpret";

describe("interpretHit", () => {
  it("keeps a real Toronto CFP and only dates that are written in the hit", () => {
    const draft = interpretHit({
      title: "DevOps Toronto 2026: Call for Speakers @ Sessionize.com",
      url: "https://www.sessionize.com/devops-toronto-2026/?utm_source=newsletter",
      snippet:
        "Hosted by DevOps Toronto. Call closes 31 Dec 2026. 30-minute talks on cloud-native, DevOps, GenAI, and security in Toronto.",
    });

    expect(draft).toMatchObject({
      url: "https://sessionize.com/devops-toronto-2026",
      organizer: "DevOps Toronto",
      deadline: "2026-12-31",
      eventDate: null,
      location: "Toronto",
      isVirtual: false,
      type: "cfp",
      audience: "senior",
    });
    expect(draft?.topics).toEqual(expect.arrayContaining(["devops", "cloud", "ai", "security"]));
    expect(draft?.summary).toContain("Call closes 31 Dec 2026");
  });

  it("does not invent a date or keep an event outside Canada that is not virtual", () => {
    const undated = interpretHit({
      title: "Montreal product meetup: Call for speakers",
      url: "https://example.com/montreal-product",
      snippet: "Organized by Product Montreal. Speaking slots for product managers in Montreal.",
    });
    const lisbon = interpretHit({
      title: "Lisbon Web Summit: Call for Speakers",
      url: "https://example.com/lisbon",
      snippet: "Call for speakers in Lisbon, Portugal. Deadline 1 May 2027.",
    });

    expect(undated?.eventDate).toBeNull();
    expect(undated?.deadline).toBeNull();
    expect(undated?.location).toBe("Montreal");
    expect(lisbon).toBeNull();
  });

  it("keeps a virtual event with no Canadian city and uses the site host as organizer", () => {
    const draft = interpretHit({
      title: "Online podcast guests wanted",
      url: "https://podcasts.example.org/guests",
      snippet: "A virtual podcast is looking for software guests. Apply by March 2027.",
    });

    expect(draft).toMatchObject({
      type: "podcast",
      isVirtual: true,
      location: "Virtual",
      organizer: "podcasts.example.org",
      deadline: "2027-03",
      eventDate: null,
    });
  });
});
