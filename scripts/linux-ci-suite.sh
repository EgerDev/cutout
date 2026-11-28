#!/usr/bin/env bash
# Both the npm exit status and the coverage recorded by node:test must pass.
set -euo pipefail
suite=${1:?expected a test suite}
log="$RUNNER_TEMP/test-$suite.log"
status=0
npm run "test:$suite" 2>&1 | tee "$log" || status=$?
verification=0
node scripts/linux-ci.mjs --verify-skips "$log" "$suite" "$status" || verification=$?
if (( status != 0 )); then exit "$status"; fi
exit "$verification"
