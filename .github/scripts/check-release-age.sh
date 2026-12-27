#!/usr/bin/env sh
# Fails when the pnpm-workspace.yaml on stdin has a release-age exception. pnpm adds one by
# itself when an install needs a version newer than its minimum release age.
set -eu

if grep -q 'minimumReleaseAgeExclude'; then
  message="pnpm-workspace.yaml has a release-age exception (minimumReleaseAgeExclude). Use an older release that passes the policy, or remove this check in the same PR on purpose."
  if [ -n "${GITHUB_ACTIONS:-}" ]; then
    echo "::error file=pnpm-workspace.yaml::$message"
  else
    echo "$message" >&2
  fi
  exit 1
fi
