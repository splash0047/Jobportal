# API reference

Base URL: `http://localhost:5000/api`. Send `Authorization: Bearer <JWT>` on protected routes. Errors are JSON objects with a `message` string. The API and schema files are the authoritative source for field definitions.

| Method | Path | Access | Notes |
| --- | --- | --- | --- |
| POST | `/auth/register` | Public | `name`, `email`, `password` (8+ characters, up to 72 bytes), `role` (`candidate` or `recruiter`); rate limited |
| POST | `/auth/login` | Public | `email`, `password`; returns `_id`, `name`, `email`, `role`, `token`; rate limited |
| GET | `/auth/me` | JWT | Returns current user without password |
| PATCH | `/auth/me` | JWT | Candidate `bio` and/or `skills` (up to 60 strings), or recruiter `name`, `website`, `description`, `location` |
| GET | `/jobs` | Public | Open listings. Pass `limit` for a cursor page. See below. |
| GET | `/jobs/:id` | Public | One job |
| GET | `/jobs/recommended` | Candidate | Top 20 positive matches among the newest 250 open WorkFlow jobs |
| GET | `/jobs/myjobs` | Recruiter | Own listings with applicantCount, pendingCount and closedAt |
| GET | `/jobs/stats` | Recruiter | Live counts of jobs, applicants and shortlisted applicants |
| GET | `/jobs/saved` | Candidate | Saved job list |
| PUT/DELETE | `/jobs/:id/save` | Candidate | Save/remove a job |
| POST | `/jobs` | Recruiter | `title`, `description`, `location`, nonempty `skillsRequired`; optional `salary`, `type` |
| PATCH | `/jobs/:id` | Job owner | `status` is `open` or `closed`. Closed listings remain accessible by link. |
| DELETE | `/jobs/:id` | Job owner | Compatibility alias for closing intake |
| POST | `/auth/logout` | Authenticated | Revoke all account sessions and clear the cookie |
| POST | `/applications` | Candidate | `jobId`; copies the candidate's private resume asset; duplicate `(jobId, candidateId)` rejected |
| GET | `/applications/my` | Candidate | Applications and recruiter name |
| GET | `/applications/job/:jobId` | Job owner | Candidate details for this recruiter's job |
| PUT | `/applications/:id/status` | Application's recruiter | `status`: `Applied`, `Shortlisted`, `Rejected`. Optional `previousStatus` detects stale decisions (409). |
| GET | `/chat/:userId` | Applicant or recruiter | Conversation history, requires shared application |
| PUT | `/chat/read/:userId` | Applicant or recruiter | Marks messages as read |
| POST | `/resume/upload` | Candidate | Multipart `resume` PDF up to 5 MB; returns `hasResume`, `profile`, `parsingAvailable`; production requires ClamAV scan |
| GET | `/resume/mine` | Candidate | Short-lived signed PDF link in `{url, expiresAt}` |
| GET | `/resume/applications/:id` | Application's recruiter | Short-lived signed PDF link in `{url, expiresAt}` |

`GET /health` and `GET /ready` are served at the Express root (outside `/api`); readiness requires MongoDB. The upload scans the PDF when configured, stores it as an authenticated Cloudinary asset, then attempts parsing. When parsing fails, `fileParams` is `null` and `parsingAvailable` is `false`. The API does not return permanent resume URLs. Legacy public resumes require reupload; signed links expire after five minutes.

`GET /health/feeds` exposes public board statuses and counts. A degraded sync returns 503 independently of database readiness.

External jobs include `external.company`, `provider`, `postingId`, `applyUrl`, `topics`, `checkedAt`, `publishedAt` and `expiresAt` inside the external object. A closed detail remains readable. POST /applications returns 409 for external jobs. With RESUME_UPLOADS=off, resume routes and internal application submission return 503.

## Web sessions and search

Send `X-Session-Mode: cookie` with credentials on browser requests, including registration and login. The API sets an HttpOnly SameSite=Lax cookie (Secure in production) and omits the JWT from the JSON body. Cookie writes require an approved Origin. Default API clients receive a bearer token. Both expire after eight hours.

`GET /jobs?limit=12&q=react&location=Pune&type=Full-time,Contract&days=7&paid=1` returns `{items,total,next,providers,unavailable,refreshing}`. Send the returned cursor as `after` with identical filters. Reset it when filters change. Limits are 1–50. Sort by `newest` (default) or `oldest`. The optional `q` searches title, company name and required skills. `skill` narrows required skills separately. For external jobs both searches check skill mentions. Filter by `source=Greenhouse`, `Lever`, `Ashby`, `Jooble` or `WorkFlow`. Allowed posting ages are 1, 7 and 30 days. `paid=1` checks for a nonblank salary field. Without limit or cursor the legacy array response is capped at 25. Fetch descriptions from the job detail route.

## Socket.io

Connect to the Express origin with `withCredentials: true` in cookie mode or `auth: { token: JWT }`. The server verifies it and joins only the authenticated user's room. Emit `send_message` with `{ receiverId, message }`; the server derives `senderId`. Recipient and sender must have a shared application. Receive `receive_message` with the saved message. The optional acknowledgment is `{ ok: true }` or `{ error: string }`.

## PDF extraction service

The backend calls `POST /parse-resume` with multipart field `file` and header `X-Service-Token: <AI_SERVICE_TOKEN>`. The same service token must be configured on both services. The service rejects unauthenticated, oversized or non-PDF uploads and deletes its temporary file after parsing. `GET /health` is public. Restrict network access to the service in deployment.

## Early career and personal job tools

The public jobs query accepts one optional `level` value of `intern`, `fresher` or `one`. Paginated responses include the number of distinct external companies that match. Qualifying jobs include `eligibility.level` and `eligibility.evidence`. Listings without evidence remain in the unrestricted search.

All routes below require a candidate session and use the authenticated user as owner.

| Method | Path | Effect |
| --- | --- | --- |
| POST | /api/career/alerts | Follow the jobs query string, excluding pagination and order. Up to ten distinct saved filters per user. |
| GET | /api/career/alerts | Return each search, unread count and up to five recent matches. |
| PATCH | /api/career/alerts/:id | Mark all matches read. |
| DELETE | /api/career/alerts/:id | Stop following. |
| PUT | /api/career/tracker/:jobId | Record an open external listing as Applied. Repeating the request preserves its stage. |
| GET | /api/career/tracker | List manual records, including jobs that have closed. |
| PATCH | /api/career/tracker/:jobId | Set the status field to Applied, Interview, Offer, Rejected or Withdrawn. |
| DELETE | /api/career/tracker/:jobId | Remove the personal record. This has no effect on the employer site. |
