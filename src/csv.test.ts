import { describe, expect, it } from "vitest";
import { parseCsv } from "./csv";

const HEADER = "name,linkedin_url,title,seniority,topics,location";

describe("parseCsv", () => {
  it("reads a roster and normalizes LinkedIn URLs, seniority, and topics", () => {
    const csv = [
      HEADER,
      "Avery Chen,linkedin.com/in/avery-chen,Director of Product,sr,cloud; fintech,Toronto",
      "Sam Okonkwo,https://www.linkedin.com/in/sam-okonkwo/,Analyst,jr,consulting|finance,Toronto",
    ].join("\n");

    const result = parseCsv(csv);

    expect(result.errors).toEqual([]);
    expect(result.people).toEqual([
      {
        name: "Avery Chen",
        linkedinUrl: "https://www.linkedin.com/in/avery-chen",
        title: "Director of Product",
        company: "Simplii Financial",
        seniority: "senior",
        topics: ["cloud", "fintech"],
        location: "Toronto",
      },
      {
        name: "Sam Okonkwo",
        linkedinUrl: "https://www.linkedin.com/in/sam-okonkwo",
        title: "Analyst",
        company: "Simplii Financial",
        seniority: "junior",
        topics: ["consulting", "finance"],
        location: "Toronto",
      },
    ]);
  });

  it("accepts alternate headers, quoted commas, a company column, and a BOM", () => {
    const csv = `\uFEFFFull Name,LinkedIn URL,Job Title,Company,Level,Skills,City
"Chen, Avery","https://www.linkedin.com/in/avery-chen","Director, Product",Northwind,expert,"cloud, product",Toronto
`;

    const result = parseCsv(csv);

    expect(result.errors).toEqual([]);
    expect(result.people[0]).toMatchObject({
      name: "Chen, Avery",
      linkedinUrl: "https://www.linkedin.com/in/avery-chen",
      title: "Director, Product",
      company: "Northwind",
      seniority: "expert",
      topics: ["cloud", "product"],
      location: "Toronto",
    });
  });

  it("keeps optional fields empty and reports a missing name without dropping later rows", () => {
    const csv = [
      "name,linkedin,title,seniority,topics,location",
      ",https://www.linkedin.com/in/missing,Intern,junior,design,Ottawa",
      "Riley Singh,,,intermediate,,",
      "",
    ].join("\r\n");

    const result = parseCsv(csv);

    expect(result.errors).toEqual([{ row: 2, message: "Name is required" }]);
    expect(result.people).toEqual([
      {
        name: "Riley Singh",
        linkedinUrl: null,
        title: null,
        company: "Simplii Financial",
        seniority: "intermediate",
        topics: [],
        location: null,
      },
    ]);
  });

  it("maps chief and senior analyst, and leaves a blank level unknown", () => {
    const csv = [
      HEADER,
      "Morgan Ellis,https://www.linkedin.com/in/morgan-ellis,Chief Scientist,chief,ai,Toronto",
      "Priya Shah,https://www.linkedin.com/in/priya-shah,Senior Analyst,Senior Analyst,finance,Canada",
      "Casey Ng,https://www.linkedin.com/in/casey-ng,Specialist,,climate,Vancouver",
    ].join("\n");

    const result = parseCsv(csv);

    expect(result.people.map((person) => person.seniority)).toEqual(["expert", "senior", "unknown"]);
  });

  it("rejects a file without a name column", () => {
    expect(parseCsv("title,location\nDirector,Toronto").errors[0]).toEqual({
      row: 1,
      message: "CSV needs a name column",
    });
  });

  it("drops a LinkedIn cell that is not a profile URL and still keeps the person", () => {
    const result = parseCsv(`${HEADER}\nAvery Chen,not-a-profile,Director,senior,cloud,Toronto`);

    expect(result.people[0].linkedinUrl).toBeNull();
    expect(result.errors[0]?.row).toBe(2);
  });
});
