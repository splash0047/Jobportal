# Career feeds and deployment

The board combines jobs posted by WorkFlow recruiters with India openings from [57 employer boards and one multi-employer portal](../backend/careers/boards.json). The importer uses their public posting APIs. There is no scraped login session, startup seed or fallback catalog.

| Provider | Live input | Destination |
| --- | --- | --- |
| Greenhouse | [DoorDash India](https://boards-api.greenhouse.io/v1/boards/doordashindia/jobs?content=true) and [NICE](https://boards-api.greenhouse.io/v1/boards/nice/jobs?content=true) | Job-specific Greenhouse form on the corresponding regional host |
| Lever | [Zeta](https://api.lever.co/v0/postings/zeta?mode=json) | The posting's application form |
| Ashby | [OpenGov](https://api.ashbyhq.com/posting-api/job-board/opengov) | Listed jobs with an Ashby application form |
| Amazon Jobs | [India intern search](https://www.amazon.jobs/en/search.json?base_query=intern&country=IND&result_limit=100) | Amazon job page with the posting ID and an Apply now action |
| Unstop India | [Public opportunities](https://unstop.com/jobs) with open, free registration and Indian locations | Specific Unstop job or internship page with the employer and posting ID |
| Jooble | Optional India search with an operator-provided key | Jooble listing, labeled separately from employer forms |

Only use sources and excerpts you have permission to display. Review each provider's terms and attribution requirements before public distribution. These boards cover a subset of India roles. The location rule uses a country code when available, otherwise India or recognized city names. It can miss jobs with unusual or unspecified locations. A role's presence in a feed does not guarantee the employer will continue accepting applications.

## India early-career searches

- The default registry includes `instawork`, `amazon-india` and `india-students`. Deployments with an explicit `CAREER_BOARDS` allowlist need those slugs to include the new sources. Sample searches are freshers (`/find-jobs?level=fresher`), internships (`/find-jobs?level=intern`), 2027 graduates (`/find-jobs?batch=2027`), hiring drives (`/find-jobs?drive=drive`) and off-campus (`/find-jobs?drive=offcampus`).
- The Amazon search takes up to 100 results. Unstop searches the first page of eight job and internship queries for freshers, software roles, trainees, graduation years and drives. The importer combines overlapping results by posting ID, checks the registration start and the earlier closing date, and skips listings without an Indian city or a Pan India title. A provider may change these public endpoints or limit traffic. A failed page marks the sync partial. Neither search source retires jobs by omission.
- Instawork and Unstop are limited to roles with experience, internship, student programme, drive or batch evidence. A calendar year in an event title or deadline alone does not establish graduation eligibility. General drives can target experienced applicants. Candidates should confirm full eligibility and any sign-in requirements on the destination page.
- A followed search counts discoveries since the last read. Reopened searches use the reopening date. Marking results read sends the returned `through` timestamp, so later results stay unread. In public previews, read tracking uses the observed posting IDs in the same browser.

## Run with Docker Compose

From the repository root, use a persistent secret from a secret manager in a real deployment. For a local trial run the following.

```sh
export JWT_SECRET="$(openssl rand -hex 32)"
docker compose up --build --wait
curl -fsS http://localhost:5000/ready
curl -fsS http://localhost:5000/health/feeds
```

Open [the job board](http://localhost:5000/find-jobs) or [Pune jobs](http://localhost:5000/find-jobs?location=Pune). The API serves the built React app at the same origin. The first refresh starts after MongoDB is connected. Use `docker compose logs -f app` to see board counts. MongoDB has a persistent volume and no host port. This single-host configuration is for local evaluation. Use authenticated, backed-up MongoDB and HTTPS for an internet-facing service. Set CLIENT_ORIGIN to the exact web origin with no trailing slash. Configure TRUST_PROXY_HOPS only behind a known fixed proxy chain. Rate limits and connected socket rooms are per API process.

**File handling**. Compose and the sample environment set RESUME_UPLOADS=off. This disables private file endpoints and internal application submissions. Recruiter accounts, posting, discovery, saves and external applications still work. To enable internal submissions, supply Cloudinary credentials, provide regularly updated ClamAV definitions in the signatures volume and set RESUME_UPLOADS=on. The app reads the volume at /var/lib/clamav. A missing or failed scan rejects the upload. Run the optional parser with a separate strong AI_SERVICE_TOKEN and `docker compose --profile parser up --build --wait`. No public parser port is needed. Validate scanning, signed delivery, backups and secret rotation before accepting real résumés.

## Import and maintenance

- The API runs a scheduler by default. It checks for due work every five minutes. CAREER_SYNC_MINUTES defaults to 60 and is bounded to 30–360. Use CAREER_SYNC=off to schedule separately. Run `npm run sync:jobs` from backend for a one-off import using the configured MongoDB. It respects active leases and Jooble's configured interval.
- CAREER_BOARDS optionally limits the configured boards by comma-separated slug, such as `nice,opengov`. To add an employer, edit the reviewed allowlist in backend/careers/boards.json, verify the feed and URL pattern, then run the live tests. A browser cannot select an upstream URL.
- JOOBLE_IN_KEY enables a separate search on the server. JOOBLE_LOCATION defaults to Pune and JOOBLE_KEYWORDS defaults to software engineer. Only the first page is requested. Validate your India account, quota, links and redistribution terms before enabling it. Never expose this key in Vite variables or log outbound URLs.
- Each company has an independent MongoDB lease. A unique provider, board and posting ID keeps imports idempotent and preserves bookmarks. Similar roles at different sources are not merged by title. Missing postings close after two complete snapshots. Failed and incomplete responses never close jobs by omission. An expired deadline or 24 hours without confirmation hides a listing from discovery. A returning job reuses its original ID.
- Jobs display an excerpt as text. A skill mention is not a hiring requirement. The system never invents salaries, dates or seniority. The date filter excludes rows with no published date. External Apply opens the provider's URL. WorkFlow neither transfers applicant details nor infers a successful submission.
- Monitor /health for process liveness and /ready for database access. Alert on /api/health/feeds returning 503, missing successful refreshes or unexpected drops in board counts. Check the structured career_sync logs. Failed public requests retry after 15 minutes. Slow and unsuccessful HTTP responses include a request ID for troubleshooting.

## Verification

Run `npm test` and `npm run test:browser` from backend with TEST_MONGO_URI pointing to a disposable MongoDB and the default frontend build installed. These tests use isolated test records. For a running installation, set CHROME_BIN to Chrome or Chromium and run the following from backend.

```sh
LIVE_SITE=http://localhost:5000 npm run test:live
LIVE_BOARDS=instawork,amazon-india,india-students LIVE_SITE=http://localhost:5000 npm run test:live
```

The live test reads the database-backed API, checks unique jobs, paging, Pune filtering and mobile layout, then opens one application page per selected public board without typing or submitting. It depends on live network access and assumes each selected board has an opening. CI runs deterministic tests and container startup checks without calling employers.

## Netlify deploy preview

Pull requests use VITE_PUBLIC_BOARD=true. The read-only function at /.netlify/functions/careers fetches the same public feeds with a five-minute cache. The Netlify build populates netlify/preload.json from the APIs in the disposable build checkout. Keep the empty object in Git. Failed boards may reuse listings checked in the last hour, with a visible delay notice. Successful empty feeds replace old listings immediately. The function returns HTTP 503 when all feeds fail without recent data. The preview has no accounts, Jooble or submission workflow. Alerts and manual tracking use local storage on the preview origin and disappear when browser data is cleared. Preview IDs are scoped to this mode. Run the live check with PUBLIC_BOARD=true and LIVE_SITE set to the preview origin. Production Netlify builds still need a functioning API at VITE_API_URL unless explicitly configured as a public-only board.
