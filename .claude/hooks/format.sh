#!/usr/bin/env sh
# PostToolUse hook: run Prettier on the file Claude just edited. Never blocks.
file=$(node -e '
let s = "";
process.stdin.on("data", (d) => (s += d)).on("end", () => {
  try {
    process.stdout.write(JSON.parse(s).tool_input?.file_path ?? "");
  } catch {}
});
')
[ -n "$file" ] && [ -f "$file" ] || exit 0
cd "${CLAUDE_PROJECT_DIR:-.}" || exit 0
pnpm exec prettier --write --ignore-unknown --log-level=warn "$file" >/dev/null 2>&1 || true
exit 0
