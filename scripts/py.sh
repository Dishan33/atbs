#!/bin/sh
# Run Python with pypdf available: the project venv at /tmp/atbs-venv when present, else python3.
# Used by package.json scripts (npm run generate / release).
if [ -x /tmp/atbs-venv/bin/python ]; then
  exec /tmp/atbs-venv/bin/python "$@"
fi
exec python3 "$@"
