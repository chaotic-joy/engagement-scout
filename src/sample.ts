import type { Seniority } from "./domain";

export interface SamplePerson {
  id: string;
  name: string;
  linkedinUrl: string;
  title: string;
  company: string;
  seniority: Seniority;
  topics: string[];
  location: string;
}

export interface SampleOpportunity {
  id: string;
  title: string;
  url: string;
  organizer: string;
  eventDate: string | null;
  deadline: string | null;
  location: string;
  isVirtual: boolean;
  type: "cfp" | "speaking" | "case_competition" | "hackathon";
  audience: "senior" | "junior";
  topics: string[];
  summary: string;
}

export const SAMPLE_PEOPLE: SamplePerson[] = [
  {
    id: "sample-avery-chen",
    name: "Sample: Avery Chen",
    linkedinUrl: "https://www.linkedin.com/in/sample-avery-chen",
    title: "Director, Product",
    company: "Simplii Financial",
    seniority: "senior",
    topics: ["product", "fintech", "cloud"],
    location: "Toronto",
  },
  {
    id: "sample-morgan-ellis",
    name: "Sample: Morgan Ellis",
    linkedinUrl: "https://www.linkedin.com/in/sample-morgan-ellis",
    title: "Chief Scientist",
    company: "Simplii Financial",
    seniority: "expert",
    topics: ["machine learning", "data engineering", "ai"],
    location: "Toronto",
  },
  {
    id: "sample-sam-okonkwo",
    name: "Sample: Sam Okonkwo",
    linkedinUrl: "https://www.linkedin.com/in/sample-sam-okonkwo",
    title: "Consulting Analyst",
    company: "Simplii Financial",
    seniority: "junior",
    topics: ["consulting", "finance", "case competitions"],
    location: "Toronto",
  },
  {
    id: "sample-riley-singh",
    name: "Sample: Riley Singh",
    linkedinUrl: "https://www.linkedin.com/in/sample-riley-singh",
    title: "Software Engineer",
    company: "Simplii Financial",
    seniority: "intermediate",
    topics: ["software", "hackathons", "climate"],
    location: "Canada",
  },
];

// Dates, organizers, and summaries below are taken from the public pages at the listed URLs.
// They are stored only when someone loads labelled sample data. Search never reads this list.
export const SAMPLE_OPPORTUNITIES: SampleOpportunity[] = [
  {
    id: "sample-devops-toronto",
    title: "DevOps Toronto 2026: Call for Speakers",
    url: "https://sessionize.com/devops-toronto-2026/",
    organizer: "DevOps Toronto",
    eventDate: null,
    deadline: "2026-12-31",
    location: "Toronto",
    isVirtual: false,
    type: "cfp",
    audience: "senior",
    topics: ["devops", "cloud", "ai", "security", "open source"],
    summary:
      "Sample record from Sessionize. DevOps Toronto is calling for 30-minute technical talks on open source, cloud-native, DevOps, platform engineering, GenAI, and security. The call closes 31 Dec 2026. The community meets in Toronto.",
  },
  {
    id: "sample-data-engineers",
    title: "Data Engineers in Toronto: Call for Speakers",
    url: "https://sessionize.com/data-engineers-in-toronto/",
    organizer: "Data Engineers in Toronto",
    eventDate: "2026-12-14",
    deadline: "2027-01-18",
    location: "Toronto",
    isVirtual: false,
    type: "speaking",
    audience: "senior",
    topics: ["data", "ai"],
    summary:
      "Sample record from Sessionize. Greater Toronto Area meetup for data engineers and AI engineers. Listed upcoming dates include 14 Dec 2026 and 11 Jan 2027. The speaker call closes 18 Jan 2027.",
  },
  {
    id: "sample-cncf-toronto",
    title: "CNCF Toronto 2026 Meetups: Call for Speakers",
    url: "https://sessionize.com/cncf-toronto/",
    organizer: "CNCF Toronto",
    eventDate: "2026-09-16",
    deadline: "2026-11-30",
    location: "Toronto",
    isVirtual: false,
    type: "cfp",
    audience: "senior",
    topics: ["cloud", "ai", "devops", "security"],
    summary:
      "Sample record from Sessionize. CNCF Toronto lists a meetup on 16 Sep 2026 at Index Exchange in Toronto and a call for speakers that closes 30 Nov 2026. Topics on the page include Kubernetes, AI/ML, observability, DevOps, and cloud-native security.",
  },
  {
    id: "sample-sauder-volunteer",
    title: "UBC Sauder: case judges, mentors, and alumni panels",
    url: "https://www.sauder.ubc.ca/support-sauder/volunteer-opportunities",
    organizer: "UBC Sauder",
    eventDate: "2026-12-02",
    deadline: null,
    location: "Canada",
    isVirtual: false,
    type: "case_competition",
    audience: "junior",
    topics: ["case competition"],
    summary:
      "Sample record from the UBC Sauder volunteer page. It currently lists judges for JDC West mock case competitions (Sep 2026–Jan 2027), CaseLab judges on 6 Feb 2027, CaseHack judges and mentors on 6–7 Feb 2027, plus alumni panelists for Out Conference on 2 Dec 2026 and the UBC Sales Association launch on 3 Dec 2026.",
  },
  {
    id: "sample-hack-canada",
    title: "Hack Canada 2027",
    url: "https://hackcanada.org/",
    organizer: "Hack Canada",
    eventDate: "2027-01-08",
    deadline: null,
    location: "Toronto",
    isVirtual: false,
    type: "hackathon",
    audience: "junior",
    topics: ["hackathon", "ai"],
    summary:
      "Sample record from hackcanada.org. In-person hackathon at Myhal Centre, University of Toronto, 8–10 Jan 2027. The page lists judge@hackcanada.org and describes projects in web, hardware, games, and ML.",
  },
];
