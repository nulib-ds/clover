#!/usr/bin/env -S bash -l
# Starts the example server, built (`npm run build -w @nulib/clover`), for a host that
# takes one command: a login shell, so a Node installed by a version manager is found.
exec node "$(dirname "$0")/../../../../dist/mcp/local-server.mjs"
