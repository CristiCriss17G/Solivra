#!/usr/bin/env bash
set -euo pipefail

temp_schema_dir=$(mktemp -d src/lib/server/db/.auth-schema.XXXXXXXX)
trap 'rm -rf "$temp_schema_dir"' EXIT
schema_file="$temp_schema_dir/auth.generated.ts"

bun run --no-env-file auth generate --config src/lib/server/auth/cli.ts \
	--output "$schema_file" --adapter drizzle --dialect sqlite --yes
bun scripts/normalize-auth-schema.ts "$schema_file"
# Nested generated fields can take several lint passes to settle.
for ((pass = 0; pass < 8; pass++)); do
	if bun run oxlint --fix "$schema_file" > "$temp_schema_dir/lint.log" 2>&1; then
		bun run oxfmt "$schema_file"
		mv "$schema_file" src/lib/server/db/auth.generated.ts
		exit 0
	fi
done
cat "$temp_schema_dir/lint.log" >&2
exit 1
