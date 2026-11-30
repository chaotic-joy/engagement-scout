const app = document.querySelector("#app");

const state = {
  path: window.location.pathname,
  status: null,
  people: [],
  person: null,
  matches: [],
  opportunities: [],
  runs: [],
  error: "",
  notice: "",
  filters: { q: "", type: "", audience: "", place: "", virtual: false },
};

const TYPE_LABELS = {
  speaking: "Speaking",
  cfp: "Call for speakers",
  panel: "Panel",
  podcast: "Podcast",
  keynote: "Keynote",
  judging: "Judging",
  hackathon: "Hackathon judging",
  mentoring: "Mentoring",
  career_panel: "Career panel",
  case_competition: "Case competition",
};

const STATUS_LABELS = { saved: "Saved", applied: "Applied", not_relevant: "Not relevant" };

function compass() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", "22");
  svg.setAttribute("height", "22");
  svg.setAttribute("viewBox", "0 0 32 32");
  const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
  path.setAttribute("fill", "currentColor");
  path.setAttribute("d", "M16 3l2.4 9.2L28 16l-9.6 3.8L16 29l-2.4-9.2L4 16l9.6-3.8z");
  svg.append(path);
  return svg;
}

function h(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "class") node.className = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else node.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children.flat()) {
    if (child == null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

async function api(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body) headers["content-type"] = "application/json";
  const response = await fetch(path, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}

function navigate(path) {
  if (window.location.pathname !== path) window.history.pushState({}, "", path);
  state.path = path;
  state.error = "";
  load().catch(showError);
}

window.addEventListener("popstate", () => {
  state.path = window.location.pathname;
  load().catch(showError);
});

document.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link || link.origin !== window.location.origin || link.hasAttribute("download") || link.target === "_blank") return;
  event.preventDefault();
  navigate(link.pathname);
});

function showError(error) {
  state.error = error instanceof Error ? error.message : String(error);
  draw();
}

async function load() {
  state.status = await api("/api/status");
  const path = state.path;
  if (path.startsWith("/people/")) {
    const detail = await api(`/api/people/${encodeURIComponent(path.slice("/people/".length))}`);
    state.person = detail.person;
    state.matches = detail.matches;
  } else if (path.startsWith("/opportunities")) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(state.filters)) {
      if (value) params.set(key, value === true ? "1" : value);
    }
    state.opportunities = (await api(`/api/opportunities?${params.toString()}`)).opportunities;
  } else if (path.startsWith("/activity")) {
    state.runs = (await api("/api/runs")).runs;
    state.people = (await api("/api/people")).people;
  } else {
    state.people = (await api("/api/people")).people;
  }
  draw();
}

function draw() {
  const path = state.path;
  const page = path.startsWith("/people/")
    ? personPage()
    : path.startsWith("/opportunities")
      ? opportunitiesPage()
      : path.startsWith("/activity")
        ? activityPage()
        : rosterPage();
  app.replaceChildren(shell(page));
}

function shell(page) {
  const status = state.status;
  const banners = [];
  if (status && !status.enrichment.enabled) {
    banners.push(
      h(
        "p",
        { class: "banner" },
        h("strong", {}, "Enrichment is off. "),
        "People keep the title, seniority, topics, and location from the CSV or the form.",
      ),
    );
  }
  if (status && !status.search.enabled) {
    banners.push(
      h(
        "p",
        { class: "banner" },
        h("strong", {}, "Search is off. "),
        "Refresh still ranks opportunities already saved.",
      ),
    );
  }
  return h(
    "div",
    { class: "shell" },
    h(
      "header",
      { class: "topbar" },
      h(
        "a",
        { class: "brand", href: "/" },
        h("span", { class: "mark", "aria-hidden": "true" }, compass()),
        h("span", {}, h("h1", {}, "Engagement Scout"), h("p", {}, "for Simplii Financial")),
      ),
      h(
        "nav",
        { class: "nav", "aria-label": "Primary" },
        navLink("/", "Roster"),
        navLink("/opportunities", "Opportunities"),
        navLink("/activity", "Activity"),
      ),
    ),
    ...banners,
    h("main", { id: "main" }, state.error ? h("p", { class: "error", role: "alert" }, state.error) : null, state.notice ? h("p", { class: "notice" }, state.notice) : null, page),
    h(
      "footer",
      { class: "privacy" },
      "Enrichment sends LinkedIn URLs to a paid provider. Use it only with Simplii Financial’s approval, and only for employees.",
    ),
  );
}

