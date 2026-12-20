#!/bin/zsh
set -e
cd "$(dirname "$0")"

# Prefer the project's Node 24 installation when Finder has a limited PATH.
for hint_node_bin in /opt/homebrew/opt/node@24/bin/node /usr/local/opt/node@24/bin/node "$(command -v node || true)" /opt/homebrew/bin/node /usr/local/bin/node; do
  if [[ -x "$hint_node_bin" ]]; then
    exec "$hint_node_bin" scripts/start_hint_backend.mjs
  fi
done

echo "Node.js is required to start the Hint backend."
exit 1
