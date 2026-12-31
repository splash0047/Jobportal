# WorkFlow on Netlify and Atlas

The main branch deploys the frontend and Express API on one site. Pull request previews have a separate public board and no production credentials. Use the root netlify.toml and Node 22. No paid add-ons are required.

## Production settings

Set the following in the Netlify project environment for production only. Keep credentials marked secret. Never give them a VITE_ prefix. Restrict changes to trusted maintainers since production builds have access to the secret values.

- WORKFLOW_ATLAS_URI holds the TLS Atlas connection string including the database name. Use a dedicated database user with readWrite on the application database alone. Netlify functions have dynamic egress. An Atlas 0.0.0.0/0 entry permits connection attempts from any IP. Limit it to fixed egress addresses if those become available.
- WORKFLOW_SESSION_SECRET must contain at least 32 random characters. Rotation invalidates existing sessions.
- WORKFLOW_ORIGIN is the canonical HTTPS site origin without a trailing slash.
- SMTP_HOST, SMTP_PORT, SMTP_EMAIL and SMTP_PASSWORD enable verification and digests. Use a verified sender and the provider's app password where required. Port 465 uses implicit TLS. Other ports require STARTTLS. FROM_EMAIL overrides the sender if the login is different. MAIL_DAILY_LIMIT can lower the shared verification and digest ceiling of 90 attempted sends per UTC day. Set it within the account's free allowance.
- WORKFLOW_WEB_PUSH holds the JSON output of web-push generateVAPIDKeys. Generate it privately once. Rotation requires renewed browser subscriptions. Delivery requires HTTPS, a supported browser, notification permission and a followed search. Only one subscription is stored per account.
- WORKFLOW_MODERATOR_SHA256 holds the lowercase SHA-256 hex digest of the normalized account email. Access to /moderation requires the matching address and inbox verification. Leave unset to disable access.

Redeploy after changing variables. Check /api/ready for database connectivity and settings presence. A configured sender still needs an actual delivery test. Use a consenting test inbox. Follow a search, request the six-digit code under Alerts, confirm within ten minutes, and check for the next daily digest after new matching jobs arrive. Turn mail off in Alerts or use the unsubscribe link. Reading an in-app alert leaves the mail cursor unchanged.

## Operations

- The scheduled maintenance function runs every ten minutes on production. It refreshes due employer feeds in batches, then continues with remaining boards on subsequent runs. The default board interval is one hour. Check /api/health/feeds for individual results. Empty databases also start a short import on the first jobs request.
- A verified account receives up to ten new matching openings per daily digest. Failed deliveries retry after an hour. A database lease limits concurrent delivery. SMTP cannot guarantee exactly-once delivery after an ambiguous timeout.
- Netlify uses short-lived functions and a shared database. Chat polls while open. Monitor free usage, connections and Atlas storage, especially as résumé volume grows. Keep automatic paid upgrades disabled.
- The browser renders up to five PDF pages locally and extracts known skills. The server accepts bounded RGB data, rebuilds a private image-only PDF and keeps the version used for each application. Links and selectable text are lost. The original file stays on the device. A candidate and the recruiter assigned to their application can access the relevant copy.
- Run npm test in backend with TEST_MONGO_URI pointing at a disposable MongoDB. The production adapter test uses isolated data and intercepts outgoing mail. Never use the production database for this suite.

## Build selection

Netlify invokes netlify/ignore.sh from frontend/job-portal. It compares the cached and incoming commits across both application directories and the root Netlify configuration. A missing baseline, a failed comparison or a rebuild of the same commit runs the build. Confirm the production deploy's commit matches main after a release. A skipped build can report a successful GitHub status.
