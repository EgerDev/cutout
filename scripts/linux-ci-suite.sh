#!/usr/bin/env bash
# Both the npm exit status and the coverage recorded by node:test must pass.
set -euo pipefail
suite=${1:?expected a test suite}
verify_args=("$RUNNER_TEMP/test-$suite.log" "$suite")
if [[ ${2:-} == --real-models ]]; then
  export RUN_REAL_MODELS=1
fi
log=${verify_args[0]}
status=0
npm run "test:$suite" 2>&1 | tee "$log" || status=$?
verify_args+=("$status")
if [[ ${2:-} == --real-models ]]; then verify_args+=(--real-models); fi
verification=0
node scripts/linux-ci.mjs --verify-skips "${verify_args[@]}" || verification=$?
if (( status != 0 )); then exit "$status"; fi
exit "$verification"