function navLink(href, label) {
  const current = href === "/" ? state.path === "/" : state.path.startsWith(href);
  return h("a", { href, ...(current ? { "aria-current": "page" } : {}) }, label);
}

function rosterPage() {
  return h(
    "section",
    {},
    h(
      "div",
      { class: "page-head" },
      h("div", {}, h("h2", {}, "Roster"), h("p", { class: "lede" }, "Add Simplii Financial colleagues one at a time or with a CSV. A blank company is saved as Simplii Financial. Without an enrichment key, Scout keeps the title, seniority, topics, and location you entered.")),
      h("a", { class: "button", href: "/activity" }, "Find opportunities"),
    ),
    h(
      "div",
      { class: "split" },
      h(
        "div",
        { class: "stack" },
        state.people.length
          ? state.people.map(personCard)
          : h(
              "div",
              { class: "card empty" },
              h("h3", {}, "No people yet"),
              h("p", {}, "Upload the labelled sample roster, or add someone whose public talks and judging you want to track."),
              h("div", { class: "actions" }, h("button", { class: "secondary", type: "button", onclick: loadSample }, "Load labelled sample data")),
            ),
      ),
      h(
        "aside",
        { class: "stack" },
        h(
          "form",
          { class: "card form", onsubmit: addPerson },
          h("h3", {}, "Add a person"),
          field("Name", "text", "name", { required: true }),
          field("LinkedIn URL", "url", "linkedinUrl", { placeholder: "https://www.linkedin.com/in/…" }),
          field("Title", "text", "title"),
          field("Company", "text", "company", { value: "Simplii Financial" }),
          h(
            "label",
            {},
            "Seniority",
            h(
              "select",
              { name: "seniority" },
              ...["unknown", "junior", "intermediate", "senior", "expert"].map((value) => h("option", { value }, labelize(value))),
            ),
          ),
          field("Topics", "text", "topics", { placeholder: "cloud, fintech" }),
          field("Location", "text", "location", { placeholder: "Toronto" }),
          h("button", { class: "primary", type: "submit" }, "Save person"),
        ),
        h(
          "form",
          { class: "card file", onsubmit: uploadCsv },
          h("h3", {}, "Upload CSV"),
          h("p", { class: "quiet" }, "Columns: name, LinkedIn URL, and optional title, seniority, topics, and location."),
          h("input", { type: "file", name: "file", accept: ".csv,text/csv", required: true }),
          h("a", { href: "/sample-roster.csv", download: "sample-roster.csv" }, "Download labelled sample CSV"),
          h("button", { class: "primary", type: "submit" }, "Import CSV"),
        ),
      ),
    ),
  );
}

function personCard(person) {
  return h(
    "article",
    { class: "card person-card" },
    h(
      "div",
      { class: "row" },
      h(
        "div",
        {},
        h("p", { class: "eyebrow" }, [person.isSample ? "Sample" : null, labelize(person.seniority)].filter(Boolean).join(" · ")),
        h("h3", {}, person.name),
        h("p", { class: "meta" }, [person.title, person.company, person.location].filter(Boolean).join(" · ") || "No title or location yet"),
      ),
      h("a", { class: "button", href: `/people/${encodeURIComponent(person.id)}` }, "View matches"),
    ),
    person.topics.length ? h("ul", { class: "chips" }, ...person.topics.map((topic) => h("li", {}, topic))) : null,
    employerFlag(person),
    h(
      "div",
      { class: "actions" },
      person.isSample
        ? null
        : h("button", { class: "ghost", type: "button", onclick: () => enrich(person.id) }, "Enrich profile"),
      h("button", { class: "ghost", type: "button", onclick: () => remove(person.id, person.name) }, "Remove"),
    ),
  );
}

