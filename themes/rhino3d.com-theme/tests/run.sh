#!/usr/bin/env bash
# Runs the site tests. Example: ./run.sh compare --open
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
if [ ! -d "$here/node_modules/@playwright/test" ]; then
  echo "The tests are not installed yet. Run: $here/bootstrap.sh"
  exit 2
fi
exec node "$here/cli.js" "$@"
