#!/bin/sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  printf '%s\n' 'Node.js 20.11+ is required for HTTPS. You can open standalone.html without installing anything.' >&2
  exit 1
fi
printf '%s\n' 'For the HTTPS lock, run npm run trust once and restart Chrome/Safari.'
exec node tools/server.js "$@"