function personPage() {
  const person = state.person;
  if (!person) return h("p", {}, "That person is not on the roster.");
  return h(
    "section",
    { class: "stack" },
    h("a", { href: "/" }, "Back to roster"),
    h(
      "div",
      { class: "card" },
      h("p", { class: "eyebrow" }, person.isSample ? "Sample profile" : "Profile"),
      h("h2", {}, person.name),
      h("p", { class: "meta" }, [person.title, person.company, person.location, labelize(person.seniority)].filter(Boolean).join(" · ")),
      person.linkedinUrl ? h("p", {}, h("a", { href: person.linkedinUrl, target: "_blank", rel: "noreferrer" }, "LinkedIn profile")) : null,
      h("ul", { class: "chips" }, ...[...person.topics, ...person.skills].map((topic) => h("li", {}, topic))),
      employerFlag(person),
    ),
    h("h3", { class: "serif" }, "Ranked matches"),
    state.matches.length
      ? state.matches.map((match) => opportunityCard(match.opportunity, [matchView(person, match)]))
      : h("div", { class: "card empty" }, "No matching public opportunities yet. Refresh search from Activity, or load the labelled sample set."),
  );
}

function opportunitiesPage() {
  return h(
    "section",
    {},
    h(
      "div",
      { class: "page-head" },
      h("div", {}, h("h2", {}, "Opportunities"), h("p", { class: "lede" }, "Every card has a real source URL. Sample rows are labelled and come from public pages, not from a live search.")),
    ),
    h(
      "form",
      { class: "filters card", onsubmit: applyFilters },
      field("Search", "search", "q", { value: state.filters.q }),
      selectField("Type", "type", [["", "Any type"], ...Object.entries(TYPE_LABELS)], state.filters.type),
      selectField("Audience", "audience", [["", "Anyone"], ["senior", "Senior and expert"], ["junior", "Junior and intermediate"]], state.filters.audience),
      selectField("Place", "place", [["", "Any place"], ["toronto", "Toronto"], ["canada", "Canada"], ["virtual", "Virtual"]], state.filters.place),
      h("label", { class: "check" }, h("input", { type: "checkbox", name: "virtual", ...(state.filters.virtual ? { checked: true } : {}) }), "Virtual only"),
      h("button", { class: "primary", type: "submit" }, "Filter"),
    ),
    h(
      "div",
      { class: "stack" },
      state.opportunities.length
        ? state.opportunities.map((opportunity) => opportunityCard(opportunity, opportunity.matches))
        : h("div", { class: "card empty" }, "Nothing matches these filters. Load labelled sample data from Activity if the roster is still empty."),
    ),
  );
}

