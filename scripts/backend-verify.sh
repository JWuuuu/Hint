#!/bin/bash
# Run from this checkout with locked dependencies installed. The only database
# with data is created, checked and removed by run-local-postgres.sh.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
root=$(pwd -P)
log="$(dirname "$root")/backend-verify-1212.log"
if [[ -L $log || -d $log ]]; then
  echo "Refusing to replace a link or directory at $log" >&2
  exit 1
fi

# Keep the live log readable while the checks run. Replace any older file
# without following links or changing the contents of another hard link.
fresh=$(mktemp "$log.XXXXXXXX")
mv -f "$fresh" "$log"
exec 3>&1
exec >"$log" 2>&1
node_check=FAIL postgres_check=FAIL database=PENDING api=PENDING build=PENDING

report() { printf '%s\n' "$*"; printf '%s\n' "$*" >&3; }
finish() {
  local status=$1 result=FAIL
  if [[ $status == 0 && $node_check == PASS && $postgres_check == PASS && $database == PASS && $api == PASS && $build == PASS ]]; then
    result=PASS
  elif [[ $status == 0 ]]; then
    status=1
  fi
  report "$result | Node 24 $node_check | PostgreSQL 18 $postgres_check | Integration and restore $database | API sockets $api | Production build $build"
  exit "$status"
}
trap 'finish $?' EXIT
trap 'exit 130' INT TERM HUP

report "Local backend verification. Log at $log"
date -u
git rev-parse HEAD 2>/dev/null || true
# Keep Homebrew's versioned tools available to Terminal without changing the shell.
if ! command -v postgres >/dev/null; then
  export PATH="/opt/homebrew/opt/postgresql@18/bin:/usr/local/opt/postgresql@18/bin:$PATH"
fi
if [[ $(env -i PATH="$PATH" node --version 2>/dev/null || true) != v24.* ]]; then
  export PATH="/opt/homebrew/opt/node@24/bin:/usr/local/opt/node@24/bin:$PATH"
fi

# No inherited database URL, libpq settings, provider credentials, proxies or
# Node preload hooks. Tests outside the temporary cluster get an inert URL.
clean() {
  env -i HOME="$HOME" PATH="$PATH" COREPACK_ENABLE_NETWORK=0 npm_config_offline=true NO_COLOR=1 \
    HINT_VERIFY_LOCAL=1 HINT_ISOLATED_DB=0 \
    DATABASE_URL=postgresql://synthetic:synthetic@127.0.0.1:1/synthetic "$@"
}
if version=$(clean node --version) && [[ $version == v24.* ]]; then
  node_check=PASS
  report "Node $version"
else
  report "Node 24 is required."
fi

postgres_check=PASS
for tool in postgres pg_ctl initdb psql createdb pg_dump pg_restore; do
  if version=$(clean "$tool" --version) && [[ $version == *" (PostgreSQL) 18."* ]]; then
    echo "$version"
  else
    report "Missing PostgreSQL 18 tool or wrong version for $tool."
    postgres_check=FAIL
  fi
done
[[ $node_check == PASS ]] || exit 1

if [[ $postgres_check == PASS ]]; then
  report "Running the isolated integration suite and restore drill."
  # The runner checks all discovered cases. Require its original 62 plus
  # both new contention cases and explicit proof of restore and cleanup.
  if clean /bin/bash lib/db/scripts/run-local-postgres.sh &&
     grep -Fxq 'Backup and restore drill passed.' "$log" &&
     grep -Fxq 'Removed temporary cluster.' "$log" &&
     awk '/^Passed [0-9]+\/[0-9]+ PostgreSQL integration tests\.$/ {
       split($2, counts, "/")
       if (counts[1] == counts[2] && counts[1] + 0 >= 64) complete = 1
     } END { exit !complete }' "$log"; then
    database=PASS
  else
    report "Missing or failed integration, restore or cleanup results."
    database=FAIL
  fi
else
  report "PostgreSQL integration and restore pending. Continuing with API checks."
fi

if command -v pnpm >/dev/null; then
  package_manager=(pnpm)
elif command -v corepack >/dev/null; then
  package_manager=(corepack pnpm)
else
  report "Install the workspace version of pnpm and the locked dependencies."
  exit 1
fi
clean "${package_manager[@]}" --version
report "Running the full API suite with local sockets."
if clean "${package_manager[@]}" --filter @workspace/api-server test; then
  api=PASS
else
  api=FAIL
fi

report "Building the production API."
if clean env NODE_ENV=production "${package_manager[@]}" --filter @workspace/api-server run build; then
  build=PASS
else
  build=FAIL
fi
