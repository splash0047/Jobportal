#!/bin/sh
# Netlify skips builds on exit 0. A missing comparison or a manual rebuild
# of the same revision should run the build.
[ -n "$CACHED_COMMIT_REF" ] && [ -n "$COMMIT_REF" ] || exit 1
[ "$CACHED_COMMIT_REF" != "$COMMIT_REF" ] || exit 1
cd "$(dirname "$0")/../../.." || exit 1
git diff --quiet "$CACHED_COMMIT_REF" "$COMMIT_REF" -- frontend/job-portal backend netlify.toml || exit 1
exit 0