function activityPage() {
  const status = state.status;
  const last = status?.lastRefresh;
  return h(
    "section",
    { class: "stack" },
    h("div", { class: "page-head" }, h("div", {}, h("h2", {}, "Activity"), h("p", { class: "lede" }, "A daily cron at 13:00 UTC refreshes opportunities and records what is new. The digest endpoint lists those new matches for an external mailer."))),
    h(
      "div",
      { class: "tiles" },
      tile("Enrichment", status?.enrichment.enabled ? status.enrichment.providerName : "Off"),
      tile("Search", status?.search.enabled ? status.search.providerName : "Off"),
      tile("Digest token", status?.digest.configured ? "Ready" : "Not set"),
    ),
    h(
      "div",
      { class: "card stack" },
      h("h3", {}, "Refresh and sample data"),
      h("p", { class: "quiet" }, last ? `Last run ${formatWhen(last.startedAt)} · ${last.status} · ${last.newCount} new` : "No refresh has run yet."),
      h(
        "div",
        { class: "actions" },
        h("button", { class: "primary", type: "button", onclick: refresh }, "Refresh opportunities"),
        h("button", { class: "secondary", type: "button", onclick: loadSample }, "Load labelled sample data"),
      ),
    ),
    h(
      "div",
      { class: "card stack" },
      h("h3", {}, "Digest"),
      h("p", {}, "GET /api/digest?since=2026-11-29T13:00:00.000Z"),
      h("p", { class: "quiet" }, "Send Authorization: Bearer and the DIGEST_TOKEN secret. Cloudflare Access should bypass this path or allow a service token. The Worker still checks the bearer token. Omit since to get the last 24 hours. People marked not relevant are left out."),
    ),
    h(
      "div",
      { class: "card" },
      h("h3", {}, "Recent runs"),
      state.runs.length
        ? h(
            "table",
            {},
            h("thead", {}, h("tr", {}, ...["When", "Trigger", "Status", "New", "Updated"].map((label) => h("th", {}, label)))),
            h(
              "tbody",
              {},
              ...state.runs.map((run) =>
                h("tr", {}, h("td", {}, formatWhen(run.startedAt)), h("td", {}, run.trigger), h("td", {}, run.error || run.status), h("td", {}, String(run.newCount)), h("td", {}, String(run.updatedCount))),
              ),
            ),
          )
        : h("p", { class: "empty" }, "Runs will show up here after the first refresh."),
    ),
  );
}

function opportunityCard(opportunity, matches) {
  return h(
    "article",
    { class: "card opp-card" },
    h(
      "div",
      { class: "kicker" },
      h("span", { class: "pill" }, TYPE_LABELS[opportunity.type] || opportunity.type),
      opportunity.isSample ? h("span", { class: "pill sample" }, "Sample") : null,
      h("span", { class: "pill" }, opportunity.isVirtual ? "Virtual" : opportunity.location || "Location not listed"),
      opportunity.deadline ? h("span", {}, `Deadline ${formatDate(opportunity.deadline)}`) : null,
      opportunity.eventDate ? h("span", {}, `Date ${formatDate(opportunity.eventDate)}`) : null,
    ),
    h("h3", {}, h("a", { href: opportunity.url, target: "_blank", rel: "noreferrer" }, opportunity.title)),
    h("p", { class: "meta" }, opportunity.organizer),
    h("p", {}, opportunity.summary),
    h("p", { class: "source" }, `Source · ${opportunity.url}`),
    matches.length
      ? matches.map((match) =>
          h(
            "div",
            { class: match.status === "not_relevant" ? "match muted" : "match" },
            h(
              "div",
              {},
              h("strong", {}, match.personName || state.person?.name || "Match"),
              h("span", { class: "score" }, ` ${match.score}`),
              h("div", { class: "score-track", "aria-hidden": "true" }, h("span", { style: `width:${match.score}%` })),
              h("p", { class: "reason" }, match.reason),
            ),
            statusButtons(match.personId || state.person?.id, opportunity.id, match.status),
          ),
        )
      : h("p", { class: "quiet" }, "No one on the roster clears the fit bar for this one."),
  );
}

function matchView(person, match) {
  return { ...match, personId: person.id, personName: person.name, opportunityId: match.opportunity.id };
}

function statusButtons(personId, opportunityId, status) {
  return h(
    "div",
    { class: "status-actions" },
    ...Object.entries(STATUS_LABELS).map(([value, label]) =>
      h(
        "button",
        {
          type: "button",
          class: status === value ? `status on ${value}` : "status",
          "aria-pressed": status === value ? "true" : "false",
          onclick: () => setStatus(personId, opportunityId, status === value ? "new" : value),
        },
        label,
      ),
    ),
  );
}

function field(label, type, name, attrs = {}) {
  return h("label", {}, label, h("input", { type, name, ...attrs }));
}

function selectField(label, name, options, current) {
  return h(
    "label",
    {},
    label,
    h(
      "select",
      { name },
      ...options.map(([value, text]) => h("option", { value, ...(value === current ? { selected: true } : {}) }, text)),
    ),
  );
}

