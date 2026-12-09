# Portfolio reliability review — 9 December 2026

## Changes
- Validate public `q`, `location` and `skill` filters as strings of at most 200 characters.
- Reject arrays and operator-shaped objects before querying MongoDB.
- Trim filters while retaining literal matching for regex metacharacters.
- Add HTTP search and real Mongoose password-save middleware regression tests alongside existing authentication, ownership, socket and PDF tests.
- Refresh backend/frontend dependency locks, upgrade Mongoose to 9.13.3 for a patched MongoDB driver, and override the pinned Socket.IO client WebSocket dependency with ws 8.23.1 or newer.

## Validation
`npm ci --ignore-scripts` and `npm test` from `backend`: **4 tests passed**.
The existing integration-style tests contain multiple endpoint/security assertions;
MongoDB and external upload/scanning services are mocked. No production data was
modified and live deployment behavior was not verified. Both backend and frontend
`npm audit --audit-level=high` checks report zero vulnerabilities after updates;
frontend lint and production build also pass.

## Portfolio wording and remaining work
“Built a MERN recruitment platform with JWT role/ownership checks, candidate
applications, saved jobs, recruiter workflows and authenticated chat.”
Skill matching is a heuristic, not a trained model. Query latency improvement
needs a recorded before/after benchmark. Search remains unpaginated; add cursor
pagination with matching UI controls as a next feature. Live MongoDB, Cloudinary,
ClamAV and deployment configuration still require integration verification.

## Dependency upgrade evidence

The initial GitHub CI run failed both npm audit gates. Compatible dependency
updates cleared most advisories. Mongoose 8 still used an affected MongoDB 6
driver, so the patch upgrades to Mongoose 9.13.3 and declares Node >=20.19.
The [Mongoose migration guide](https://mongoosejs.com/docs/migrating_to_9.html)
was checked against the application's schemas, query operations and async save
middleware. The new model test exercises save/password hashing through the
actual Mongoose hooks with collection I/O mocked.

The [MongoDB SRV advisory](https://github.com/advisories/GHSA-qmhq-mh7j-xr7c)
requires driver >=7.8.0; the selected Mongoose release uses the patched 7.x line.
The full database deployment still requires live integration verification before
merging the major-version change. CI audit checks remain enabled.
