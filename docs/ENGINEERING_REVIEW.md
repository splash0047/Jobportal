# WorkFlow engineering review

Reviewed against main at e61d73c. The highest impact issues were lost context, misleading counts and an unreliable handoff between searching and applying.

| Observed failure | Change | Regression check |
| --- | --- | --- |
| Recruiter views counted a job array that application submission never updated. | Aggregate actual applications by recruiter, job and pending status. Exclude legacy applicant IDs from job responses. | MongoDB test verifies totals and legacy records. |
| Permanent deletion orphaned application history. | Owner-only close and reopen preserve saved jobs, decisions and conversations. Legacy DELETE closes. | MongoDB test covers a second recruiter, late submission and reopening. |
| A late response could populate the wrong role. A status write replaced a populated candidate with an ID. | Cache queries by selected job, return populated decisions and check previous status atomically. | Browser test checks the name after shortlisting. Database test checks conflicting writes. |
| Search downloaded the full collection and filtered locally. | Indexed date and ID ordering with a cursor, bounded pages and shared filters. | Database test uses tied timestamps, both directions and literal C++. |
| Skill extraction missed C++ and a phone regex returned only a prefix. Scores could overweight duplicates. | Normalize, deduplicate and snapshot matched labels. Allow candidate corrections. Limit upload response to extracted skills. | Python boundary tests and MongoDB score checks. |
| Chat discarded unsent drafts and claimed recipients were online. | Wait for acknowledgment, merge messages by ID on reconnect and retain unconfirmed drafts. | Two isolated browser sessions exchange messages. |
| Long-lived JWTs persisted in localStorage. | Default to eight-hour HttpOnly cookies, credentialed requests, explicit browser header and checked origins. Clear client caches on account changes. | Browser test checks cookie and sign-out. API test rejects a foreign origin. |

## Release constraints

- Review the README rollout checklist before accepting personal documents. The browser test substitutes Cloudinary storage and does not exercise live malware signatures or production hosting.
- A job already read as open by an in-flight submission can finish saving after closure. Strict atomic cutoffs would require coordinating those writes, for example with a replica-set transaction. History lost to old hard deletes cannot be reconstructed from this change.
- Public search still uses substring matches and exact counts. Measure against realistic data before choosing a search index. Recruiter lists and message history still need paging at scale.
- Recruiters self-register. Verify employers and provide abuse reporting, retention and account deletion workflows before opening a public marketplace. A shortlist measures a human decision. Skill overlap has no predictive validation.