function tile(label, value) {
  return h("article", { class: "card tile" }, h("p", { class: "eyebrow" }, label), h("strong", {}, value));
}

function employerFlag(person) {
  if (person.employerReview) {
    return h("p", { class: "flag" }, person.enrichmentNote || "Review employer. Enrichment shows a current employer other than Simplii Financial.");
  }
  return h("p", { class: "quiet" }, enrichmentLine(person));
}

function enrichmentLine(person) {
  if (person.enrichmentStatus === "sample") return "Sample record. Enrichment was not called.";
  if (person.enrichmentStatus === "enriched") return person.enrichmentNote || "Enriched.";
  if (person.enrichmentStatus === "off") return "Enrichment is off. These details came from the CSV or the form.";
  return person.enrichmentNote || "Not enriched.";
}

function labelize(value) {
  if (!value || value === "unknown") return "Seniority not set";
  return value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function formatDate(value) {
  if (/^\d{4}-\d{2}$/.test(value)) {
    const date = new Date(`${value}-01T00:00:00Z`);
    return date.toLocaleDateString("en-CA", { month: "short", year: "numeric", timeZone: "UTC" });
  }
  const date = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-CA", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

function formatWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });
}

async function addPerson(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  try {
    await api("/api/people", { method: "POST", body: JSON.stringify(data) });
    state.notice = `Saved ${data.name}.`;
    event.currentTarget.reset();
    await load();
  } catch (error) {
    showError(error);
  }
}

async function uploadCsv(event) {
  event.preventDefault();
  const file = new FormData(event.currentTarget).get("file");
  if (!(file instanceof File)) return;
  try {
    const result = await api("/api/people/import", { method: "POST", body: JSON.stringify({ csv: await file.text() }) });
    const problems = result.errors?.length ? ` ${result.errors.length} row${result.errors.length === 1 ? "" : "s"} need a look.` : "";
    state.notice = `Imported ${result.people.length} ${result.people.length === 1 ? "person" : "people"}.${problems}`;
    await load();
  } catch (error) {
    showError(error);
  }
}

async function enrich(id) {
  try {
    const result = await api(`/api/people/${encodeURIComponent(id)}/enrich`, { method: "POST" });
    state.notice = result.person.enrichmentNote || "Enrichment finished.";
    await load();
  } catch (error) {
    showError(error);
  }
}

async function remove(id, name) {
  if (!window.confirm(`Remove ${name} from the roster?`)) return;
  try {
    await api(`/api/people/${encodeURIComponent(id)}`, { method: "DELETE" });
    state.notice = `Removed ${name}.`;
    await load();
  } catch (error) {
    showError(error);
  }
}

async function setStatus(personId, opportunityId, status) {
  try {
    await api("/api/matches", { method: "PATCH", body: JSON.stringify({ personId, opportunityId, status }) });
    await load();
  } catch (error) {
    showError(error);
  }
}

async function refresh() {
  state.notice = "Refreshing opportunities…";
  draw();
  try {
    const result = await api("/api/refresh", { method: "POST" });
    state.notice = result.skipped
      ? result.error
      : `Refresh finished. ${result.newCount} new, ${result.updatedCount} updated.${result.error ? ` ${result.error}` : ""}`;
    await load();
  } catch (error) {
    showError(error);
  }
}

async function loadSample() {
  state.notice = "Loading labelled sample data…";
  draw();
  try {
    await api("/api/sample", { method: "POST" });
    state.notice = "Loaded labelled sample people and public sample opportunities.";
    navigate("/opportunities");
  } catch (error) {
    showError(error);
  }
}

function applyFilters(event) {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.currentTarget));
  state.filters = {
    q: String(data.q || ""),
    type: String(data.type || ""),
    audience: String(data.audience || ""),
    place: String(data.place || ""),
    virtual: data.virtual === "on",
  };
  load().catch(showError);
}

load().catch(showError);
