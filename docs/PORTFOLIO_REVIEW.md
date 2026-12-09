# Portfolio reliability review — 9 December 2026

## Changes
- Validate public `q`, `location` and `skill` filters as strings of at most 200 characters.
- Reject arrays and operator-shaped objects before querying MongoDB.
- Trim filters while retaining literal matching for regex metacharacters.
- Add an HTTP regression test alongside existing authentication, ownership, socket and PDF tests.

## Validation
`npm ci --ignore-scripts` and `npm test` from `backend`: **3 tests passed**.
The existing integration-style tests contain multiple endpoint/security assertions;
MongoDB and external upload/scanning services are mocked. No production data was
modified and live deployment behavior was not verified.

## Portfolio wording and remaining work
“Built a MERN recruitment platform with JWT role/ownership checks, candidate
applications, saved jobs, recruiter workflows and authenticated chat.”
Skill matching is a heuristic, not a trained model. Query latency improvement
needs a recorded before/after benchmark. Search remains unpaginated; add cursor
pagination with matching UI controls as a next feature. Live MongoDB, Cloudinary,
ClamAV and deployment configuration still require integration verification.
