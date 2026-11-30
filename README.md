# Engagement Scout — for Simplii Financial

Engagement Scout is an internal tool for employees of Simplii Financial, the Canadian direct bank in Toronto and part of CIBC. It keeps a roster and finds **real public engagement opportunities** weighted toward fintech, banking and financial services, digital banking, design (UX, product, and service design), product management, engineering, data, marketing, and leadership. Senior and expert profiles lean toward speaking, CFPs, panels, podcasts, and keynotes. Junior and intermediate profiles lean toward case-competition judging, hackathon judging, mentoring, and career panels. The focus is Toronto, the rest of Canada, and virtual events, including women-in-finance and DEI panels and university career panels.

The site is a Cloudflare Worker. Static pages live in `public/`. The Worker serves `/api/*`. People, opportunities, matches, and refresh history are stored in D1. A Cron Trigger runs every day at 13:00 UTC. There are no user accounts. Put the hostname behind [Cloudflare Access](#cloudflare-access) so only your team can open it.

An opportunity is saved only when a search result has a real URL and reads like a current call (a CFP, judging ask, mentoring call, and so on). The title, organizer, date, and location are taken from that page’s title and snippet. If a date is not written there, the field stays empty.

## Local development

```bash
npm install
npx wrangler d1 migrations apply engagement-scout --local
cp .dev.vars.example .dev.vars
npx wrangler dev
```

`wrangler dev` serves the site at http://127.0.0.1:8787 and uses the local D1 database in `.wrangler/`. Leave the keys in `.dev.vars` blank to run without paid APIs. The banner states that enrichment and search are off, and people still keep whatever the CSV or the form provided.

```bash
npm test
npm run typecheck
npm run build
```

`npm run build` typechecks and bundles the Worker with `wrangler deploy --dry-run`. It does not deploy.

Load **labelled sample data** from Activity. Those rows are marked Sample. The people are fictional. The opportunities are copies of public pages (Sessionize calls, the UBC Sauder volunteer list, and Hack Canada) so the interface can be reviewed before a search key is set. A matching CSV is at [`public/sample-roster.csv`](public/sample-roster.csv).

## Roster

CSV columns:

| Column | Required | Notes |
| --- | --- | --- |
| `name` | yes | `full_name` is also accepted |
| LinkedIn URL | no | `linkedin_url`, `linkedin`, or `profile` |
| `title` | no | `job_title` is also accepted |
| `seniority` | no | `junior`, `intermediate`, `senior`, `expert`, or words such as Director, VP, Chief, Analyst |
| `topics` | no | Commas, semicolons, or pipes. A `skills` column is folded into topics |
| `location` | no | `city` is also accepted |
| `company` | no | Defaults to Simplii Financial when the cell is blank. An explicit value is kept |

Upload the file on the roster page, or `POST /api/people/import` with `{"csv":"..."}` or a `text/csv` body. Adding someone from the form uses the same company default.

If enrichment returns a current employer other than Simplii Financial or CIBC, the person stays on the roster and the row is flagged **Review employer**. CIBC is treated as the same employer because Simplii is part of CIBC.

## Privacy

Enrichment sends LinkedIn URLs to a paid provider (People Data Labs by default, or Apollo). Use it only with Simplii Financial’s approval, and only for employees. The same note is on every page of the app. The roster and the enrichment responses stay in this Worker’s D1 database. Do not put API keys in the repo.

## Enrichment

`ENRICHMENT_PROVIDER` chooses the provider. The default is `pdl`.

| Provider | Config value | What it is used for |
| --- | --- | --- |
| [People Data Labs](https://docs.peopledatalabs.com/docs/reference-person-enrichment-api) Person Enrichment | `pdl` | `GET /v5/person/enrich?profile=<linkedin url>`. A match returns current title, company, title levels, skills, interests, industry, and location. A 404 is not billed. |
| [Apollo](https://docs.apollo.io/reference/people-enrichment) People Enrichment | `apollo` | `POST /api/v1/people/match` with `linkedin_url`. Phone reveal is not requested, so a match stays on the demographic credit instead of the mobile-phone credit. |

Set the key as a Worker secret, not in the repo:

```bash
npx wrangler secret put ENRICHMENT_API_KEY
```

To switch to Apollo, set the var `ENRICHMENT_PROVIDER` to `apollo` in `wrangler.jsonc` and redeploy. Without `ENRICHMENT_API_KEY`, enrichment stays off and the interface says so.

### Pricing checked 30 Nov 2026

**People Data Labs** (default). Free plan: 100 person credits each month, base fields only, no card required to start. A successful person match costs one credit. Pro, billed monthly: about $0.28 per person credit at 350–2,500 credits ($98–$700), $0.265 at the next tier, and $0.25 above 5,000. Annual credits are cheaper (about $0.224–$0.20). Sources: [People Data Labs pricing](https://www.peopledatalabs.com/blog/post/understanding-pricing-at-pdl) and the [credits help page](https://support.peopledatalabs.com/hc/en-us/articles/25794271805211-Pricing-credits).

**Apollo** (alternate). The people match endpoint accepts a LinkedIn URL. One credit covers demographics or an email when data comes back; asking for a mobile number adds about eight credits. This app does not ask for a phone. API access is included with an Apollo seat. As of 30 Nov 2026, Free is $0 with about 75 credits a month, Basic is $49 per seat per month billed yearly ($65 month-to-month) with 2,500 credits, and Professional is $79 yearly ($99 month-to-month) with 4,000 credits. Sources: [Apollo API pricing](https://docs.apollo.io/docs/api-pricing) and [Apollo plan pricing](https://www.apollo.io/pricing).

People Data Labs is the default because a LinkedIn URL is a first-class lookup, misses are free, and the free tier is enough to try the roster. Apollo is there when a team already pays for it.

## Opportunity search

`SEARCH_PROVIDER` chooses the search API. The default is `tavily`. `brave` is the other implementation. Both sit behind the same `SearchProvider` interface. Hits are passed through `interpretHit`, which drops pages that are not opportunities or that are outside Canada and not virtual.

```bash
npx wrangler secret put SEARCH_API_KEY
```

The daily cron, and **Refresh opportunities** on the Activity page, run Toronto and Canada queries aimed at Simplii’s work: fintech and digital-banking CFPs, design and product conferences, engineering, data, and marketing events, leadership panels, women-in-finance and DEI panels, Rotman, Ivey, Schulich, Smith, Desautels, and JDC West case competitions, hackathon judging, university career panels, and mentoring, plus virtual events those queries surface. Up to two extra queries come from topics on the roster. That is at most 14 searches a day, about 420 a month.

### Pricing checked 30 Nov 2026

**Tavily** (default). Researcher plan: 1,000 API credits a month, no credit card. A basic search costs 1 credit, so the free plan covers the daily refresh. Pay as you go is $0.008 per credit. Paid monthly plans run from $30 for 4,000 credits to $500 for 100,000. Sources: [Tavily pricing](https://www.tavily.com/pricing) and [credits docs](https://docs.tavily.com/documentation/api-credits).

**Brave Search API** (alternate). About $5 per 1,000 requests. Each plan includes $5 of credit a month (about 1,000 searches) but Brave requires a card on the account. There is no separate free plan. Source: [comparison of free search tiers](https://exa.ai/blog/best-free-web-search-apis), checked against Brave’s published $5 / 1,000 request rate on 23 Nov 2026.

Tavily is the default because the free tier needs no card and a basic search returns a snippet long enough to read a deadline or a city without a second fetch.

Known sites in the query list include Sessionize and the Canadian business schools Rotman, Ivey, Schulich, Smith, and Desautels, plus JDC West. Those queries still only save rows that come back from the search API.

## Matching

Each person is scored against each opportunity:

- Senior and expert profiles prefer speaking, CFPs, panels, podcasts, and keynotes. Expert profiles get an extra bump for keynotes and panels.
- Junior and intermediate profiles prefer judging, hackathons, mentoring, career panels, and case competitions.
- Shared topics add points. Opportunities in fintech, banking, digital banking, design, product management, engineering, data, marketing, leadership, or women-in-finance get an extra bump.
- Toronto adds points for a Toronto person. A Canadian city adds a smaller amount. Virtual events add a little and are not penalized for city.
- A short reason is stored with the score. When the person is at Simplii Financial, the reason names their title. Weak mismatches are not shown.

On an opportunity or a person’s matches, mark a row **Saved**, **Applied**, or **Not relevant**. Choosing the active state again returns it to new. Saved, applied, and not relevant rows are kept when scores are recalculated.

## Digest

```bash
curl -sS \
  -H "Authorization: Bearer $DIGEST_TOKEN" \
  "https://scout.example.com/api/digest?since=2026-11-29T13:00:00.000Z"
```

The JSON lists each person who has a new match since `since`. A match is new when the opportunity was first seen then, or the match itself was created then. Rows marked not relevant are omitted. If `since` is missing, the window is the last 24 hours.

```bash
npx wrangler secret put DIGEST_TOKEN
```

The comparison hashes both values and uses `crypto.subtle.timingSafeEqual`. The endpoint answers 503 when the secret is unset and 401 when the bearer token is wrong. Access must let this path through (bypass or a service token). See below. The rest of the API assumes Access is in front of it and does not implement its own login.

## Deploy

1. Create the database and paste the id into `database_id` in `wrangler.jsonc`. The committed id is a local placeholder.

   ```bash
   npx wrangler d1 create engagement-scout
   ```

2. Apply migrations to the remote database.

   ```bash
   npx wrangler d1 migrations apply engagement-scout --remote
   ```

3. Set secrets (see the commands above). `wrangler.jsonc` lists `ENRICHMENT_API_KEY`, `SEARCH_API_KEY`, and `DIGEST_TOKEN` as required names so `wrangler types` knows them. Values stay out of the repo. An empty local value in `.dev.vars` turns that feature off.

4. Deploy.

   ```bash
   npx wrangler deploy
   ```

5. Attach a hostname you control. In the Workers dashboard, open the Worker, then **Settings > Domains & Routes > Add custom domain**. Or add this to `wrangler.jsonc` and deploy again:

   ```jsonc
   "routes": [{ "pattern": "scout.example.com", "custom_domain": true }]
   ```

   Turn off the public `workers.dev` route if you do not want a second hostname that bypasses Access. That toggle is under the Worker’s settings.

The cron is `0 13 * * *` (13:00 UTC, morning in Toronto). Logs and traces are enabled in `wrangler.jsonc`.

## Cloudflare Access

The application does not collect passwords. Protect the hostname with Cloudflare Zero Trust Access, then use one of the two digest exceptions.

1. In [Zero Trust](https://one.dash.cloudflare.com/), go to **Access > Applications > Add an application > Self-hosted**.
2. Set the application domain to the custom hostname from the deploy step (and the `workers.dev` hostname too, if you left it enabled).
3. Add an **Allow** policy. For a small team, the One-time PIN identity method is enough: people enter their email and a pin. You can also allow specific email addresses or an IdP group. There is nothing to sync back into this app.
4. Leave the policy on the whole hostname so `/` and `/api/*` both require Access.

Digest, pick one:

- **Bypass.** Add a second policy on the same application, action **Bypass**, include **Everyone**, and set the application path or a separate path policy to `/api/digest`. The Worker still requires `Authorization: Bearer <DIGEST_TOKEN>`.
- **Service token.** Create a service token under **Access > Service credentials**. Add an **Service Auth** policy for that token on `/api/digest`. The scheduled job sends `CF-Access-Client-Id`, `CF-Access-Client-Secret`, and the bearer token.

Confirm from outside the office network that the HTML shell redirects to Access, and that `GET /api/digest` with the bearer token (and the service token, if you chose that option) returns JSON.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/status` | Whether enrichment, search, and the digest token are configured |
| `GET` `POST` | `/api/people` | List or add a person |
| `POST` | `/api/people/import` | Import a CSV |
| `GET` `DELETE` | `/api/people/:id` | Profile and matches, or remove |
| `POST` | `/api/people/:id/enrich` | Enrich one LinkedIn URL |
| `GET` | `/api/opportunities` | All opportunities. Filters: `q`, `type`, `audience`, `place`, `virtual=1` |
| `PATCH` | `/api/matches` | `{ personId, opportunityId, status }` where status is `saved`, `applied`, `not_relevant`, or `new` |
| `POST` | `/api/refresh` | Run the same job as the cron |
| `GET` | `/api/runs` | Recent refresh runs |
| `POST` | `/api/sample` | Replace labelled sample rows and rank them |
| `GET` | `/api/digest?since=` | New matches. Bearer token required |

## Project layout

```
src/index.ts          Worker fetch and scheduled handlers
src/http.ts           API routes
src/csv.ts            CSV parsing
src/matching.ts       Fit score and reason
src/interpret.ts      Search hit → opportunity, or drop it
src/enrichment.ts     People Data Labs and Apollo
src/search.ts         Tavily and Brave Search
public/               Roster, opportunities, and activity UI
migrations/           D1 schema
```
